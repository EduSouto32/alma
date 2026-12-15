import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { ErroDePrazoDoAdaptador, ErroDeRespostaDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { comTerminal, soLeitura } from "./agenteDoClaudeParaTeste.mjs";
import { criarAdaptadorDoClaude } from "./criarAdaptadorDoClaude.mjs";
import { ErroDeCheckInvalidoDoClaude, ErroDeFalhaDoClaude } from "./errosDoClaude.mjs";

const raiz = path.resolve("raiz");
const opcoesBase = { pasta: path.join(raiz, "parte"), registro: path.join(raiz, "registro.log") };
const leitura = { papel: "explorar", tarefa: "Onde fica X?", pronto: "A lista." };
const escrita = { papel: "front", tarefa: "Faça a tela.", pronto: "Tela pronta.", arquivos: ["web/tela/"] };
const resposta = { status: "PRONTO", resumo: "feito", pendente: "" };
const sucesso = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: resposta }) };
const configuracao = { check: "npm test", caminhoDoPadrao: "C:/alma/CLAUDE.md" };

function executorFalso(saida) {
  const chamadas = [];
  return { chamadas, executar: async (p) => { chamadas.push(p); return saida; } };
}

test("em leitura devolve o mesmo formato do rodarNoAgy e leva o prompt pelo stdin com o aviso do Claude", async () => {
  const { executar, chamadas } = executorFalso(sucesso);
  const rodar = criarAdaptadorDoClaude({ agente: soLeitura(), ...configuracao });
  const resultado = await rodar(leitura, { ...opcoesBase, executarProcesso: executar, lerStatus: async () => "" });
  assert.deepEqual(resultado, { modo: "leitura", ...resposta, registro: opcoesBase.registro, arquivosSemPedido: [] });
  assert.match(chamadas[0].entrada, /^Regras desta execução:/);
  assert.match(chamadas[0].entrada, /Tarefa:\nOnde fica X\?/);
});

test("em implementação, não lê o git e põe os arquivos da parte no prompt", async () => {
  const { executar, chamadas } = executorFalso(sucesso);
  const rodar = criarAdaptadorDoClaude({ agente: comTerminal(), ...configuracao });
  const resultado = await rodar(escrita, { ...opcoesBase, executarProcesso: executar, lerStatus: async () => assert.fail("não deveria ler o status") });
  assert.equal(resultado.modo, "implementacao");
  assert.deepEqual(resultado.arquivosSemPedido, []);
  assert.match(chamadas[0].entrada, /rode o check exatamente como está, `npm test`/);
  assert.match(chamadas[0].entrada, /pode tocar[^\n]*\n- web\/tela\//);
});

test("em leitura aponta o que mudou sem pedido", async () => {
  const { executar } = executorFalso(sucesso);
  const estados = ["", "?? x.js\0"];
  const rodar = criarAdaptadorDoClaude({ agente: soLeitura(), ...configuracao });
  const resultado = await rodar(leitura, { ...opcoesBase, executarProcesso: executar, lerStatus: async () => estados.shift() });
  assert.deepEqual(resultado.arquivosSemPedido, ["x.js"]);
});

test("resposta fora do esquema do status é ErroDeRespostaDoAdaptador", async () => {
  const { executar } = executorFalso({ ...sucesso, stdout: JSON.stringify({ structured_output: { status: "TALVEZ", resumo: "", pendente: "" } }) });
  const rodar = criarAdaptadorDoClaude({ agente: soLeitura(), ...configuracao });
  await assert.rejects(rodar(escrita, { ...opcoesBase, executarProcesso: executar }), (e) => e instanceof ErroDeRespostaDoAdaptador && /status inválido/.test(e.message));
});

test("is_error e prazo sobem tipados; em leitura o erro leva o que mudou", async () => {
  const rodar = criarAdaptadorDoClaude({ agente: soLeitura(), ...configuracao });
  const status = () => { const estados = ["", "?? y.js\0"]; return async () => estados.shift() ?? "?? y.js\0"; };
  await assert.rejects(
    rodar(leitura, { ...opcoesBase, executarProcesso: executorFalso({ codigo: 1, prazoEsgotado: false, stdout: '{"is_error":true,"subtype":"error_during_execution"}' }).executar, lerStatus: status() }),
    (e) => e instanceof ErroDeFalhaDoClaude && e.arquivosSemPedido.join() === "y.js",
  );
  await assert.rejects(
    rodar(leitura, { ...opcoesBase, prazoEmMs: 5, executarProcesso: executorFalso({ codigo: null, prazoEsgotado: true, stdout: "" }).executar, lerStatus: status() }),
    ErroDePrazoDoAdaptador,
  );
});

test("falha ao ler o status não esconde o erro do claude", async () => {
  const rodar = criarAdaptadorDoClaude({ agente: soLeitura(), ...configuracao });
  let leituras = 0;
  const lerStatus = async () => { if (++leituras > 1) throw new Error("git quebrou"); return ""; };
  await assert.rejects(
    rodar(leitura, { ...opcoesBase, executarProcesso: executorFalso({ codigo: 7, prazoEsgotado: false, stdout: "" }).executar, lerStatus }),
    (e) => e.codigo === 7 && /git quebrou/.test(e.message),
  );
});

test("papel desconhecido é erro", async () => {
  const rodar = criarAdaptadorDoClaude({ agente: soLeitura(), ...configuracao });
  await assert.rejects(rodar({ ...leitura, papel: "inexistente" }, opcoesBase), /papel desconhecido/);
});

test("check inválido num agente com terminal falha ao criar o adaptador, não na primeira parte", () => {
  assert.throws(() => criarAdaptadorDoClaude({ agente: comTerminal(), ...configuracao, check: "npm test (x)" }), ErroDeCheckInvalidoDoClaude);
});
