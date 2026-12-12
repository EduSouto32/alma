import assert from "node:assert/strict";
import { mkdtemp, mkdir, readdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { ErroDeMontagemDosAdaptadores } from "./erroDeMontagemDosAdaptadores.mjs";
import { prepararPadraoDoClaude } from "./prepararPadraoDoClaude.mjs";

async function comAlma({ claude = "# Padrão\n@EU.md\nFim\n", eu }, corpo) {
  const raiz = await mkdtemp(path.join(tmpdir(), "alma-teste-"));
  const alma = path.join(raiz, "alma");
  const temporaria = path.join(raiz, "tmp");
  await mkdir(alma);
  await mkdir(temporaria);
  if (claude !== null) await writeFile(path.join(alma, "CLAUDE.md"), claude);
  if (eu !== undefined) await writeFile(path.join(alma, "EU.md"), eu);
  try {
    await corpo(alma, temporaria);
  } finally {
    await rm(raiz, { recursive: true, force: true });
  }
}

test("grava o CLAUDE.md com o EU.md no lugar da importação, numa pasta temporária fora da alma", () =>
  comAlma({ eu: "Sou o dono.\n" }, async (alma, temporaria) => {
    const { caminho } = await prepararPadraoDoClaude({ pastaDaAlma: alma, pastaTemporaria: temporaria });
    assert.equal(await readFile(caminho, "utf8"), "# Padrão\nSou o dono.\nFim\n");
    assert.ok(caminho.startsWith(temporaria));
    assert.deepEqual((await readdir(alma)).sort(), ["CLAUDE.md", "EU.md"]);
  }));

test("sem EU.md a linha da importação some e o resto fica", () =>
  comAlma({}, async (alma, temporaria) => {
    const { caminho } = await prepararPadraoDoClaude({ pastaDaAlma: alma, pastaTemporaria: temporaria });
    assert.equal(await readFile(caminho, "utf8"), "# Padrão\n\nFim\n");
  }));

test("remover apaga a pasta temporária inteira, e pode ser chamado de novo", () =>
  comAlma({}, async (alma, temporaria) => {
    const { caminho, remover } = await prepararPadraoDoClaude({ pastaDaAlma: alma, pastaTemporaria: temporaria });
    await remover();
    await assert.rejects(stat(path.dirname(caminho)), { code: "ENOENT" });
    await remover();
    assert.deepEqual(await readdir(temporaria), []);
  }));

test("duas execuções não dividem a pasta", () =>
  comAlma({}, async (alma, temporaria) => {
    const a = await prepararPadraoDoClaude({ pastaDaAlma: alma, pastaTemporaria: temporaria });
    const b = await prepararPadraoDoClaude({ pastaDaAlma: alma, pastaTemporaria: temporaria });
    assert.notEqual(path.dirname(a.caminho), path.dirname(b.caminho));
  }));

test("CLAUDE.md ausente é ErroDeMontagemDosAdaptadores com a pasta na mensagem, sem criar nada", () =>
  comAlma({ claude: null }, async (alma, temporaria) => {
    await assert.rejects(prepararPadraoDoClaude({ pastaDaAlma: alma, pastaTemporaria: temporaria }), (e) => e instanceof ErroDeMontagemDosAdaptadores && e.message.includes(alma));
    assert.deepEqual(await readdir(temporaria), []);
  }));
