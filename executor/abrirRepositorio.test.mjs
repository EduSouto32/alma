import assert from "node:assert/strict";
import { mkdtemp, realpath, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { abrirRepositorio } from "./abrirRepositorio.mjs";
import { ErroDeRepositorio } from "./erroDeRepositorio.mjs";

test("acha a raiz do repositório a partir de uma subpasta e devolve a pasta temporária real", async () => {
  const raiz = await abrirRepositorio(path.join(import.meta.dirname, "execution"));
  assert.equal(raiz.raizDoRepo, await realpath(path.resolve(import.meta.dirname, "..")));
  assert.equal(raiz.pastaTemporaria, await realpath(tmpdir()));
});

test("recusa com ErroDeRepositorio fora de um repositório", async () => {
  const fora = await mkdtemp(path.join(tmpdir(), "fora-do-repo-"));
  try {
    await assert.rejects(abrirRepositorio(fora), (erro) => {
      assert.ok(erro instanceof ErroDeRepositorio);
      assert.match(erro.message, /Não é um repositório git utilizável aqui/);
      return true;
    });
  } finally {
    await rm(fora, { recursive: true, force: true });
  }
});
