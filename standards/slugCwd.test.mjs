import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { slugCwd } from "./slugCwd.mjs";

const raiz = mkdtempSync(join(tmpdir(), "soul-agents-cwd-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

function slugCom(nome, transcricoes) {
  const pasta = join(raiz, nome);
  mkdirSync(pasta);
  for (const [arquivo, linhas] of Object.entries(transcricoes)) writeFileSync(join(pasta, arquivo), linhas.join("\n") + "\n");
  return pasta;
}

test("acha o cwd depois de linhas que não o trazem ou que não são JSON", () => {
  const pasta = slugCom("a", { "s.jsonl": ['{"type":"summary"}', "lixo", '{"cwd":"/projetos/x"}'] });
  assert.equal(slugCwd(pasta), "/projetos/x");
});

test("slug sem transcrição ou sem cwd: null", () => {
  assert.equal(slugCwd(slugCom("b", {})), null);
  assert.equal(slugCwd(slugCom("c", { "s.jsonl": ['{"type":"summary"}'] })), null);
});
