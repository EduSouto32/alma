import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";
import { matarArvore } from "./matarArvore.mjs";

function filhoFalso() {
  const filho = new EventEmitter();
  filho.pid = 4321;
  filho.matou = 0;
  filho.kill = () => { filho.matou += 1; };
  return filho;
}

function taskkillFalso() {
  const chamadas = [];
  const taskkill = new EventEmitter();
  return { chamadas, taskkill, iniciar: (...args) => { chamadas.push(args); return taskkill; } };
}

test("no Windows chama taskkill /PID <pid> /T /F e, com código 0, não mata de novo", () => {
  const filho = filhoFalso();
  const { chamadas, taskkill, iniciar } = taskkillFalso();
  matarArvore(filho, { plataforma: "win32", iniciar });
  assert.deepEqual(chamadas[0].slice(0, 2), ["taskkill", ["/PID", "4321", "/T", "/F"]]);
  taskkill.emit("close", 0);
  assert.equal(filho.matou, 0);
});

test("taskkill que falha cai no kill do próprio processo, exceto o 128 (já não existe)", async () => {
  const falho = filhoFalso();
  const a = taskkillFalso();
  const falha = matarArvore(falho, { plataforma: "win32", iniciar: a.iniciar, tentativasDoTaskkill: 1 });
  a.taskkill.emit("close", 1);
  assert.equal(await falha, false);
  assert.equal(falho.matou, 1);

  const morto = filhoFalso();
  const b = taskkillFalso();
  const confirmada = matarArvore(morto, { plataforma: "win32", iniciar: b.iniciar, tentativasDoTaskkill: 1 });
  b.taskkill.emit("close", 128);
  assert.equal(await confirmada, true);
  assert.equal(morto.matou, 0);
});

test("taskkill que nem inicia cai no kill do próprio processo", async () => {
  const filho = filhoFalso();
  const { taskkill, iniciar } = taskkillFalso();
  const promessa = matarArvore(filho, { plataforma: "win32", iniciar, tentativasDoTaskkill: 1 });
  taskkill.emit("error", new Error("ENOENT"));
  assert.equal(await promessa, false);
  assert.equal(filho.matou, 1);
});

test("sem pid não faz nada", () => {
  const filho = filhoFalso();
  filho.pid = undefined;
  const { chamadas, iniciar } = taskkillFalso();
  matarArvore(filho, { plataforma: "win32", iniciar });
  assert.equal(chamadas.length, 0);
});

test("no Windows a promessa só resolve quando o taskkill termina: true com 0 e 128, false com falha ou erro", async () => {
  const resultados = [];
  for (const [evento, valor, esperado] of [["close", 0, true], ["close", 128, true], ["close", 1, false], ["error", new Error("ENOENT"), false]]) {
    const filho = filhoFalso();
    const { taskkill, iniciar } = taskkillFalso();
    let resolvida = false;
    const promessa = matarArvore(filho, { plataforma: "win32", iniciar, tentativasDoTaskkill: 1 }).then((v) => { resolvida = true; return v; });
    await new Promise((resolver) => setImmediate(resolver));
    assert.equal(resolvida, false, "ainda não terminou");
    taskkill.emit(evento, valor);
    resultados.push([await promessa, esperado]);
  }
  for (const [obtido, esperado] of resultados) assert.equal(obtido, esperado);
});

test("no POSIX confirma quando o grupo some e não confirma se ele persiste além do prazo", async () => {
  const filho = filhoFalso();
  let vivo = true;
  const sinalizar = (alvo, sinal) => {
    if (sinal === "SIGKILL") return;
    if (!vivo) throw Object.assign(new Error("ESRCH"), { code: "ESRCH" });
  };
  const confirmada = matarArvore(filho, { plataforma: "linux", sinalizar });
  setTimeout(() => { vivo = false; }, 60);
  assert.equal(await confirmada, true);

  vivo = true;
  assert.equal(await matarArvore(filho, { plataforma: "linux", sinalizar, prazoDeConfirmacaoEmMs: 80 }), false);
});

test("no POSIX, sem grupo, mata o processo e confirma pelo pid", async () => {
  const filho = filhoFalso();
  let vivo = true;
  filho.kill = () => { filho.matou += 1; vivo = false; };
  const sinalizar = (alvo, sinal) => {
    if (alvo < 0) throw Object.assign(new Error("ESRCH"), { code: "ESRCH" });
    if (sinal === 0 && !vivo) throw Object.assign(new Error("ESRCH"), { code: "ESRCH" });
  };
  assert.equal(await matarArvore(filho, { plataforma: "linux", sinalizar }), true);
  assert.equal(filho.matou, 1);
});

test("no Windows, taskkill que erra por um processo que acabou de sair é repetido, e o 128 seguinte confirma", async () => {
  const filho = filhoFalso();
  const codigos = [255, 128];
  const chamadas = [];
  const iniciar = (...args) => {
    chamadas.push(args);
    const taskkill = new EventEmitter();
    setImmediate(() => taskkill.emit("close", codigos.shift()));
    return taskkill;
  };
  assert.equal(await matarArvore(filho, { plataforma: "win32", iniciar }), true);
  assert.equal(chamadas.length, 2);
  assert.equal(filho.matou, 0);
});
