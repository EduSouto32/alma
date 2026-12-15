import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { gravarArquivo } from "./gravarArquivo.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-gravar-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

test("cria o arquivo que não existe, sem deixar temporário", () => {
  const pasta = join(raiz, "novo");
  mkdirSync(pasta);
  gravarArquivo(join(pasta, "a.md"), "conteúdo\n");
  assert.equal(readFileSync(join(pasta, "a.md"), "utf8"), "conteúdo\n");
  assert.deepEqual(readdirSync(pasta), ["a.md"]);
});

test("troca o arquivo que existe pelo conteúdo novo inteiro", () => {
  const caminho = join(raiz, "settings.json");
  writeFileSync(caminho, '{ "antigo": true }\n');
  gravarArquivo(caminho, '{ "novo": true }\n');
  assert.equal(readFileSync(caminho, "utf8"), '{ "novo": true }\n');
});

test("na falha, o erro sobe e não sobra temporário", () => {
  const pasta = join(raiz, "falha");
  mkdirSync(join(pasta, "ocupado"), { recursive: true }); // uma pasta no lugar do arquivo: a troca falha
  assert.throws(() => gravarArquivo(join(pasta, "ocupado"), "x"));
  assert.deepEqual(readdirSync(pasta), ["ocupado"]);
});

test("numa pasta que não existe, o erro sobe sem criar nada", () => {
  assert.throws(() => gravarArquivo(join(raiz, "nao-existe", "a.md"), "x"), /ENOENT/);
});
