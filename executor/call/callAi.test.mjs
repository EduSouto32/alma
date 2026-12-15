import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AdapterOutputError } from "../adapters/shared/adapterErrors.mjs";
import { PUBLIC_PROFILE } from "../adapters/opencode/opencodeProfiles.mjs";
import { callAi } from "./callAi.mjs";
import { CallError } from "./callError.mjs";

const RESPONSE = { modo: "leitura", status: "PRONTO", resumo: "r", pendente: "", registro: "x", unrequestedFiles: [] };
const forbidden = (name) => () => assert.fail(`should not call ${name}`);

async function withCall(use) {
  const temporaryFolder = await mkdtemp(path.join(tmpdir(), "soul-agents-chamada-teste-"));
  const calls = [];
  const adapter = (ia, response = RESPONSE) => async (parte, opcoes) => {
    calls.push({ ia, parte, opcoes, material: (await stat(opcoes.pasta).catch(() => null))?.isDirectory() ?? false });
    if (response instanceof Error) throw response;
    return response;
  };
  const chamar = (request, response) => callAi({
    tarefa: "Where is X?", pastaTemporaria: temporaryFolder,
    adaptadores: { gemini: adapter("gemini", response), opencode: adapter("opencode", response) },
    clonar: forbidden("clonar"), conferirWorktree: forbidden("conferirWorktree"), readStatus: forbidden("readStatus"),
    ...request,
  });
  try {
    await use({ chamar, chamadas: calls, pastaTemporaria: temporaryFolder });
  } finally {
    await rm(temporaryFolder, { recursive: true, force: true });
  }
}

test("reading runs in the given folder, without the public profile, with the record outside it", () =>
  withCall(async ({ chamar, chamadas, pastaTemporaria }) => {
    for (const ia of ["gemini", "opencode"]) await chamar({ ia, modo: "leitura", pasta: "/projeto" });
    assert.deepEqual(chamadas.map((c) => [c.ia, c.parte.papel, c.opcoes.pasta, c.opcoes.perfil]), [
      ["gemini", "explorar", "/projeto", undefined], ["opencode", "explorar", "/projeto", undefined],
    ]);
    assert.ok(chamadas.every((c) => c.opcoes.registro.startsWith(pastaTemporaria)));
    assert.notEqual(chamadas[0].opcoes.registro, chamadas[1].opcoes.registro);
  }));

test("a reading that touched files returns which ones", () =>
  withCall(async ({ chamar }) => {
    const response = await chamar({ ia: "gemini", modo: "leitura", pasta: "/projeto" }, { ...RESPONSE, unrequestedFiles: ["a.mjs", "b.mjs"] });
    assert.equal(response.arquivos, "a.mjs, b.mjs");
  }));

test("implementation checks the worktree first and returns what changed in it", () =>
  withCall(async ({ chamar, chamadas }) => {
    const checked = [];
    const response = await chamar({
      ia: "gemini", modo: "implementacao", pasta: "/parte",
      conferirWorktree: async (folder) => { checked.push(folder); }, readStatus: async () => " M a.mjs\0?? b.mjs\0",
    });
    assert.deepEqual(checked, ["/parte"]);
    assert.equal(chamadas[0].parte.papel, "mecanico");
    assert.equal(response.arquivos, " M a.mjs, ?? b.mjs");
  }));

test("an implementation that fails midway says in the error what was left changed", () =>
  withCall(async ({ chamar }) => {
    const failure = new AdapterOutputError("agy", 1, "/t/registro.log");
    const request = { ia: "gemini", modo: "implementacao", pasta: "/parte", conferirWorktree: async () => {}, readStatus: async () => " M a.mjs\0" };
    await assert.rejects(chamar(request, failure), (error) => error === failure && error.unrequestedFiles[0] === " M a.mjs");
  }));

test("implementation in the main checkout does not call the AI", () =>
  withCall(async ({ chamar, chamadas, pastaTemporaria }) => {
    const conferirWorktree = async () => { throw new CallError("main checkout"); };
    await assert.rejects(chamar({ ia: "gemini", modo: "implementacao", pasta: "/p", conferirWorktree }), CallError);
    assert.equal(chamadas.length, 0);
    assert.deepEqual(await readdir(pastaTemporaria), []);
  }));

test("public with a folder runs in the clone, never in the local folder, and deletes the clone at the end", () =>
  withCall(async ({ chamar, chamadas }) => {
    await chamar({ ia: "opencode", modo: "publico", pasta: "/projeto", clonar: async ({ pasta, destino }) => { assert.equal(pasta, "/projeto"); await mkdir(destino); } });
    const [{ opcoes, material }] = chamadas;
    assert.notEqual(opcoes.pasta, "/projeto");
    assert.equal(material, true);
    assert.equal(opcoes.perfil, PUBLIC_PROFILE);
    await assert.rejects(stat(opcoes.pasta), { code: "ENOENT" });
  }));

test("public without a folder runs in an empty folder, without reading git status, and deletes it even on error", () =>
  withCall(async ({ chamar, chamadas }) => {
    await assert.rejects(chamar({ ia: "opencode", modo: "publico" }, new Error("failed")), /failed/);
    const [{ opcoes, material }] = chamadas;
    assert.equal(material, true);
    assert.equal(await opcoes.readStatus(), "");
    await assert.rejects(stat(opcoes.pasta), { code: "ENOENT" });
  }));

test("refused public mode neither runs nor falls back to another mode", () =>
  withCall(async ({ chamar, chamadas }) => {
    const clonar = async () => { throw new CallError("404"); };
    await assert.rejects(chamar({ ia: "opencode", modo: "publico", pasta: "/p", clonar }), CallError);
    assert.equal(chamadas.length, 0);
  }));

test("an empty task or one with a secret is refused without repeating the value", () =>
  withCall(async ({ chamar, chamadas }) => {
    const token = `ghp_${"a".repeat(36)}`;
    await assert.rejects(chamar({ ia: "gemini", modo: "leitura", pasta: "/p", tarefa: " \n" }), CallError);
    await assert.rejects(chamar({ ia: "gemini", modo: "leitura", pasta: "/p", tarefa: `use ${token}` }), (error) => error instanceof CallError && !error.message.includes(token));
    assert.equal(chamadas.length, 0);
  }));
