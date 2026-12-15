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
const part = (role, extras = {}) => ({ id: role, role, task: "t", done: "p", ...extras });
const plan = (parts, check = "npm test") => ({ check, parts });

async function withSoulAgents({ claude = "# Standard\n@OWNER.md\n", ownerFile = "I am the owner.\n" } = {}, body) {
  const root = await mkdtemp(path.join(tmpdir(), "soul-agents-test-"));
  const soulAgents = path.join(root, "soul-agents");
  const temporary = path.join(root, "tmp");
  await mkdir(temporary);
  await mkdir(soulAgents);
  await cp(REAL_AGENTS, path.join(soulAgents, "agents"), { recursive: true });
  if (claude !== null) await writeFile(path.join(soulAgents, "CLAUDE.md"), claude);
  if (ownerFile !== null) await writeFile(path.join(soulAgents, "OWNER.md"), ownerFile);
  try {
    await body({ soulAgentsFolder: soulAgents, tempFolder: temporary });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

const success = { code: 0, timedOut: false, stdout: JSON.stringify({ structured_output: { status: "DONE", summary: "ok", pending: "" } }) };

const withOpencode = () => "/bin/opencode";
const withoutOpencode = () => null;
const keysOf = (assembly) => Object.keys(assembly.adapters).sort();

test("read-only plan on Gemini: agy and the opencode backup, no reviewer, does not require CLAUDE.md or a temporary folder", async () => {
  const assembly = await buildAdapters({ plan: plan([part("explore")]), soulAgentsFolder: path.join(tmpdir(), "does-not-exist-soul-agents"), locate: withOpencode });
  assert.deepEqual(keysOf(assembly), ["gemini", "opencode"]);
  assert.equal(assembly.adapters.gemini, runOnAgy);
  assert.equal(assembly.adapters.opencode, runOnOpencode);
  assert.equal(assembly.reviewer, undefined);
  assert.deepEqual(assembly.warnings, []);
  await assembly.clean();
});

test("plan without explore does not look for OpenCode", () =>
  withSoulAgents({}, async (options) => {
    const locate = () => assert.fail("should not look for opencode");
    const assembly = await buildAdapters({ plan: plan([part("front"), part("rule", { review: true })]), ...options, locate });
    assert.deepEqual(assembly.warnings, []);
    await assembly.clean();
  }));

test("front and mechanical get the implementer backup, which runs with the check and the standard, and clean deletes the folder", () =>
  withSoulAgents({}, async (options) => {
    for (const role of ["front", "mechanical"]) {
      const assembly = await buildAdapters({ plan: plan([part(role)]), ...options });
      assert.deepEqual(keysOf(assembly), ["gemini", "implementer"]);
      assert.equal(assembly.reviewer, undefined);
      assert.deepEqual(assembly.warnings, []);

      const calls = [];
      const runProcess = async (request) => { calls.push(request); return success; };
      await assembly.adapters.implementer(part(role), { folder: path.join(options.soulAgentsFolder, "part"), logFile: path.join(options.tempFolder, "..", "r.log"), processRunner: runProcess, readStatus: async () => "" });
      assert.ok(calls[0].args.includes("Bash(npm test)"));

      await assembly.clean();
      assert.deepEqual(await readdir(options.tempFolder), []);
    }
  }));

test("OpenCode not installed: the backup is left out and becomes a warning", async () => {
  const assembly = await buildAdapters({ plan: plan([part("explore")]), locate: withoutOpencode });
  assert.deepEqual(keysOf(assembly), ["gemini"]);
  assert.equal(assembly.warnings.length, 1);
  assert.match(assembly.warnings[0], /backup opencode unavailable: .*not found on PATH/);
});

async function assertImplementerBackupMissing(options, reason, assemblyPlan = plan([part("front")])) {
  const assembly = await buildAdapters({ plan: assemblyPlan, ...options });
  assert.deepEqual(keysOf(assembly), ["gemini"]);
  assert.equal(assembly.warnings.length, 1);
  assert.match(assembly.warnings[0], /^backup implementer unavailable: /);
  assert.match(assembly.warnings[0], reason);
  assert.deepEqual(await readdir(options.tempFolder), []);
  await assembly.clean();
}

test("missing CLAUDE.md: the implementer backup becomes a warning", () =>
  withSoulAgents({ claude: null }, (options) => assertImplementerBackupMissing(options, /CLAUDE\.md not found/)));

test("missing implementer agent: the backup becomes a warning", () =>
  withSoulAgents({}, async (options) => {
    await rm(path.join(options.soulAgentsFolder, "agents", "implementer.md"));
    await assertImplementerBackupMissing(options, /agent "implementer" is invalid/);
  }));

test("invalid implementer agent: the backup becomes a warning", () =>
  withSoulAgents({}, async (options) => {
    await writeFile(path.join(options.soulAgentsFolder, "agents", "implementer.md"), "no frontmatter");
    await assertImplementerBackupMissing(options, /agent "implementer" is invalid/);
  }));

test("check that Claude does not accept: the backup becomes a warning and the temporary folder is removed", () =>
  withSoulAgents({}, (options) => assertImplementerBackupMissing(options, /check/, plan([part("front")], "npm test (x)"))));

test("unexpected error while preparing the backup propagates, it does not become a warning", () =>
  withSoulAgents({ claude: null }, async (options) => {
    await mkdir(path.join(options.soulAgentsFolder, "CLAUDE.md"));
    await assert.rejects(buildAdapters({ plan: plan([part("front")]), ...options }), (e) => e.code === "EISDIR");
    assert.deepEqual(await readdir(options.tempFolder), []);
  }));

test("backup refused by the check does not take down the reviewer, and clean deletes its folder", () =>
  withSoulAgents({}, async (options) => {
    const assembly = await buildAdapters({ plan: plan([part("front", { review: true })], "npm test (x)"), ...options });
    assert.deepEqual(keysOf(assembly), ["gemini"]);
    assert.equal(typeof assembly.reviewer, "function");
    assert.match(assembly.warnings[0], /backup implementer unavailable/);
    await assembly.clean();
    assert.deepEqual(await readdir(options.tempFolder), []);
  }));

test("without the backup agent, the main tester is still assembled", () =>
  withSoulAgents({}, async (options) => {
    await rm(path.join(options.soulAgentsFolder, "agents", "implementer.md"));
    const assembly = await buildAdapters({ plan: plan([part("front"), part("data-tests", { review: true })]), ...options });
    assert.deepEqual(keysOf(assembly), ["gemini", "tester"]);
    assert.match(assembly.warnings[0], /backup implementer unavailable/);
    await assembly.clean();
  }));

test("main implementer and backup at the same time: the implementer stays required", () =>
  withSoulAgents({}, async (options) => {
    await rm(path.join(options.soulAgentsFolder, "agents", "implementer.md"));
    await assert.rejects(
      buildAdapters({ plan: plan([part("front"), part("rule", { review: true })]), ...options }),
      (e) => e instanceof AdapterBuildError && /agent "implementer" is invalid/.test(e.message),
    );
    assert.deepEqual(await readdir(options.tempFolder), []);
  }));

test("rule and data-tests get implementer and tester; the standard passed to Claude includes OWNER.md", () =>
  withSoulAgents({}, async (options) => {
    const assembly = await buildAdapters({ plan: plan([part("front"), part("rule", { review: true }), part("data-tests", { review: true })]), ...options });
    assert.deepEqual(Object.keys(assembly.adapters).sort(), ["gemini", "implementer", "tester"]);
    assert.equal(typeof assembly.reviewer, "function");

    const calls = [];
    const runProcess = async (request) => { calls.push(request); return success; };
    await assembly.adapters.implementer(part("rule"), { folder: path.join(options.soulAgentsFolder, "part"), logFile: path.join(options.tempFolder, "..", "r.log"), processRunner: runProcess, readStatus: async () => "" });
    const args = calls[0].args;
    const standardFile = args[args.indexOf("--append-system-prompt-file") + 1];
    assert.ok(standardFile.startsWith(options.tempFolder));
    assert.match(await readFile(standardFile, "utf8"), /I am the owner\./);
    assert.ok(args.includes("Bash(npm test)"));

    await assembly.clean();
    assert.deepEqual(await readdir(options.tempFolder), []);
  }));

test("Gemini part with review: true also gets the reviewer, and the reviewer does not get a terminal", () =>
  withSoulAgents({}, async (options) => {
    const assembly = await buildAdapters({ plan: plan([part("front", { review: true })]), ...options });
    assert.deepEqual(keysOf(assembly), ["gemini", "implementer"]);
    const calls = [];
    const response = { verdict: "PASSED", findings: [], notChecked: "" };
    await assembly.reviewer(
      { part: part("front"), diff: "+x", mode: "normal" },
      { folder: options.soulAgentsFolder, logFile: path.join(options.tempFolder, "..", "r.log"), processRunner: async (p) => { calls.push(p); return { code: 0, timedOut: false, stdout: JSON.stringify({ structured_output: response }) }; } },
    );
    assert.ok(!calls[0].args.some((a) => a.startsWith("Bash")));
    await assembly.clean();
  }));

test("missing CLAUDE.md is refused with a message, and without OWNER.md the assembly goes on", async () => {
  await withSoulAgents({ claude: null }, async (options) => {
    await assert.rejects(buildAdapters({ plan: plan([part("rule", { review: true })]), ...options }), (e) => e instanceof AdapterBuildError && /CLAUDE\.md/.test(e.message));
  });
  await withSoulAgents({ ownerFile: null }, async (options) => {
    const assembly = await buildAdapters({ plan: plan([part("rule", { review: true })]), ...options });
    await assembly.clean();
  });
});

test("invalid agent is refused with the name and the errors, leaving no temporary folder", () =>
  withSoulAgents({}, async (options) => {
    await writeFile(path.join(options.soulAgentsFolder, "agents", "implementer.md"), "no frontmatter");
    await assert.rejects(buildAdapters({ plan: plan([part("rule", { review: true })]), ...options }), (e) => e instanceof AdapterBuildError && /agent "implementer" is invalid/.test(e.message));
    assert.deepEqual(await readdir(options.tempFolder), []);
  }));

test("missing agent is refused with a message", () =>
  withSoulAgents({}, async (options) => {
    await rm(path.join(options.soulAgentsFolder, "agents", "reviewer.md"));
    await assert.rejects(buildAdapters({ plan: plan([part("front", { review: true })]), ...options }), /agent "reviewer" is invalid/);
  }));

test("check that does not work as a rule is refused with a message and the temporary folder is removed", () =>
  withSoulAgents({}, async (options) => {
    await assert.rejects(buildAdapters({ plan: plan([part("rule", { review: true })], "npm test (x)"), ...options }), (e) => e instanceof AdapterBuildError && /check/.test(e.message));
    assert.deepEqual(await readdir(options.tempFolder), []);
  }));

test("Gemini-only plan accepts a check that Claude would not accept", async () => {
  const assembly = await buildAdapters({ plan: plan([part("front")], "npm test (x)") });
  assert.deepEqual(keysOf(assembly), ["gemini"]);
  await assembly.clean();
});
