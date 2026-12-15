import assert from "node:assert/strict";
import { cp, mkdtemp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { runOnAgy } from "./adapters/agy/runOnAgy.mjs";
import { runOnOpencode } from "./adapters/opencode/runOnOpencode.mjs";
import { AdapterBuildError } from "./adapterBuildError.mjs";
import { buildAdapters } from "./buildAdapters.mjs";

const REAL_AGENTS = new URL("../agents", import.meta.url);
const part = (role, extras = {}) => ({ id: role, papel: role, tarefa: "t", pronto: "p", ...extras });
const plan = (parts, check = "npm test") => ({ check, partes: parts });

async function withSoulAgents({ claude = "# Standard\n@EU.md\n", eu = "I am the owner.\n" } = {}, body) {
  const root = await mkdtemp(path.join(tmpdir(), "soul-agents-teste-"));
  const soulAgents = path.join(root, "soul-agents");
  const temporary = path.join(root, "tmp");
  await mkdir(temporary);
  await mkdir(soulAgents);
  await cp(REAL_AGENTS, path.join(soulAgents, "agents"), { recursive: true });
  if (claude !== null) await writeFile(path.join(soulAgents, "CLAUDE.md"), claude);
  if (eu !== null) await writeFile(path.join(soulAgents, "EU.md"), eu);
  try {
    await body({ pastaDaAlma: soulAgents, pastaTemporaria: temporary });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

const success = { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: { status: "PRONTO", resumo: "ok", pendente: "" } }) };

const withOpencode = () => "/bin/opencode";
const withoutOpencode = () => null;
const keysOf = (assembly) => Object.keys(assembly.adaptadores).sort();

test("read-only plan on Gemini: agy and the opencode backup, no reviewer, does not require CLAUDE.md or a temporary folder", async () => {
  const assembly = await buildAdapters({ plano: plan([part("explorar")]), pastaDaAlma: path.join(tmpdir(), "nao-existe-alma"), localizar: withOpencode });
  assert.deepEqual(keysOf(assembly), ["gemini", "opencode"]);
  assert.equal(assembly.adaptadores.gemini, runOnAgy);
  assert.equal(assembly.adaptadores.opencode, runOnOpencode);
  assert.equal(assembly.reviewer, undefined);
  assert.deepEqual(assembly.avisos, []);
  await assembly.limpar();
});

test("plan without explorar does not look for OpenCode", () =>
  withSoulAgents({}, async (options) => {
    const localizar = () => assert.fail("should not look for opencode");
    const assembly = await buildAdapters({ plano: plan([part("front"), part("regra", { revisar: true })]), ...options, localizar });
    assert.deepEqual(assembly.avisos, []);
    await assembly.limpar();
  }));

test("front and mecanico get the implementer backup, which runs with the check and the standard, and limpar deletes the folder", () =>
  withSoulAgents({}, async (options) => {
    for (const role of ["front", "mecanico"]) {
      const assembly = await buildAdapters({ plano: plan([part(role)]), ...options });
      assert.deepEqual(keysOf(assembly), ["gemini", "implementer"]);
      assert.equal(assembly.reviewer, undefined);
      assert.deepEqual(assembly.avisos, []);

      const calls = [];
      const runProcess = async (request) => { calls.push(request); return success; };
      await assembly.adaptadores.implementer(part(role), { pasta: path.join(options.pastaDaAlma, "parte"), registro: path.join(options.pastaTemporaria, "..", "r.log"), executarProcesso: runProcess, readStatus: async () => "" });
      assert.ok(calls[0].argumentos.includes("Bash(npm test)"));

      await assembly.limpar();
      assert.deepEqual(await readdir(options.pastaTemporaria), []);
    }
  }));

test("OpenCode not installed: the backup is left out and becomes a warning", async () => {
  const assembly = await buildAdapters({ plano: plan([part("explorar")]), localizar: withoutOpencode });
  assert.deepEqual(keysOf(assembly), ["gemini"]);
  assert.equal(assembly.avisos.length, 1);
  assert.match(assembly.avisos[0], /backup opencode unavailable: .*not found on PATH/);
});

async function assertImplementerBackupMissing(options, reason, assemblyPlan = plan([part("front")])) {
  const assembly = await buildAdapters({ plano: assemblyPlan, ...options });
  assert.deepEqual(keysOf(assembly), ["gemini"]);
  assert.equal(assembly.avisos.length, 1);
  assert.match(assembly.avisos[0], /^backup implementer unavailable: /);
  assert.match(assembly.avisos[0], reason);
  assert.deepEqual(await readdir(options.pastaTemporaria), []);
  await assembly.limpar();
}

test("missing CLAUDE.md: the implementer backup becomes a warning", () =>
  withSoulAgents({ claude: null }, (options) => assertImplementerBackupMissing(options, /CLAUDE\.md not found/)));

test("missing implementer agent: the backup becomes a warning", () =>
  withSoulAgents({}, async (options) => {
    await rm(path.join(options.pastaDaAlma, "agents", "implementer.md"));
    await assertImplementerBackupMissing(options, /agent "implementer" is invalid/);
  }));

test("invalid implementer agent: the backup becomes a warning", () =>
  withSoulAgents({}, async (options) => {
    await writeFile(path.join(options.pastaDaAlma, "agents", "implementer.md"), "no frontmatter");
    await assertImplementerBackupMissing(options, /agent "implementer" is invalid/);
  }));

test("check that Claude does not accept: the backup becomes a warning and the temporary folder is removed", () =>
  withSoulAgents({}, (options) => assertImplementerBackupMissing(options, /check/, plan([part("front")], "npm test (x)"))));

test("unexpected error while preparing the backup propagates, it does not become a warning", () =>
  withSoulAgents({ claude: null }, async (options) => {
    await mkdir(path.join(options.pastaDaAlma, "CLAUDE.md"));
    await assert.rejects(buildAdapters({ plano: plan([part("front")]), ...options }), (e) => e.code === "EISDIR");
    assert.deepEqual(await readdir(options.pastaTemporaria), []);
  }));

test("backup refused by the check does not take down the reviewer, and limpar deletes its folder", () =>
  withSoulAgents({}, async (options) => {
    const assembly = await buildAdapters({ plano: plan([part("front", { revisar: true })], "npm test (x)"), ...options });
    assert.deepEqual(keysOf(assembly), ["gemini"]);
    assert.equal(typeof assembly.reviewer, "function");
    assert.match(assembly.avisos[0], /backup implementer unavailable/);
    await assembly.limpar();
    assert.deepEqual(await readdir(options.pastaTemporaria), []);
  }));

test("without the backup agent, the main tester is still assembled", () =>
  withSoulAgents({}, async (options) => {
    await rm(path.join(options.pastaDaAlma, "agents", "implementer.md"));
    const assembly = await buildAdapters({ plano: plan([part("front"), part("testes-de-dados", { revisar: true })]), ...options });
    assert.deepEqual(keysOf(assembly), ["gemini", "tester"]);
    assert.match(assembly.avisos[0], /backup implementer unavailable/);
    await assembly.limpar();
  }));

test("main implementer and backup at the same time: the implementer stays required", () =>
  withSoulAgents({}, async (options) => {
    await rm(path.join(options.pastaDaAlma, "agents", "implementer.md"));
    await assert.rejects(
      buildAdapters({ plano: plan([part("front"), part("regra", { revisar: true })]), ...options }),
      (e) => e instanceof AdapterBuildError && /agent "implementer" is invalid/.test(e.message),
    );
    assert.deepEqual(await readdir(options.pastaTemporaria), []);
  }));

test("regra and testes-de-dados get implementer and tester; the standard passed to Claude includes EU.md", () =>
  withSoulAgents({}, async (options) => {
    const assembly = await buildAdapters({ plano: plan([part("front"), part("regra", { revisar: true }), part("testes-de-dados", { revisar: true })]), ...options });
    assert.deepEqual(Object.keys(assembly.adaptadores).sort(), ["gemini", "implementer", "tester"]);
    assert.equal(typeof assembly.reviewer, "function");

    const calls = [];
    const runProcess = async (request) => { calls.push(request); return success; };
    await assembly.adaptadores.implementer(part("regra"), { pasta: path.join(options.pastaDaAlma, "parte"), registro: path.join(options.pastaTemporaria, "..", "r.log"), executarProcesso: runProcess, readStatus: async () => "" });
    const args = calls[0].argumentos;
    const standardFile = args[args.indexOf("--append-system-prompt-file") + 1];
    assert.ok(standardFile.startsWith(options.pastaTemporaria));
    assert.match(await readFile(standardFile, "utf8"), /I am the owner\./);
    assert.ok(args.includes("Bash(npm test)"));

    await assembly.limpar();
    assert.deepEqual(await readdir(options.pastaTemporaria), []);
  }));

test("Gemini part with revisar: true also gets the reviewer, and the reviewer does not get a terminal", () =>
  withSoulAgents({}, async (options) => {
    const assembly = await buildAdapters({ plano: plan([part("front", { revisar: true })]), ...options });
    assert.deepEqual(keysOf(assembly), ["gemini", "implementer"]);
    const calls = [];
    const response = { veredito: "PASSOU", achados: [], naoConferido: "" };
    await assembly.reviewer(
      { parte: part("front"), diff: "+x", modo: "normal" },
      { pasta: options.pastaDaAlma, registro: path.join(options.pastaTemporaria, "..", "r.log"), executarProcesso: async (p) => { calls.push(p); return { codigo: 0, prazoEsgotado: false, stdout: JSON.stringify({ structured_output: response }) }; } },
    );
    assert.ok(!calls[0].argumentos.some((a) => a.startsWith("Bash")));
    await assembly.limpar();
  }));

test("missing CLAUDE.md is refused with a message, and without EU.md the assembly goes on", async () => {
  await withSoulAgents({ claude: null }, async (options) => {
    await assert.rejects(buildAdapters({ plano: plan([part("regra", { revisar: true })]), ...options }), (e) => e instanceof AdapterBuildError && /CLAUDE\.md/.test(e.message));
  });
  await withSoulAgents({ eu: null }, async (options) => {
    const assembly = await buildAdapters({ plano: plan([part("regra", { revisar: true })]), ...options });
    await assembly.limpar();
  });
});

test("invalid agent is refused with the name and the errors, leaving no temporary folder", () =>
  withSoulAgents({}, async (options) => {
    await writeFile(path.join(options.pastaDaAlma, "agents", "implementer.md"), "no frontmatter");
    await assert.rejects(buildAdapters({ plano: plan([part("regra", { revisar: true })]), ...options }), (e) => e instanceof AdapterBuildError && /agent "implementer" is invalid/.test(e.message));
    assert.deepEqual(await readdir(options.pastaTemporaria), []);
  }));

test("missing agent is refused with a message", () =>
  withSoulAgents({}, async (options) => {
    await rm(path.join(options.pastaDaAlma, "agents", "reviewer.md"));
    await assert.rejects(buildAdapters({ plano: plan([part("front", { revisar: true })]), ...options }), /agent "reviewer" is invalid/);
  }));

test("check that does not work as a rule is refused with a message and the temporary folder is removed", () =>
  withSoulAgents({}, async (options) => {
    await assert.rejects(buildAdapters({ plano: plan([part("regra", { revisar: true })], "npm test (x)"), ...options }), (e) => e instanceof AdapterBuildError && /check/.test(e.message));
    assert.deepEqual(await readdir(options.pastaTemporaria), []);
  }));

test("Gemini-only plan accepts a check that Claude would not accept", async () => {
  const assembly = await buildAdapters({ plano: plan([part("front")], "npm test (x)") });
  assert.deepEqual(keysOf(assembly), ["gemini"]);
  await assembly.limpar();
});
