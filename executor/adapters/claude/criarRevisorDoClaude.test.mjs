import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { ErroDeRespostaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { soLeitura } from "./agenteDoClaudeParaTeste.mjs";
import { criarRevisorDoClaude } from "./criarRevisorDoClaude.mjs";
import { ESQUEMA_DA_REVISAO } from "./esquemaDaRevisao.mjs";
import { ErroDeFalhaDoClaude } from "./errosDoClaude.mjs";

const raiz = path.resolve("raiz");
const opcoes = { pasta: path.join(raiz, "parte"), registro: path.join(raiz, "r.log") };
const pedido = { parte: { tarefa: "T", pronto: "P", arquivos: ["a/"] }, diff: "+x", modo: "normal" };
const achado = { arquivo: "a.js", linha: 2, defeito: "d", correcao: "c", bloqueia: true };
const saidaCom = (structured_output) => ({ codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output }) });

function executorFalso(saida) {
  const chamadas = [];
  return { chamadas, executar: async (p) => { chamadas.push(p); return saida; } };
}
const revisor = () => criarRevisorDoClaude({ agente: soLeitura(), caminhoDoPadrao: "C:/alma/CLAUDE.md" });

test("devolve o veredito, os achados e o não conferido; o prompt vai pelo stdin e o esquema é o da revisão", async () => {
  const resposta = { veredito: "FALHOU", achados: [achado], naoConferido: "performance" };
  const { executar, chamadas } = executorFalso(saidaCom(resposta));
  const resultado = await revisor()(pedido, { ...opcoes, executarProcesso: executar });
  assert.deepEqual(resultado, resposta);
  assert.match(chamadas[0].entrada, /Modo: normal/);
  const args = chamadas[0].argumentos;
  assert.deepEqual(JSON.parse(args[args.indexOf("--json-schema") + 1]), ESQUEMA_DA_REVISAO);
  assert.ok(!args.some((a) => /^Bash/.test(a)), "o revisor não tem terminal");
});

test("PASSOU com observações é aceito; PASSOU com achado que bloqueia, FALHOU sem nenhum que bloqueia e a linha 0 são erro tipado", async () => {
  const observacao = { ...achado, bloqueia: false };
  const { executar } = executorFalso(saidaCom({ veredito: "PASSOU", achados: [observacao], naoConferido: "" }));
  assert.equal((await revisor()(pedido, { ...opcoes, executarProcesso: executar })).veredito, "PASSOU");
  for (const resposta of [
    { veredito: "PASSOU", achados: [achado], naoConferido: "" },
    { veredito: "FALHOU", achados: [observacao], naoConferido: "" },
    { veredito: "FALHOU", achados: [{ ...achado, linha: 0 }], naoConferido: "" },
  ]) {
    await assert.rejects(revisor()(pedido, { ...opcoes, executarProcesso: executorFalso(saidaCom(resposta)).executar }), ErroDeRespostaDoAdaptador);
  }
});

test("textos longos e com quebras de linha saem normalizados", async () => {
  const resposta = { veredito: "FALHOU", achados: [{ ...achado, defeito: "a\nb", correcao: "c".repeat(5_000) }], naoConferido: "" };
  const { executar } = executorFalso(saidaCom(resposta));
  const { achados } = await revisor()(pedido, { ...opcoes, executarProcesso: executar });
  assert.equal(achados[0].defeito, "a b");
  assert.equal(achados[0].correcao.length, 1_000);
});

test("FALHOU sem achado e resposta fora do formato são ErroDeRespostaDoAdaptador", async () => {
  for (const resposta of [{ veredito: "FALHOU", achados: [], naoConferido: "" }, { veredito: "TALVEZ", achados: [], naoConferido: "" }, {}]) {
    const { executar } = executorFalso(saidaCom(resposta));
    await assert.rejects(revisor()(pedido, { ...opcoes, executarProcesso: executar }), (e) => e instanceof ErroDeRespostaDoAdaptador && e.cli === "claude");
  }
});

test("is_error sobe tipado", async () => {
  const { executar } = executorFalso({ codigo: 1, prazoEsgotado: false, stdout: '{"is_error":true,"subtype":"error_max_turns"}' });
  await assert.rejects(revisor()(pedido, { ...opcoes, executarProcesso: executar }), ErroDeFalhaDoClaude);
});

test("modo desconhecido é erro antes de rodar o processo", async () => {
  const { executar, chamadas } = executorFalso(saidaCom({}));
  await assert.rejects(revisor()({ ...pedido, modo: "x" }, { ...opcoes, executarProcesso: executar }), /modo de revisão/);
  assert.equal(chamadas.length, 0);
});
