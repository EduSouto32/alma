import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { cwdDoSlug } from "./cwdDoSlug.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-cwd-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

function slugCom(nome, transcricoes) {
  const pasta = join(raiz, nome);
  mkdirSync(pasta);
  for (const [arquivo, linhas] of Object.entries(transcricoes)) writeFileSync(join(pasta, arquivo), linhas.join("\n") + "\n");
  return pasta;
}

test("acha o cwd depois de linhas que não o trazem ou que não são JSON", () => {
  const pasta = slugCom("a", { "s.jsonl": ['{"type":"summary"}', "lixo", '{"cwd":"/projetos/x"}'] });
  assert.equal(cwdDoSlug(pasta), "/projetos/x");
});

test("slug sem transcrição ou sem cwd: null", () => {
  assert.equal(cwdDoSlug(slugCom("b", {})), null);
  assert.equal(cwdDoSlug(slugCom("c", { "s.jsonl": ['{"type":"summary"}'] })), null);
});
