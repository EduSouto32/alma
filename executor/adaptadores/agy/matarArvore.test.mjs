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

test("taskkill que falha cai no kill do próprio processo, exceto o 128 (já não existe)", () => {
  const falho = filhoFalso();
  const a = taskkillFalso();
  matarArvore(falho, { plataforma: "win32", iniciar: a.iniciar });
  a.taskkill.emit("close", 1);
  assert.equal(falho.matou, 1);

  const morto = filhoFalso();
  const b = taskkillFalso();
  matarArvore(morto, { plataforma: "win32", iniciar: b.iniciar });
  b.taskkill.emit("close", 128);
  assert.equal(morto.matou, 0);
});

test("taskkill que nem inicia cai no kill do próprio processo", () => {
  const filho = filhoFalso();
  const { taskkill, iniciar } = taskkillFalso();
  matarArvore(filho, { plataforma: "win32", iniciar });
  taskkill.emit("error", new Error("ENOENT"));
  assert.equal(filho.matou, 1);
});

test("sem pid não faz nada", () => {
  const filho = filhoFalso();
  filho.pid = undefined;
  const { chamadas, iniciar } = taskkillFalso();
  matarArvore(filho, { plataforma: "win32", iniciar });
  assert.equal(chamadas.length, 0);
});
