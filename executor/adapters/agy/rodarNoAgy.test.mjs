import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { ErroDePrazoDoAdaptador, ErroDeRegistroDentroDaPastaDoAdaptador, ErroDeRespostaDoAdaptador, ErroDeSaidaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { ESQUEMA_DA_RESPOSTA } from "../shared/esquemaDaResposta.mjs";
import { rodarNoAgy } from "./rodarNoAgy.mjs";

const leitura = { papel: "explorar", tarefa: "Onde fica X?", pronto: "A lista." };
const escrita = { papel: "front", tarefa: "Faça a tela.", pronto: "Tela pronta.", arquivos: ["web/tela/"], partida: ["web/"] };
const resposta = { status: "PRONTO", resumo: "feito", pendente: "" };
const sucesso = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: resposta }) };

// pasta da parte e pasta dos registros são irmãs: o registro fica fora da pasta da parte
async function comRegistro(corpo) {
  const raiz = await mkdtemp(path.join(tmpdir(), "alma-agy-"));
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
    const resultado = await rodarNoAgy(leitura, { pasta, registro, prazoEmMs: 1234, executarProcesso: executar, lerStatus: async () => "" });
    assert.deepEqual(resultado, { modo: "leitura", ...resposta, registro, arquivosSemPedido: [] });
    const [pedido] = chamadas;
    assert.equal(pedido.comando, "agy");
    assert.equal(pedido.cwd, pasta);
    assert.equal(pedido.prazoEmMs, 1234);
    assert.equal(pedido.registro, registro);
    assert.equal(pedido.argumentos[pedido.argumentos.indexOf("--mode") + 1], "plan");
    const arquivoDoEsquema = pedido.argumentos[pedido.argumentos.indexOf("--json-schema") + 1];
    assert.equal(arquivoDoEsquema, `${registro}.esquema.json`);
    assert.deepEqual(JSON.parse(await readFile(arquivoDoEsquema, "utf8")), ESQUEMA_DA_RESPOSTA);
  }));

test("em implementação, roda com accept-edits, põe os arquivos no prompt e não lê o git", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    const lerStatus = async () => assert.fail("não deveria ler o status");
    const resultado = await rodarNoAgy(escrita, { pasta, registro, executarProcesso: executar, lerStatus });
    assert.equal(resultado.modo, "implementacao");
    assert.deepEqual(resultado.arquivosSemPedido, []);
    const argumentos = chamadas[0].argumentos;
    assert.equal(argumentos[argumentos.indexOf("--mode") + 1], "accept-edits");
    assert.match(argumentos[argumentos.indexOf("-p") + 1], /pode tocar[^\n]*\n- web\/tela\//);
    assert.equal(chamadas[0].prazoEmMs, 900_000);
  }));

test("o prazo padrão depende do modo: leitura 5 min, escrita 15 min", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    await rodarNoAgy(leitura, { pasta, registro, executarProcesso: executar, lerStatus: async () => "" });
    await rodarNoAgy(escrita, { pasta, registro, executarProcesso: executar, lerStatus: async () => "" });
    assert.deepEqual(chamadas.map((pedido) => pedido.prazoEmMs), [300_000, 900_000]);
  }));

test("em leitura, devolve os arquivos que mudaram sem pedido", () =>
  comRegistro(async (pasta, registro) => {
    const estados = ["?? velho.txt\0", "?? velho.txt\0 M src/a.js\0"];
    const resultado = await rodarNoAgy(leitura, { pasta, registro, executarProcesso: executorFalso(sucesso).executar, lerStatus: async () => estados.shift() });
    assert.deepEqual(resultado.arquivosSemPedido, ["src/a.js"]);
  }));

test("prazo esgotado sobe como ErroDePrazoDoAdaptador, e em leitura o erro leva o que mudou", () =>
  comRegistro(async (pasta, registro) => {
    const estados = ["", " M x.js\0"];
    await assert.rejects(
      rodarNoAgy(leitura, { pasta, registro, prazoEmMs: 50, executarProcesso: executorFalso({ codigo: null, stdout: "", prazoEsgotado: true }).executar, lerStatus: async () => estados.shift() }),
      (erro) => erro instanceof ErroDePrazoDoAdaptador && erro.prazoEmMs === 50 && erro.registro === registro && erro.arquivosSemPedido.join() === "x.js",
    );
  }));

test("saída não-zero e saída malformada sobem tipadas", () =>
  comRegistro(async (pasta, registro) => {
    const opcoes = (saida) => ({ pasta, registro, executarProcesso: executorFalso(saida).executar, lerStatus: async () => "" });
    await assert.rejects(rodarNoAgy(leitura, opcoes({ codigo: 1, stdout: "", prazoEsgotado: false })), ErroDeSaidaDoAdaptador);
    await assert.rejects(rodarNoAgy(leitura, opcoes({ codigo: 0, stdout: "lixo", prazoEsgotado: false })), ErroDeRespostaDoAdaptador);
    await assert.rejects(rodarNoAgy(escrita, opcoes({ codigo: 0, stdout: "{}", prazoEsgotado: false })), ErroDeRespostaDoAdaptador);
  }));

test("papel desconhecido é erro antes de rodar qualquer coisa", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    await assert.rejects(rodarNoAgy({ ...leitura, papel: "x" }, { pasta, registro, executarProcesso: executar }), /papel desconhecido/);
    assert.equal(chamadas.length, 0);
  }));

test("registro dentro da pasta da parte é recusado antes de rodar ou gravar o esquema", () =>
  comRegistro(async (pasta) => {
    const { executar, chamadas } = executorFalso(sucesso);
    const registro = path.join(pasta, "registro.log");
    await assert.rejects(rodarNoAgy(leitura, { pasta, registro, executarProcesso: executar, lerStatus: async () => "" }), ErroDeRegistroDentroDaPastaDoAdaptador);
    assert.equal(chamadas.length, 0);
  }));

test("falha ao ler o status depois do erro não esconde o erro original: a mensagem é anexada", () =>
  comRegistro(async (pasta, registro) => {
    let leituras = 0;
    const lerStatus = async () => { if (++leituras === 2) throw new Error("git quebrou"); return ""; };
    await assert.rejects(
      rodarNoAgy(leitura, { pasta, registro, executarProcesso: executorFalso({ codigo: 7, stdout: "", prazoEsgotado: false }).executar, lerStatus }),
      (erro) => erro instanceof ErroDeSaidaDoAdaptador && erro.codigo === 7 && /código 7/.test(erro.message) && /git quebrou/.test(erro.message),
    );
  }));

test("repassa o sinal ao executor do processo", () =>
  comRegistro(async (pasta, registro) => {
    const { executar, chamadas } = executorFalso(sucesso);
    const sinal = new AbortController().signal;
    await rodarNoAgy(escrita, { pasta, registro, sinal, executarProcesso: executar, lerStatus: async () => "" });
    assert.equal(chamadas[0].sinal, sinal);
  }));
