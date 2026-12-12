import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { ErroDeSaidaDoAdaptador } from "../adaptadores/comum/errosDoAdaptador.mjs";
import { PERFIL_PUBLICO } from "../adaptadores/opencode/perfisDoOpencode.mjs";
import { chamarIa } from "./chamarIa.mjs";
import { ErroDeChamada } from "./erroDeChamada.mjs";

const RESPOSTA = { modo: "leitura", status: "PRONTO", resumo: "r", pendente: "", registro: "x", arquivosSemPedido: [] };
const proibido = (nome) => () => assert.fail(`não devia chamar ${nome}`);

async function comChamada(usar) {
  const pastaTemporaria = await mkdtemp(path.join(tmpdir(), "alma-chamada-teste-"));
  const chamadas = [];
  const adaptador = (ia, resposta = RESPOSTA) => async (parte, opcoes) => {
    chamadas.push({ ia, parte, opcoes, material: (await stat(opcoes.pasta).catch(() => null))?.isDirectory() ?? false });
    if (resposta instanceof Error) throw resposta;
    return resposta;
  };
  const chamar = (pedido, resposta) => chamarIa({
    tarefa: "Onde fica X?", pastaTemporaria,
    adaptadores: { gemini: adaptador("gemini", resposta), opencode: adaptador("opencode", resposta) },
    clonar: proibido("clonar"), conferirWorktree: proibido("conferirWorktree"), lerStatus: proibido("lerStatus"),
    ...pedido,
  });
  try {
    await usar({ chamar, chamadas, pastaTemporaria });
  } finally {
    await rm(pastaTemporaria, { recursive: true, force: true });
  }
}

test("leitura roda na pasta dada, sem perfil público, com o registro fora dela", () =>
  comChamada(async ({ chamar, chamadas, pastaTemporaria }) => {
    for (const ia of ["gemini", "opencode"]) await chamar({ ia, modo: "leitura", pasta: "/projeto" });
    assert.deepEqual(chamadas.map((c) => [c.ia, c.parte.papel, c.opcoes.pasta, c.opcoes.perfil]), [
      ["gemini", "explorar", "/projeto", undefined], ["opencode", "explorar", "/projeto", undefined],
    ]);
    assert.ok(chamadas.every((c) => c.opcoes.registro.startsWith(pastaTemporaria)));
    assert.notEqual(chamadas[0].opcoes.registro, chamadas[1].opcoes.registro);
  }));

test("leitura que mexeu em arquivo devolve quais", () =>
  comChamada(async ({ chamar }) => {
    const resposta = await chamar({ ia: "gemini", modo: "leitura", pasta: "/projeto" }, { ...RESPOSTA, arquivosSemPedido: ["a.mjs", "b.mjs"] });
    assert.equal(resposta.arquivos, "a.mjs, b.mjs");
  }));

test("implementação confere o worktree antes e devolve o que mudou nele", () =>
  comChamada(async ({ chamar, chamadas }) => {
    const conferidas = [];
    const resposta = await chamar({
      ia: "gemini", modo: "implementacao", pasta: "/parte",
      conferirWorktree: async (pasta) => { conferidas.push(pasta); }, lerStatus: async () => " M a.mjs\0?? b.mjs\0",
    });
    assert.deepEqual(conferidas, ["/parte"]);
    assert.equal(chamadas[0].parte.papel, "mecanico");
    assert.equal(resposta.arquivos, " M a.mjs, ?? b.mjs");
  }));

test("implementação que falha no meio diz no erro o que ficou mudado", () =>
  comChamada(async ({ chamar }) => {
    const falha = new ErroDeSaidaDoAdaptador("agy", 1, "/t/registro.log");
    const pedido = { ia: "gemini", modo: "implementacao", pasta: "/parte", conferirWorktree: async () => {}, lerStatus: async () => " M a.mjs\0" };
    await assert.rejects(chamar(pedido, falha), (erro) => erro === falha && erro.arquivosSemPedido[0] === " M a.mjs");
  }));

test("implementação no checkout principal não chama a IA", () =>
  comChamada(async ({ chamar, chamadas, pastaTemporaria }) => {
    const conferirWorktree = async () => { throw new ErroDeChamada("checkout principal"); };
    await assert.rejects(chamar({ ia: "gemini", modo: "implementacao", pasta: "/p", conferirWorktree }), ErroDeChamada);
    assert.equal(chamadas.length, 0);
    assert.deepEqual(await readdir(pastaTemporaria), []);
  }));

test("público com pasta roda no clone, nunca na pasta local, e apaga o clone no fim", () =>
  comChamada(async ({ chamar, chamadas }) => {
    await chamar({ ia: "opencode", modo: "publico", pasta: "/projeto", clonar: async ({ pasta, destino }) => { assert.equal(pasta, "/projeto"); await mkdir(destino); } });
    const [{ opcoes, material }] = chamadas;
    assert.notEqual(opcoes.pasta, "/projeto");
    assert.equal(material, true);
    assert.equal(opcoes.perfil, PERFIL_PUBLICO);
    await assert.rejects(stat(opcoes.pasta), { code: "ENOENT" });
  }));

test("público sem pasta roda numa pasta vazia, sem ler status de git, e a apaga também no erro", () =>
  comChamada(async ({ chamar, chamadas }) => {
    await assert.rejects(chamar({ ia: "opencode", modo: "publico" }, new Error("caiu")), /caiu/);
    const [{ opcoes, material }] = chamadas;
    assert.equal(material, true);
    assert.equal(await opcoes.lerStatus(), "");
    await assert.rejects(stat(opcoes.pasta), { code: "ENOENT" });
  }));

test("público recusado não roda nem cai para outro modo", () =>
  comChamada(async ({ chamar, chamadas }) => {
    const clonar = async () => { throw new ErroDeChamada("404"); };
    await assert.rejects(chamar({ ia: "opencode", modo: "publico", pasta: "/p", clonar }), ErroDeChamada);
    assert.equal(chamadas.length, 0);
  }));

test("tarefa vazia ou com segredo é recusada sem repetir o valor", () =>
  comChamada(async ({ chamar, chamadas }) => {
    const token = `ghp_${"a".repeat(36)}`;
    await assert.rejects(chamar({ ia: "gemini", modo: "leitura", pasta: "/p", tarefa: " \n" }), ErroDeChamada);
    await assert.rejects(chamar({ ia: "gemini", modo: "leitura", pasta: "/p", tarefa: `use ${token}` }), (erro) => erro instanceof ErroDeChamada && !erro.message.includes(token));
    assert.equal(chamadas.length, 0);
  }));
