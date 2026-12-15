import assert from "node:assert/strict";
import { mkdtemp, readdir, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import {
  AdapterTimeoutError,
  AdapterRecordInsideFolderError,
  AdapterResponseError,
  AdapterOutputError,
  AdapterError,
} from "../shared/adapterErrors.mjs";
import { RESPONSE_SCHEMA } from "../shared/responseSchema.mjs";
import { PINNED_NOTICE } from "./pinnedNotice.mjs";
import { PRIVATE_CONFIG, PRIVATE_MODEL } from "./privateConfig.mjs";
import { OpencodeFreeLimitError, OpencodeNotFoundError, OpencodeWriteRoleError } from "./opencodeErrors.mjs";
import { runOnOpencode } from "./runOnOpencode.mjs";

const reading = { papel: "explorar", tarefa: "Where is X?", pronto: "The list with path and line.", partida: ["src/"] };
const response = { status: "PRONTO", resumo: "in src/x.mjs:4", pendente: "" };
const outputWithText = (text, changes = {}) => ({
  codigo: 0,
  prazoEsgotado: false,
  stdout: [
    JSON.stringify({ type: "step_start", part: {} }),
    JSON.stringify({ type: "text", part: { text: "reading files..." } }),
    JSON.stringify({ type: "text", part: { text } }),
    JSON.stringify({ type: "step_finish", part: { reason: "stop" } }),
  ].join("\n"),
  ...changes,
});
const success = outputWithText(JSON.stringify(response));

// the part's folder and the logs folder are siblings: the log stays outside the part's folder
async function withLog(body) {
  const root = await mkdtemp(path.join(tmpdir(), "soul-agents-opencode-"));
  try {
    await body(path.join(root, "parte"), path.join(root, "registro.log"));
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

function fakeExecutor(output) {
  const chamadas = [];
  const executar = async (request) => {
    chamadas.push(request);
    return typeof output === "function" ? output(request) : output;
  };
  return { executar, chamadas };
}

test("runs with the exact arguments and environment of the private mode, stdin closed, and deletes the temporary folder at the end", () =>
  withLog(async (folder, registro) => {
    let configFolderDuring = null;
    let filesInConfigDuring = null;
    const { executar, chamadas } = fakeExecutor(async (request) => {
      configFolderDuring = request.ambiente.XDG_CONFIG_HOME;
      filesInConfigDuring = await readdir(configFolderDuring);
      await writeFile(path.join(configFolderDuring, "criado.json"), "{}");
      return success;
    });
    const ambienteBase = {
      PATH: "/usr/bin",
      XDG_CONFIG_HOME: "/home/dev/.config",
      OPENCODE_CONFIG: "/etc/opencode.json",
      OPENCODE_API_KEY: "segredo",
      OPENCODE_CONFIG_CONTENT: '{"permission":{"bash":"allow"}}',
      opencode_custom: "nao-pode-herdar",
    };

    const result = await runOnOpencode(reading, {
      pasta: folder,
      registro,
      prazoEmMs: 1234,
      localizar: () => "/bin/opencode",
      ambienteBase,
      executarProcesso: executar,
      readStatus: async () => "",
    });

    assert.deepEqual(result, { modo: "leitura", ...response, registro, unrequestedFiles: [] });
    const [request] = chamadas;
    assert.equal(request.comando, "/bin/opencode");
    assert.equal(request.cwd, folder);
    assert.equal(request.prazoEmMs, 1234);
    assert.equal(request.registro, registro);
    assert.equal(request.entrada, undefined);

    assert.deepEqual(request.argumentos.slice(0, -1), ["run", "--pure", "--format", "json", "--print-logs", "--log-level", "ERROR", "-m", PRIVATE_MODEL]);
    const prompt = request.argumentos.at(-1);
    assert.ok(prompt.startsWith(PINNED_NOTICE));
    assert.ok(prompt.includes(JSON.stringify(RESPONSE_SCHEMA)));

    assert.deepEqual(filesInConfigDuring, []);
    const relative = path.relative(path.resolve(folder), path.resolve(configFolderDuring));
    assert.ok(relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative), "XDG_CONFIG_HOME must be outside the part folder");

    const config = JSON.parse(request.ambiente.OPENCODE_CONFIG_CONTENT);
    assert.deepEqual(config, PRIVATE_CONFIG);
    assert.equal(config.permission.edit, "deny");
    assert.equal(config.permission.bash, "deny");
    assert.equal(config.permission.grep, "deny");
    assert.equal(config.permission.webfetch, "deny");
    assert.equal(request.ambiente.PATH, "/usr/bin");
    const opencodeKeys = Object.keys(request.ambiente).filter((key) => /^opencode_/i.test(key));
    assert.deepEqual(opencodeKeys.sort(), ["OPENCODE_CONFIG_CONTENT", "OPENCODE_DISABLE_CLAUDE_CODE", "OPENCODE_DISABLE_EXTERNAL_SKILLS", "OPENCODE_DISABLE_PROJECT_CONFIG"]);
    assert.equal(request.ambiente.PWD, folder);

    await assert.rejects(stat(configFolderDuring), { code: "ENOENT" });
  }));

test("accepts a valid response inside a code fence", () =>
  withLog(async (folder, registro) => {
    const fenced = outputWithText(`\`\`\`json\n${JSON.stringify(response)}\n\`\`\``);
    const result = await runOnOpencode(reading, {
      pasta: folder, registro, comando: "/bin/opencode",
      executarProcesso: fakeExecutor(fenced).executar, readStatus: async () => "",
    });
    assert.deepEqual(result, { modo: "leitura", ...response, registro, unrequestedFiles: [] });
  }));

test("returns the files that changed without being asked", () =>
  withLog(async (folder, registro) => {
    const states = ["?? velho.txt\0", "?? velho.txt\0 M src/a.js\0"];
    const result = await runOnOpencode(reading, {
      pasta: folder, registro, comando: "/bin/opencode",
      executarProcesso: fakeExecutor(success).executar, readStatus: async () => states.shift(),
    });
    assert.deepEqual(result.unrequestedFiles, ["src/a.js"]);
  }));

test("an exhausted deadline surfaces as an AdapterTimeoutError, carries what changed, and deletes the temporary folder", () =>
  withLog(async (folder, registro) => {
    let configFolder = null;
    const states = ["", " M x.js\0"];
    const { executar } = fakeExecutor(async (request) => {
      configFolder = request.ambiente.XDG_CONFIG_HOME;
      return { codigo: null, stdout: "", prazoEsgotado: true };
    });
    await assert.rejects(
      runOnOpencode(reading, { pasta: folder, registro, prazoEmMs: 50, comando: "/bin/opencode", executarProcesso: executar, readStatus: async () => states.shift() }),
      (error) => error instanceof AdapterTimeoutError && error.cli === "opencode" && error.prazoEmMs === 50 && error.registro === registro && error.unrequestedFiles.join() === "x.js",
    );
    await assert.rejects(stat(configFolder), { code: "ENOENT" });
  }));

test("a non-zero exit, an invalid response and output without text surface typed and delete the temporary folder", () =>
  withLog(async (folder, registro) => {
    const cases = [
      [{ codigo: 1, stdout: "", prazoEsgotado: false }, AdapterOutputError],
      [outputWithText("not json"), AdapterResponseError],
      [outputWithText(JSON.stringify({ status: "OK", resumo: "r", pendente: "" })), AdapterResponseError],
      [{ codigo: 0, stdout: JSON.stringify({ type: "step_finish" }), prazoEsgotado: false }, AdapterResponseError],
    ];
    for (const [output, ErrorType] of cases) {
      let configFolder = null;
      const { executar } = fakeExecutor(async (request) => {
        configFolder = request.ambiente.XDG_CONFIG_HOME;
        return output;
      });
      await assert.rejects(
        runOnOpencode(reading, { pasta: folder, registro, comando: "/bin/opencode", executarProcesso: executar, readStatus: async () => "" }),
        ErrorType,
      );
      await assert.rejects(stat(configFolder), { code: "ENOENT" });
    }
  }));

test("a failure starting the process also deletes the temporary folder", () =>
  withLog(async (folder, registro) => {
    let configFolder = null;
    const { executar } = fakeExecutor(async (request) => {
      configFolder = request.ambiente.XDG_CONFIG_HOME;
      throw new Error("spawn failed");
    });
    await assert.rejects(
      runOnOpencode(reading, { pasta: folder, registro, comando: "/bin/opencode", executarProcesso: executar, readStatus: async () => "" }),
      /spawn failed/,
    );
    await assert.rejects(stat(configFolder), { code: "ENOENT" });
  }));

test("a role that writes is refused with OpencodeWriteRoleError before running anything", () =>
  withLog(async (folder, registro) => {
    for (const papel of ["front", "mecanico", "regra", "testes-de-dados"]) {
      const { executar, chamadas } = fakeExecutor(success);
      await assert.rejects(
        runOnOpencode({ ...reading, papel }, {
          pasta: folder, registro, comando: "/bin/opencode",
          executarProcesso: executar,
          readStatus: async () => assert.fail("should not read the status"),
        }),
        (error) => error instanceof OpencodeWriteRoleError && error instanceof AdapterError && error.papel === papel,
      );
      assert.equal(chamadas.length, 0);
    }
  }));

test("an unknown role is an error before running anything", () =>
  withLog(async (folder, registro) => {
    const { executar, chamadas } = fakeExecutor(success);
    await assert.rejects(
      runOnOpencode({ ...reading, papel: "x" }, { pasta: folder, registro, comando: "/bin/opencode", executarProcesso: executar }),
      /unknown role/,
    );
    assert.equal(chamadas.length, 0);
  }));

test("a log inside the part's folder is refused before running", () =>
  withLog(async (folder) => {
    const { executar, chamadas } = fakeExecutor(success);
    const registro = path.join(folder, "registro.log");
    await assert.rejects(
      runOnOpencode(reading, { pasta: folder, registro, comando: "/bin/opencode", executarProcesso: executar, readStatus: async () => "" }),
      AdapterRecordInsideFolderError,
    );
    assert.equal(chamadas.length, 0);
  }));

test("with no command given and no opencode on PATH, it surfaces OpencodeNotFoundError before running", () =>
  withLog(async (folder, registro) => {
    const { executar, chamadas } = fakeExecutor(success);
    await assert.rejects(
      runOnOpencode(reading, { pasta: folder, registro, localizar: () => null, executarProcesso: executar, readStatus: async () => "" }),
      OpencodeNotFoundError,
    );
    assert.equal(chamadas.length, 0);
  }));

test("a failure reading the status after the error does not hide the original error: the message is appended", () =>
  withLog(async (folder, registro) => {
    let reads = 0;
    const readStatus = async () => { if (++reads === 2) throw new Error("git failed"); return ""; };
    await assert.rejects(
      runOnOpencode(reading, {
        pasta: folder, registro, comando: "/bin/opencode",
        executarProcesso: fakeExecutor({ codigo: 7, stdout: "", prazoEsgotado: false }).executar,
        readStatus,
      }),
      (error) => error instanceof AdapterOutputError && error.codigo === 7 && /code 7/.test(error.message) && /git failed/.test(error.message),
    );
  }));

test("passes the signal on and uses the default deadline of 300_000 ms", () =>
  withLog(async (folder, registro) => {
    const { executar, chamadas } = fakeExecutor(success);
    const control = new AbortController();
    await runOnOpencode(reading, { pasta: folder, registro, comando: "/bin/opencode", sinal: control.signal, executarProcesso: executar, readStatus: async () => "" });
    assert.equal(chamadas[0].sinal.aborted, false);
    control.abort();
    assert.equal(chamadas[0].sinal.aborted, true);
    assert.equal(chamadas[0].prazoEmMs, 300_000);
  }));

test("an exhausted free quota aborts at once, even with the message split across two chunks", () =>
  withLog(async (folder, registro) => {
    const { executar } = fakeExecutor(async ({ aoLerStderr, sinal }) => {
      aoLerStderr('level=ERROR error="AI_APICallError: Free usage li');
      assert.equal(sinal.aborted, false);
      aoLerStderr("mit reached. Free models...");
      assert.equal(sinal.aborted, true);
      return { codigo: null, stdout: "", prazoEsgotado: false };
    });
    await assert.rejects(
      runOnOpencode(reading, { pasta: folder, registro, comando: "/bin/opencode", executarProcesso: executar, readStatus: async () => "" }),
      (error) => error instanceof OpencodeFreeLimitError && error.registro === registro,
    );
  }));

test("if the response had already left when the quota ran out, it counts", () =>
  withLog(async (folder, registro) => {
    const { executar } = fakeExecutor(async ({ aoLerStderr }) => {
      aoLerStderr("Free usage limit reached");
      return success;
    });
    const result = await runOnOpencode(reading, { pasta: folder, registro, comando: "/bin/opencode", executarProcesso: executar, readStatus: async () => "" });
    assert.equal(result.status, "PRONTO");
  }));

test("another error on stderr does not abort: the response counts", () =>
  withLog(async (folder, registro) => {
    const { executar } = fakeExecutor(async ({ aoLerStderr }) => {
      aoLerStderr("level=ERROR Service Unavailable");
      return success;
    });
    const result = await runOnOpencode(reading, { pasta: folder, registro, comando: "/bin/opencode", executarProcesso: executar, readStatus: async () => "" });
    assert.equal(result.status, "PRONTO");
  }));
