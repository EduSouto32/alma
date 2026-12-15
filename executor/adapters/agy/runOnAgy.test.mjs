import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterRecordInsideFolderError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { runOnAgy } from "./runOnAgy.mjs";

const leitura = { papel: "explorar", tarefa: "Onde fica X?", pronto: "A lista." };
const escrita = { papel: "front", tarefa: "Faça a tela.", pronto: "Tela pronta.", arquivos: ["web/tela/"], partida: ["web/"] };
const resposta = { status: "PRONTO", resumo: "feito", pendente: "" };
const sucesso = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: resposta }) };

// pasta da parte e pasta dos registros são irmãs: o registro fica fora da pasta da parte
async function comRegistro(corpo) {
  const raiz = await mkdtemp(path.join(tmpdir(), "soul-agents-agy-"));
  try {
    await corpo(path.join(raiz, "parte"), path.join(raiz, "registro.log"));
  } finally {
    await rm(raiz, { recursive: true, force: true });
  }
}

function executorFalso(saida) {
  const chamadas = [];
  const executar = async (pedido) => { chamadas.push(pedido); return typeof saida === "function" ? saida(pedido) : saida; };
  return { executar, chamadas };
}

test("em leitura, roda com --mode plan na pasta, grava o esquema ao lado do registro e devolve a resposta", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    const resultado = await runOnAgy(leitura, { pasta, registro, prazoEmMs: 1234, executarProcesso: executar, readStatus: async () => "" });
    assert.deepEqual(resultado, { modo: "leitura", ...resposta, registro, unrequestedFiles: [] });
    const [pedido] = chamadas;
    assert.equal(pedido.comando, "agy");
    assert.equal(pedido.cwd, pasta);
    assert.equal(pedido.prazoEmMs, 1234);
    assert.equal(pedido.registro, registro);
    assert.equal(pedido.argumentos[pedido.argumentos.indexOf("--mode") + 1], "plan");
    const arquivoDoEsquema = pedido.argumentos[pedido.argumentos.indexOf("--json-schema") + 1];
    assert.equal(arquivoDoEsquema, `${registro}.esquema.json`);
    assert.deepEqual(JSON.parse(await readFile(arquivoDoEsquema, "utf8")), RESPONSE_SCHEMA);
  }));

test("em implementação, roda com accept-edits, põe os arquivos no prompt e não lê o git", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    const readStatus = async () => assert.fail("não deveria ler o status");
    const resultado = await runOnAgy(escrita, { pasta, registro, executarProcesso: executar, readStatus });
    assert.equal(resultado.modo, "implementacao");
    assert.deepEqual(resultado.unrequestedFiles, []);
    const argumentos = chamadas[0].argumentos;
    assert.equal(argumentos[argumentos.indexOf("--mode") + 1], "accept-edits");
    assert.match(argumentos[argumentos.indexOf("-p") + 1], /pode tocar[^\n]*\n- web\/tela\//);
    assert.equal(chamadas[0].prazoEmMs, 900_000);
  }));

test("o prazo padrão depende do modo: leitura 5 min, escrita 15 min", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    await runOnAgy(leitura, { pasta, registro, executarProcesso: executar, readStatus: async () => "" });
    await runOnAgy(escrita, { pasta, registro, executarProcesso: executar, readStatus: async () => "" });
    assert.deepEqual(chamadas.map((pedido) => pedido.prazoEmMs), [300_000, 900_000]);
  }));

test("em leitura, devolve os arquivos que mudaram sem pedido", () =>
  comRegistro(async (pasta, registro) => {
    const estados = ["?? velho.txt\0", "?? velho.txt\0 M src/a.js\0"];
    const resultado = await runOnAgy(leitura, { pasta, registro, executarProcesso: executorFalso(sucesso).executar, readStatus: async () => estados.shift() });
    assert.deepEqual(resultado.unrequestedFiles, ["src/a.js"]);
  }));

test("prazo esgotado sobe como AdapterTimeoutError, e em leitura o erro leva o que mudou", () =>
  comRegistro(async (pasta, registro) => {
    const estados = ["", " M x.js\0"];
    await assert.rejects(
      runOnAgy(leitura, { pasta, registro, prazoEmMs: 50, executarProcesso: executorFalso({ codigo: null, stdout: "", prazoEsgotado: true }).executar, readStatus: async () => estados.shift() }),
      (erro) => erro instanceof AdapterTimeoutError && erro.prazoEmMs === 50 && erro.registro === registro && erro.unrequestedFiles.join() === "x.js",
    );
  }));

test("saída não-zero e saída malformada sobem tipadas", () =>
  comRegistro(async (pasta, registro) => {
    const opcoes = (saida) => ({ pasta, registro, executarProcesso: executorFalso(saida).executar, readStatus: async () => "" });
    await assert.rejects(runOnAgy(leitura, opcoes({ codigo: 1, stdout: "", prazoEsgotado: false })), AdapterOutputError);
    await assert.rejects(runOnAgy(leitura, opcoes({ codigo: 0, stdout: "lixo", prazoEsgotado: false })), AdapterResponseError);
    await assert.rejects(runOnAgy(escrita, opcoes({ codigo: 0, stdout: "{}", prazoEsgotado: false })), AdapterResponseError);
  }));

test("papel desconhecido é erro antes de rodar qualquer coisa", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    await assert.rejects(runOnAgy({ ...leitura, papel: "x" }, { pasta, registro, executarProcesso: executar }), /papel desconhecido/);
    assert.equal(chamadas.length, 0);
  }));

test("registro dentro da pasta da parte é recusado antes de rodar ou gravar o esquema", () =>
  comRegistro(async (pasta) => {
    const { executar, chamadas } = executorFalso(sucesso);
    const registro = path.join(pasta, "registro.log");
    await assert.rejects(runOnAgy(leitura, { pasta, registro, executarProcesso: executar, readStatus: async () => "" }), AdapterRecordInsideFolderError);
    assert.equal(chamadas.length, 0);
  }));

test("falha ao ler o status depois do erro não esconde o erro original: a mensagem é anexada", () =>
  comRegistro(async (pasta, registro) => {
    let leituras = 0;
    const readStatus = async () => { if (++leituras === 2) throw new Error("git quebrou"); return ""; };
    await assert.rejects(
      runOnAgy(leitura, { pasta, registro, executarProcesso: executorFalso({ codigo: 7, stdout: "", prazoEsgotado: false }).executar, readStatus }),
      (erro) => erro instanceof AdapterOutputError && erro.codigo === 7 && /código 7/.test(erro.message) && /git quebrou/.test(erro.message),
    );
  }));

test("repassa o sinal ao executor do processo", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    const sinal = new AbortController().signal;
    await runOnAgy(escrita, { pasta, registro, sinal, executarProcesso: executar, readStatus: async () => "" });
    assert.equal(chamadas[0].sinal, sinal);
  }));
