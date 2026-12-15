import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { AdapterBuildError } from "./adapterBuildError.mjs";
import { prepareClaudeStandard } from "./prepareClaudeStandard.mjs";

async function comAlma({ claude = "# Padrão\n@EU.md\nFim\n", eu }, corpo) {
  const raiz = await mkdtemp(path.join(tmpdir(), "soul-agents-teste-"));
  const soulAgents = path.join(raiz, "soul-agents");
  const temporaria = path.join(raiz, "tmp");
  await mkdir(soulAgents);
  await mkdir(temporaria);
  if (claude !== null) await writeFile(path.join(soulAgents, "CLAUDE.md"), claude);
  if (eu !== undefined) await writeFile(path.join(soulAgents, "EU.md"), eu);
  try {
    await corpo(soulAgents, temporaria);
  } finally {
    await rm(raiz, { recursive: true, force: true });
  }
}

test("grava o CLAUDE.md com o EU.md no lugar da importação, numa pasta temporária fora da soul-agents", () =>
  comAlma({ eu: "Sou o dono.\n" }, async (soulAgents, temporaria) => {
    const { caminho } = await prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporaria });
    assert.equal(await readFile(caminho, "utf8"), "# Padrão\nSou o dono.\nFim\n");
    assert.ok(caminho.startsWith(temporaria));
    assert.deepEqual((await readdir(soulAgents)).sort(), ["CLAUDE.md", "EU.md"]);
  }));

test("sem EU.md a linha da importação some e o resto fica", () =>
  comAlma({}, async (soulAgents, temporaria) => {
    const { caminho } = await prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporaria });
    assert.equal(await readFile(caminho, "utf8"), "# Padrão\n\nFim\n");
  }));

test("remover apaga a pasta temporária inteira, e pode ser chamado de novo", () =>
  comAlma({}, async (soulAgents, temporaria) => {
    const { caminho, remover } = await prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporaria });
    await remover();
    await assert.rejects(stat(path.dirname(caminho)), { code: "ENOENT" });
    await remover();
    assert.deepEqual(await readdir(temporaria), []);
  }));

test("duas execuções não dividem a pasta", () =>
  comAlma({}, async (soulAgents, temporaria) => {
    const a = await prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporaria });
    const b = await prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporaria });
    assert.notEqual(path.dirname(a.caminho), path.dirname(b.caminho));
  }));

test("CLAUDE.md ausente é AdapterBuildError com a pasta na mensagem, sem criar nada", () =>
  comAlma({ claude: null }, async (soulAgents, temporaria) => {
    await assert.rejects(prepareClaudeStandard({ pastaDaAlma: soulAgents, pastaTemporaria: temporaria }), (e) => e instanceof AdapterBuildError && e.message.includes(soulAgents));
    assert.deepEqual(await readdir(temporaria), []);
  }));
