import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AdapterTimeoutError, AdapterRecordInsideFolderError, AdapterResponseError, AdapterOutputError } from "../shared/adapterErrors.mjs";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { runOnAgy } from "./runOnAgy.mjs";

const reading = { papel: "explorar", tarefa: "Where is X?", pronto: "The list." };
const writing = { papel: "front", tarefa: "Build the screen.", pronto: "Screen done.", arquivos: ["web/tela/"], partida: ["web/"] };
const response = { status: "PRONTO", resumo: "done", pendente: "" };
const success = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: response }) };

// the part's folder and the logs folder are siblings: the log stays outside the part's folder
async function withLog(body) {
  const root = await mkdtemp(path.join(tmpdir(), "soul-agents-agy-"));
  try {
    await body(path.join(root, "parte"), path.join(root, "registro.log"));
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

function fakeExecutor(output) {
  const chamadas = [];
  const executar = async (request) => { chamadas.push(request); return typeof output === "function" ? output(request) : output; };
  return { executar, chamadas };
}

test("in read mode, runs with --mode plan in the folder, writes the schema next to the log and returns the response", () =>
  withLog(async (folder, registro) => {
    const { executar, chamadas } = fakeExecutor(success);
    const result = await runOnAgy(reading, { pasta: folder, registro, prazoEmMs: 1234, executarProcesso: executar, readStatus: async () => "" });
    assert.deepEqual(result, { modo: "leitura", ...response, registro, unrequestedFiles: [] });
    const [request] = chamadas;
    assert.equal(request.comando, "agy");
    assert.equal(request.cwd, folder);
    assert.equal(request.prazoEmMs, 1234);
    assert.equal(request.registro, registro);
    assert.equal(request.argumentos[request.argumentos.indexOf("--mode") + 1], "plan");
    const schemaFile = request.argumentos[request.argumentos.indexOf("--json-schema") + 1];
    assert.equal(schemaFile, `${registro}.esquema.json`);
    assert.deepEqual(JSON.parse(await readFile(schemaFile, "utf8")), RESPONSE_SCHEMA);
  }));

test("in implementation, runs with accept-edits, puts the files in the prompt and does not read git", () =>
  withLog(async (folder, registro) => {
    const { executar, chamadas } = fakeExecutor(success);
    const readStatus = async () => assert.fail("should not read the status");
    const result = await runOnAgy(writing, { pasta: folder, registro, executarProcesso: executar, readStatus });
    assert.equal(result.modo, "implementacao");
    assert.deepEqual(result.unrequestedFiles, []);
    const args = chamadas[0].argumentos;
    assert.equal(args[args.indexOf("--mode") + 1], "accept-edits");
    assert.match(args[args.indexOf("-p") + 1], /may touch[^\n]*\n- web\/tela\//);
    assert.equal(chamadas[0].prazoEmMs, 900_000);
  }));

test("the default deadline depends on the mode: reading 5 min, writing 15 min", () =>
  withLog(async (folder, registro) => {
    const { executar, chamadas } = fakeExecutor(success);
    await runOnAgy(reading, { pasta: folder, registro, executarProcesso: executar, readStatus: async () => "" });
    await runOnAgy(writing, { pasta: folder, registro, executarProcesso: executar, readStatus: async () => "" });
    assert.deepEqual(chamadas.map((request) => request.prazoEmMs), [300_000, 900_000]);
  }));

test("in read mode, returns the files that changed without being asked", () =>
  withLog(async (folder, registro) => {
    const states = ["?? velho.txt\0", "?? velho.txt\0 M src/a.js\0"];
    const result = await runOnAgy(reading, { pasta: folder, registro, executarProcesso: fakeExecutor(success).executar, readStatus: async () => states.shift() });
    assert.deepEqual(result.unrequestedFiles, ["src/a.js"]);
  }));

test("an exhausted deadline surfaces as an AdapterTimeoutError, and in read mode the error carries what changed", () =>
  withLog(async (folder, registro) => {
    const states = ["", " M x.js\0"];
    await assert.rejects(
      runOnAgy(reading, { pasta: folder, registro, prazoEmMs: 50, executarProcesso: fakeExecutor({ codigo: null, stdout: "", prazoEsgotado: true }).executar, readStatus: async () => states.shift() }),
      (error) => error instanceof AdapterTimeoutError && error.prazoEmMs === 50 && error.registro === registro && error.unrequestedFiles.join() === "x.js",
    );
  }));

test("a non-zero exit and malformed output surface typed", () =>
  withLog(async (folder, registro) => {
    const options = (output) => ({ pasta: folder, registro, executarProcesso: fakeExecutor(output).executar, readStatus: async () => "" });
    await assert.rejects(runOnAgy(reading, options({ codigo: 1, stdout: "", prazoEsgotado: false })), AdapterOutputError);
    await assert.rejects(runOnAgy(reading, options({ codigo: 0, stdout: "junk", prazoEsgotado: false })), AdapterResponseError);
    await assert.rejects(runOnAgy(writing, options({ codigo: 0, stdout: "{}", prazoEsgotado: false })), AdapterResponseError);
  }));

test("an unknown role is an error before running anything", () =>
  withLog(async (folder, registro) => {
    const { executar, chamadas } = fakeExecutor(success);
    await assert.rejects(runOnAgy({ ...reading, papel: "x" }, { pasta: folder, registro, executarProcesso: executar }), /unknown role/);
    assert.equal(chamadas.length, 0);
  }));

test("a log inside the part's folder is refused before running or writing the schema", () =>
  withLog(async (folder) => {
    const { executar, chamadas } = fakeExecutor(success);
    const registro = path.join(folder, "registro.log");
    await assert.rejects(runOnAgy(reading, { pasta: folder, registro, executarProcesso: executar, readStatus: async () => "" }), AdapterRecordInsideFolderError);
    assert.equal(chamadas.length, 0);
  }));

test("a failure reading the status after the error does not hide the original error: the message is appended", () =>
  withLog(async (folder, registro) => {
    let reads = 0;
    const readStatus = async () => { if (++reads === 2) throw new Error("git failed"); return ""; };
    await assert.rejects(
      runOnAgy(reading, { pasta: folder, registro, executarProcesso: fakeExecutor({ codigo: 7, stdout: "", prazoEsgotado: false }).executar, readStatus }),
      (error) => error instanceof AdapterOutputError && error.codigo === 7 && /code 7/.test(error.message) && /git failed/.test(error.message),
    );
  }));

test("passes the signal on to the process runner", () =>
  withLog(async (folder, registro) => {
    const { executar, chamadas } = fakeExecutor(success);
    const sinal = new AbortController().signal;
    await runOnAgy(writing, { pasta: folder, registro, sinal, executarProcesso: executar, readStatus: async () => "" });
    assert.equal(chamadas[0].sinal, sinal);
  }));
