import assert from "node:assert/strict";
import { test } from "node:test";
import { ESQUEMA_DA_RESPOSTA } from "../shared/esquemaDaResposta.mjs";
import { ErroDePromptGrandeDemaisDoAdaptador } from "../shared/errosDoAdaptador.mjs";
import { agenteParaTeste, comTerminal, soLeitura } from "./agenteDoClaudeParaTeste.mjs";
import { ErroDeCheckInvalidoDoClaude } from "./errosDoClaude.mjs";
import { montarArgumentosDoClaude } from "./montarArgumentosDoClaude.mjs";

const base = { esquema: ESQUEMA_DA_RESPOSTA, caminhoDoPadrao: "C:/alma/CLAUDE.md", check: "npm test" };
const valorDe = (argumentos, flag) => argumentos[argumentos.indexOf(flag) + 1];

test("monta o comando provado: restrito, sem herdar configuração, modo default e saída em JSON", () => {
  const argumentos = montarArgumentosDoClaude({ ...base, agente: comTerminal() });
  assert.equal(argumentos[0], "-p");
  assert.ok(argumentos.includes("--restricted") && argumentos.includes("--strict-mcp-config") && argumentos.includes("--no-session-persistence"));
  assert.equal(valorDe(argumentos, "--setting-sources"), "");
  assert.equal(valorDe(argumentos, "--permission-mode"), "default");
  assert.equal(valorDe(argumentos, "--agent"), "implementador");
  assert.equal(valorDe(argumentos, "--output-format"), "json");
  assert.equal(valorDe(argumentos, "--append-system-prompt-file"), "C:/alma/CLAUDE.md");
  assert.deepEqual(JSON.parse(valorDe(argumentos, "--json-schema")), ESQUEMA_DA_RESPOSTA);
});

test("nunca usa acceptEdits, bypass nem pula permissões, e o prompt não está nos argumentos", () => {
  const argumentos = montarArgumentosDoClaude({ ...base, agente: comTerminal() });
  assert.ok(!argumentos.some((a) => /acceptEdits|bypass|dangerously/i.test(a)));
});

test("--tools leva as ferramentas do agente e StructuredOutput, e o --agents também", () => {
  const argumentos = montarArgumentosDoClaude({ ...base, agente: soLeitura() });
  assert.equal(valorDe(argumentos, "--tools"), "Read,Grep,Glob,StructuredOutput");
  assert.deepEqual(JSON.parse(valorDe(argumentos, "--agents")).implementador.tools, ["Read", "Grep", "Glob", "StructuredOutput"]);
});

test("--allowedTools leva cada regra como um argumento, sem o Bash puro, até a próxima opção", () => {
  const argumentos = montarArgumentosDoClaude({ ...base, agente: comTerminal() });
  const de = argumentos.indexOf("--allowedTools") + 1;
  const ate = argumentos.indexOf("--append-system-prompt-file");
  assert.deepEqual(argumentos.slice(de, ate), ["Read", "Grep", "Glob", "Edit", "Write", "Bash(npm test)", "Bash(git status)", "Bash(git status --short)", "Bash(git diff)", "Bash(git diff HEAD)"]);
});

test("check inválido num agente com terminal é erro explícito; num agente sem terminal, não", () => {
  assert.throws(() => montarArgumentosDoClaude({ ...base, agente: comTerminal(), check: "a (b)" }), ErroDeCheckInvalidoDoClaude);
  assert.doesNotThrow(() => montarArgumentosDoClaude({ ...base, agente: soLeitura(), check: "a (b)" }));
});

test("linha de comando grande demais (corpo do agente enorme) é ErroDePromptGrandeDemaisDoAdaptador do claude", () => {
  const agente = { ...agenteParaTeste(), corpo: "x".repeat(30_000) };
  assert.throws(() => montarArgumentosDoClaude({ ...base, agente }), (e) => e instanceof ErroDePromptGrandeDemaisDoAdaptador && e.cli === "claude");
});
