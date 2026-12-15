import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AdapterBuildError } from "./adapterBuildError.mjs";
import { prepareClaudeStandard } from "./prepareClaudeStandard.mjs";

async function withSoulAgents({ claude = "# Standard\n@OWNER.md\nEnd\n", ownerFile }, body) {
  const root = await mkdtemp(path.join(tmpdir(), "soul-agents-test-"));
  const soulAgents = path.join(root, "soul-agents");
  const temporary = path.join(root, "tmp");
  await mkdir(soulAgents);
  await mkdir(temporary);
  if (claude !== null) await writeFile(path.join(soulAgents, "CLAUDE.md"), claude);
  if (ownerFile !== undefined) await writeFile(path.join(soulAgents, "OWNER.md"), ownerFile);
  try {
    await body(soulAgents, temporary);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("writes CLAUDE.md with OWNER.md in place of the import, in a temporary folder outside soul-agents", () =>
  withSoulAgents({ ownerFile: "I am the owner.\n" }, async (soulAgents, temporary) => {
    const { filePath } = await prepareClaudeStandard({ soulAgentsFolder: soulAgents, tempFolder: temporary });
    assert.equal(await readFile(filePath, "utf8"), "# Standard\nI am the owner.\nEnd\n");
    assert.ok(filePath.startsWith(temporary));
    assert.deepEqual((await readdir(soulAgents)).sort(), ["CLAUDE.md", "OWNER.md"]);
  }));

test("without OWNER.md the import line disappears and the rest stays", () =>
  withSoulAgents({}, async (soulAgents, temporary) => {
    const { filePath } = await prepareClaudeStandard({ soulAgentsFolder: soulAgents, tempFolder: temporary });
    assert.equal(await readFile(filePath, "utf8"), "# Standard\n\nEnd\n");
  }));

test("remove deletes the whole temporary folder, and can be called again", () =>
  withSoulAgents({}, async (soulAgents, temporary) => {
    const { filePath, remove } = await prepareClaudeStandard({ soulAgentsFolder: soulAgents, tempFolder: temporary });
    await remove();
    await assert.rejects(stat(path.dirname(filePath)), { code: "ENOENT" });
    await remove();
    assert.deepEqual(await readdir(temporary), []);
  }));

test("two executions do not share the folder", () =>
  withSoulAgents({}, async (soulAgents, temporary) => {
    const first = await prepareClaudeStandard({ soulAgentsFolder: soulAgents, tempFolder: temporary });
    const second = await prepareClaudeStandard({ soulAgentsFolder: soulAgents, tempFolder: temporary });
    assert.notEqual(path.dirname(first.filePath), path.dirname(second.filePath));
  }));

test("missing CLAUDE.md is an AdapterBuildError with the folder in the message, creating nothing", () =>
  withSoulAgents({ claude: null }, async (soulAgents, temporary) => {
    await assert.rejects(prepareClaudeStandard({ soulAgentsFolder: soulAgents, tempFolder: temporary }), (e) => e instanceof AdapterBuildError && e.message.includes(soulAgents));
    assert.deepEqual(await readdir(temporary), []);
  }));
