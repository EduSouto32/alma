import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AdapterBuildError } from "./adapterBuildError.mjs";
import { prepareClaudeStandard } from "./prepareClaudeStandard.mjs";

async function withSoulAgents({ claude = "# Standard\n@EU.md\nEnd\n", eu }, body) {
  const root = await mkdtemp(path.join(tmpdir(), "soul-agents-teste-"));
  const soulAgents = path.join(root, "soul-agents");
  const temporary = path.join(root, "tmp");
  await mkdir(soulAgents);
  await mkdir(temporary);
  if (claude !== null) await writeFile(path.join(soulAgents, "CLAUDE.md"), claude);
  if (eu !== undefined) await writeFile(path.join(soulAgents, "EU.md"), eu);
  try {
    await body(soulAgents, temporary);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test("writes CLAUDE.md with EU.md in place of the import, in a temporary folder outside soul-agents", () =>
  withSoulAgents({ eu: "I am the owner.\n" }, async (soulAgents, temporary) => {
    const { caminho } = await prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporary });
    assert.equal(await readFile(caminho, "utf8"), "# Standard\nI am the owner.\nEnd\n");
    assert.ok(caminho.startsWith(temporary));
    assert.deepEqual((await readdir(soulAgents)).sort(), ["CLAUDE.md", "EU.md"]);
  }));

test("without EU.md the import line disappears and the rest stays", () =>
  withSoulAgents({}, async (soulAgents, temporary) => {
    const { caminho } = await prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporary });
    assert.equal(await readFile(caminho, "utf8"), "# Standard\n\nEnd\n");
  }));

test("remover deletes the whole temporary folder, and can be called again", () =>
  withSoulAgents({}, async (soulAgents, temporary) => {
    const { caminho, remover } = await prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporary });
    await remover();
    await assert.rejects(stat(path.dirname(caminho)), { code: "ENOENT" });
    await remover();
    assert.deepEqual(await readdir(temporary), []);
  }));

test("two executions do not share the folder", () =>
  withSoulAgents({}, async (soulAgents, temporary) => {
    const first = await prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporary });
    const second = await prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporary });
    assert.notEqual(path.dirname(first.caminho), path.dirname(second.caminho));
  }));

test("missing CLAUDE.md is an AdapterBuildError with the folder in the message, creating nothing", () =>
  withSoulAgents({ claude: null }, async (soulAgents, temporary) => {
    await assert.rejects(prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporary }), (e) => e instanceof AdapterBuildError && e.message.includes(soulAgents));
    assert.deepEqual(await readdir(temporary), []);
  }));
