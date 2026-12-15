import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterResponseError } from "../shared/adapterErrors.mjs";
import { withTerminal, readOnly } from "./claudeAgentForTest.mjs";
import { createClaudeAdapter } from "./createClaudeAdapter.mjs";
import { ClaudeInvalidCheckError, ClaudeFailureError } from "./claudeErrors.mjs";

const raiz = path.resolve("raiz");
const opcoesBase = { pasta: path.join(raiz, "parte"), registro: path.join(raiz, "registro.log") };
const leitura = { papel: "explorar", tarefa: "Onde fica X?", pronto: "A lista." };
const escrita = { papel: "front", tarefa: "Faça a tela.", pronto: "Tela pronta.", arquivos: ["web/tela/"] };
const resposta = { status: "PRONTO", resumo: "feito", pendente: "" };
const sucesso = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: resposta }) };
const configuracao = { check: "npm test", caminhoDoPadrao: "C:/soul-agents/CLAUDE.md" };

function executorFalso(saida) {
  const chamadas = [];
  return { chamadas, executar: async (p) => { chamadas.push(p); return saida; } };
}

test("em leitura devolve o mesmo formato do runOnAgy e leva o prompt pelo stdin com o aviso do Claude", async () => {
  const { executar, chamadas } = executorFalso(sucesso);
  const rodar = createClaudeAdapter({ agente: readOnly(), ...configuracao });
  const resultado = await rodar(leitura, { ...opcoesBase, executarProcesso: executar, readStatus: async () => "" });
  assert.deepEqual(resultado, { modo: "leitura", ...resposta, registro: opcoesBase.registro, unrequestedFiles: [] });
  assert.match(chamadas[0].entrada, /^Regras desta execução:/);
  assert.match(chamadas[0].entrada, /Tarefa:\nOnde fica X\?/);
});

test("em implementação, não lê o git e põe os arquivos da parte no prompt", async () => {
  const { executar, chamadas } = executorFalso(sucesso);
  const rodar = createClaudeAdapter({ agente: withTerminal(), ...configuracao });
  const resultado = await rodar(escrita, { ...opcoesBase, executarProcesso: executar, readStatus: async () => assert.fail("não deveria ler o status") });
  assert.equal(resultado.modo, "implementacao");
  assert.deepEqual(resultado.unrequestedFiles, []);
  assert.match(chamadas[0].entrada, /rode o check exatamente como está, `npm test`/);
  assert.match(chamadas[0].entrada, /pode tocar[^\n]*\n- web\/tela\//);
});

test("em leitura aponta o que mudou sem pedido", async () => {
  const { executar } = executorFalso(sucesso);
  const estados = ["", "?? x.js\0"];
  const rodar = createClaudeAdapter({ agente: readOnly(), ...configuracao });
  const resultado = await rodar(leitura, { ...opcoesBase, executarProcesso: executar, readStatus: async () => estados.shift() });
  assert.deepEqual(resultado.unrequestedFiles, ["x.js"]);
});

test("resposta fora do esquema do status é AdapterResponseError", async () => {
  const { executar } = executorFalso({ ...sucesso, stdout: JSON.stringify({ structured_output: { status: "TALVEZ", resumo: "", pendente: "" } }) });
  const rodar = createClaudeAdapter({ agente: readOnly(), ...configuracao });
  await assert.rejects(rodar(escrita, { ...opcoesBase, executarProcesso: executar }), (e) => e instanceof AdapterResponseError && /status inválido/.test(e.message));
});

test("is_error e prazo sobem tipados; em leitura o erro leva o que mudou", async () => {
  const rodar = createClaudeAdapter({ agente: readOnly(), ...configuracao });
  const status = () => { const estados = ["", "?? y.js\0"]; return async () => estados.shift() ?? "?? y.js\0"; };
  await assert.rejects(
    rodar(leitura, { ...opcoesBase, executarProcesso: executorFalso({ codigo: 1, prazoEsgotado: false, stdout: '{"is_error":true,"subtype":"error_during_execution"}' }).executar, readStatus: status() }),
    (e) => e instanceof ClaudeFailureError && e.unrequestedFiles.join() === "y.js",
  );
  await assert.rejects(
    rodar(leitura, { ...opcoesBase, prazoEmMs: 5, executarProcesso: executorFalso({ codigo: null, prazoEsgotado: true, stdout: "" }).executar, readStatus: status() }),
    AdapterTimeoutError,
  );
});

test("falha ao ler o status não esconde o erro do claude", async () => {
  const rodar = createClaudeAdapter({ agente: readOnly(), ...configuracao });
  let leituras = 0;
  const readStatus = async () => { if (++leituras > 1) throw new Error("git quebrou"); return ""; };
  await assert.rejects(
    rodar(leitura, { ...opcoesBase, executarProcesso: executorFalso({ codigo: 7, prazoEsgotado: false, stdout: "" }).executar, readStatus }),
    (e) => e.codigo === 7 && /git quebrou/.test(e.message),
  );
});

test("papel desconhecido é erro", async () => {
  const rodar = createClaudeAdapter({ agente: readOnly(), ...configuracao });
  await assert.rejects(rodar({ ...leitura, papel: "inexistente" }, opcoesBase), /papel desconhecido/);
});

test("check inválido num agente com terminal falha ao criar o adaptador, não na primeira parte", () => {
  assert.throws(() => createClaudeAdapter({ agente: withTerminal(), ...configuracao, check: "npm test (x)" }), ClaudeInvalidCheckError);
});
