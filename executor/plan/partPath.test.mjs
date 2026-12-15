import assert from "node:assert/strict";
import { test } from "node:test";
import { pathCovers, pathsOverlap, invalidPathReason, normalizePath } from "./partPath.mjs";

test("normaliza barra invertida, barras repetidas, espaços e segmentos \".\"", () => {
  assert.equal(normalizePath(".\\src\\\\a.ts"), "src/a.ts");
  assert.equal(normalizePath("././src//x/"), "src/x");
  assert.equal(normalizePath(" src/./a.ts "), "src/a.ts");
  assert.equal(normalizePath("/etc/x"), "/etc/x");
});

test("aceita caminho relativo de arquivo e de pasta", () => {
  assert.equal(invalidPathReason("src/a.ts"), null);
  assert.equal(invalidPathReason("src/pedidos/"), null);
});

test("recusa vazio, raiz, absoluto, home e caminho que sobe com ..", () => {
  for (const caminho of ["", "  ", ".", "./", "/", "/etc/x", "C:/x", "c:\\x", "~/x", "../fora", "src/../../x", "./.", 3, null]) {
    assert.notEqual(invalidPathReason(caminho), null, `deveria recusar ${JSON.stringify(caminho)}`);
  }
});

test("recusa arquivo de segredo", () => {
  assert.match(invalidPathReason("api/.env.local"), /segredo/);
});

test("sobreposição: mesmo arquivo, pasta que cobre o arquivo e caixa diferente", () => {
  assert.equal(pathsOverlap("src/a.ts", "src/a.ts"), true);
  assert.equal(pathsOverlap("src/", "src/x/a.ts"), true);
  assert.equal(pathsOverlap("src/x/a.ts", "src/"), true);
  assert.equal(pathsOverlap("Src/A.ts", "src\\a.ts"), true);
});

test("sobreposição: pasta sem / no fim, espaços e segmentos \".\" não escondem o conflito", () => {
  assert.equal(pathsOverlap("src/pedidos", "src/pedidos/x.ts"), true);
  assert.equal(pathsOverlap("src/a", "src/a/"), true);
  assert.equal(pathsOverlap(" src/a.ts", "src/a.ts"), true);
  assert.equal(pathsOverlap("src/./a.ts", "src/a.ts"), true);
});

test("sem sobreposição: irmãos e prefixo que não é pasta", () => {
  assert.equal(pathsOverlap("src/a.ts", "src/b.ts"), false);
  assert.equal(pathsOverlap("src/pedido/", "src/pedidos/x.ts"), false);
  assert.equal(pathsOverlap("src/a", "src/a.ts"), false);
});

test("pathCovers: arquivo exato e tudo abaixo de uma pasta, com ou sem / no fim", () => {
  assert.equal(pathCovers("src/a.js", "src/a.js"), true);
  assert.equal(pathCovers("src/", "src/x/a.js"), true);
  assert.equal(pathCovers("src", "src/a.js"), true);
});

test("pathCovers: prefixo parcial de nome e o contrário não cobrem", () => {
  assert.equal(pathCovers("src/", "src2/a.js"), false);
  assert.equal(pathCovers("src/a.js", "src"), false);
});

test("pathCovers: ignora caixa e barra invertida, e a raiz não cobre nada", () => {
  assert.equal(pathCovers("src\\", "SRC/a.js"), true);
  assert.equal(pathCovers(".", "a.txt"), false);
  assert.equal(pathCovers("", "a.txt"), false);
});
