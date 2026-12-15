import assert from "node:assert/strict";
import { test } from "node:test";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { AdapterPromptTooLargeError } from "../shared/adapterErrors.mjs";
import { agentForTest, withTerminal, readOnly } from "./claudeAgentForTest.mjs";
import { ClaudeInvalidCheckError } from "./claudeErrors.mjs";
import { buildClaudeArguments } from "./buildClaudeArguments.mjs";

const base = { esquema: RESPONSE_SCHEMA, caminhoDoPadrao: "C:/soul-agents/CLAUDE.md", check: "npm test" };
const valorDe = (argumentos, flag) => argumentos[argumentos.indexOf(flag) + 1];

test("monta o comando provado: restrito, sem herdar configuração, modo default e saída em JSON", () => {
  const argumentos = buildClaudeArguments({ ...base, agente: withTerminal() });
  assert.equal(argumentos[0], "-p");
  assert.ok(argumentos.includes("--restricted") && argumentos.includes("--strict-mcp-config") && argumentos.includes("--no-session-persistence"));
  assert.equal(valorDe(argumentos, "--setting-sources"), "");
  assert.equal(valorDe(argumentos, "--permission-mode"), "default");
  assert.equal(valorDe(argumentos, "--agent"), "implementer");
  assert.equal(valorDe(argumentos, "--output-format"), "json");
  assert.equal(valorDe(argumentos, "--append-system-prompt-file"), "C:/soul-agents/CLAUDE.md");
  assert.deepEqual(JSON.parse(valorDe(argumentos, "--json-schema")), RESPONSE_SCHEMA);
});

test("nunca usa acceptEdits, bypass nem pula permissões, e o prompt não está nos argumentos", () => {
  const argumentos = buildClaudeArguments({ ...base, agente: withTerminal() });
  assert.ok(!argumentos.some((a) => /acceptEdits|bypass|dangerously/i.test(a)));
});

test("--tools leva as ferramentas do agente e StructuredOutput, e o --agents também", () => {
  const argumentos = buildClaudeArguments({ ...base, agente: readOnly() });
  assert.equal(valorDe(argumentos, "--tools"), "Read,Grep,Glob,StructuredOutput");
  assert.deepEqual(JSON.parse(valorDe(argumentos, "--agents")).implementer.tools, ["Read", "Grep", "Glob", "StructuredOutput"]);
});

test("--allowedTools leva cada regra como um argumento, sem o Bash puro, até a próxima opção", () => {
  const argumentos = buildClaudeArguments({ ...base, agente: withTerminal() });
  const de = argumentos.indexOf("--allowedTools") + 1;
  const ate = argumentos.indexOf("--append-system-prompt-file");
  assert.deepEqual(argumentos.slice(de, ate), ["Read", "Grep", "Glob", "Edit", "Write", "Bash(npm test)", "Bash(git status)", "Bash(git status --short)", "Bash(git diff)", "Bash(git diff HEAD)"]);
});

test("check inválido num agente com terminal é erro explícito; num agente sem terminal, não", () => {
  assert.throws(() => buildClaudeArguments({ ...base, agente: withTerminal(), check: "a (b)" }), ClaudeInvalidCheckError);
  assert.doesNotThrow(() => buildClaudeArguments({ ...base, agente: readOnly(), check: "a (b)" }));
});

test("linha de comando grande demais (corpo do agente enorme) é AdapterPromptTooLargeError do claude", () => {
  const agente = { ...agentForTest(), corpo: "x".repeat(30_000) };
  assert.throws(() => buildClaudeArguments({ ...base, agente }), (e) => e instanceof AdapterPromptTooLargeError && e.cli === "claude");
});
