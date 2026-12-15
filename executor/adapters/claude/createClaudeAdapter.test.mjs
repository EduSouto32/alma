import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterResponseError } from "../shared/adapterErrors.mjs";
import { withTerminal, readOnly } from "./claudeAgentForTest.mjs";
import { createClaudeAdapter } from "./createClaudeAdapter.mjs";
import { ClaudeInvalidCheckError, ClaudeFailureError } from "./claudeErrors.mjs";

const root = path.resolve("raiz");
const baseOptions = { pasta: path.join(root, "parte"), registro: path.join(root, "registro.log") };
const reading = { papel: "explorar", tarefa: "Where is X?", pronto: "The list." };
const writing = { papel: "front", tarefa: "Build the screen.", pronto: "Screen done.", arquivos: ["web/tela/"] };
const response = { status: "PRONTO", resumo: "done", pendente: "" };
const success = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: response }) };
const config = { check: "npm test", caminhoDoPadrao: "C:/soul-agents/CLAUDE.md" };

function fakeExecutor(output) {
  const chamadas = [];
  return { chamadas, executar: async (p) => { chamadas.push(p); return output; } };
}

test("in read mode returns the same format as runOnAgy and passes the prompt through stdin with the Claude notice", async () => {
  const { executar, chamadas } = fakeExecutor(success);
  const run = createClaudeAdapter({ agente: readOnly(), ...config });
  const result = await run(reading, { ...baseOptions, executarProcesso: executar, readStatus: async () => "" });
  assert.deepEqual(result, { modo: "leitura", ...response, registro: baseOptions.registro, unrequestedFiles: [] });
  assert.match(chamadas[0].entrada, /^Rules for this run:/);
  assert.match(chamadas[0].entrada, /Task:\nWhere is X\?/);
});

test("in implementation, does not read git and puts the part's files in the prompt", async () => {
  const { executar, chamadas } = fakeExecutor(success);
  const run = createClaudeAdapter({ agente: withTerminal(), ...config });
  const result = await run(writing, { ...baseOptions, executarProcesso: executar, readStatus: async () => assert.fail("should not read the status") });
  assert.equal(result.modo, "implementacao");
  assert.deepEqual(result.unrequestedFiles, []);
  assert.match(chamadas[0].entrada, /run the check exactly as it is, `npm test`/);
  assert.match(chamadas[0].entrada, /may touch[^\n]*\n- web\/tela\//);
});

test("in read mode points out what changed without being asked", async () => {
  const { executar } = fakeExecutor(success);
  const states = ["", "?? x.js\0"];
  const run = createClaudeAdapter({ agente: readOnly(), ...config });
  const result = await run(reading, { ...baseOptions, executarProcesso: executar, readStatus: async () => states.shift() });
  assert.deepEqual(result.unrequestedFiles, ["x.js"]);
});

test("a response outside the status schema is an AdapterResponseError", async () => {
  const { executar } = fakeExecutor({ ...success, stdout: JSON.stringify({ structured_output: { status: "TALVEZ", resumo: "", pendente: "" } }) });
  const run = createClaudeAdapter({ agente: readOnly(), ...config });
  await assert.rejects(run(writing, { ...baseOptions, executarProcesso: executar }), (e) => e instanceof AdapterResponseError && /invalid status/.test(e.message));
});

test("is_error and deadline surface typed; in read mode the error carries what changed", async () => {
  const run = createClaudeAdapter({ agente: readOnly(), ...config });
  const statusReader = () => { const states = ["", "?? y.js\0"]; return async () => states.shift() ?? "?? y.js\0"; };
  await assert.rejects(
    run(reading, { ...baseOptions, executarProcesso: fakeExecutor({ codigo: 1, prazoEsgotado: false, stdout: '{"is_error":true,"subtype":"error_during_execution"}' }).executar, readStatus: statusReader() }),
    (e) => e instanceof ClaudeFailureError && e.unrequestedFiles.join() === "y.js",
  );
  await assert.rejects(
    run(reading, { ...baseOptions, prazoEmMs: 5, executarProcesso: fakeExecutor({ codigo: null, prazoEsgotado: true, stdout: "" }).executar, readStatus: statusReader() }),
    AdapterTimeoutError,
  );
});

test("a failure reading the status does not hide the claude error", async () => {
  const run = createClaudeAdapter({ agente: readOnly(), ...config });
  let reads = 0;
  const readStatus = async () => { if (++reads > 1) throw new Error("git failed"); return ""; };
  await assert.rejects(
    run(reading, { ...baseOptions, executarProcesso: fakeExecutor({ codigo: 7, prazoEsgotado: false, stdout: "" }).executar, readStatus }),
    (e) => e.codigo === 7 && /git failed/.test(e.message),
  );
});

test("an unknown role is an error", async () => {
  const run = createClaudeAdapter({ agente: readOnly(), ...config });
  await assert.rejects(run({ ...reading, papel: "inexistente" }, baseOptions), /unknown role/);
});

test("an invalid check on an agent with a terminal fails when the adapter is created, not at the first part", () => {
  assert.throws(() => createClaudeAdapter({ agente: withTerminal(), ...config, check: "npm test (x)" }), ClaudeInvalidCheckError);
});
