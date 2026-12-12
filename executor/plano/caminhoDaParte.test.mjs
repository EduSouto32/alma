import assert from "node:assert/strict";
import { test } from "node:test";
import { caminhoCobre, caminhosSeSobrepoem, motivoDeCaminhoInvalido, normalizarCaminho } from "./caminhoDaParte.mjs";

test("normaliza barra invertida, barras repetidas, espaços e segmentos \".\"", () => {
  assert.equal(normalizarCaminho(".\\src\\\\a.ts"), "src/a.ts");
  assert.equal(normalizarCaminho("././src//x/"), "src/x");
  assert.equal(normalizarCaminho(" src/./a.ts "), "src/a.ts");
  assert.equal(normalizarCaminho("/etc/x"), "/etc/x");
});

test("aceita caminho relativo de arquivo e de pasta", () => {
  assert.equal(motivoDeCaminhoInvalido("src/a.ts"), null);
  assert.equal(motivoDeCaminhoInvalido("src/pedidos/"), null);
});

test("recusa vazio, raiz, absoluto, home e caminho que sobe com ..", () => {
  for (const caminho of ["", "  ", ".", "./", "/", "/etc/x", "C:/x", "c:\\x", "~/x", "../fora", "src/../../x", "./.", 3, null]) {
    assert.notEqual(motivoDeCaminhoInvalido(caminho), null, `deveria recusar ${JSON.stringify(caminho)}`);
  }
});

test("recusa arquivo de segredo", () => {
  assert.match(motivoDeCaminhoInvalido("api/.env.local"), /segredo/);
});

test("sobreposição: mesmo arquivo, pasta que cobre o arquivo e caixa diferente", () => {
  assert.equal(caminhosSeSobrepoem("src/a.ts", "src/a.ts"), true);
  assert.equal(caminhosSeSobrepoem("src/", "src/x/a.ts"), true);
  assert.equal(caminhosSeSobrepoem("src/x/a.ts", "src/"), true);
  assert.equal(caminhosSeSobrepoem("Src/A.ts", "src\\a.ts"), true);
});

test("sobreposição: pasta sem / no fim, espaços e segmentos \".\" não escondem o conflito", () => {
  assert.equal(caminhosSeSobrepoem("src/pedidos", "src/pedidos/x.ts"), true);
  assert.equal(caminhosSeSobrepoem("src/a", "src/a/"), true);
  assert.equal(caminhosSeSobrepoem(" src/a.ts", "src/a.ts"), true);
  assert.equal(caminhosSeSobrepoem("src/./a.ts", "src/a.ts"), true);
});

test("sem sobreposição: irmãos e prefixo que não é pasta", () => {
  assert.equal(caminhosSeSobrepoem("src/a.ts", "src/b.ts"), false);
  assert.equal(caminhosSeSobrepoem("src/pedido/", "src/pedidos/x.ts"), false);
  assert.equal(caminhosSeSobrepoem("src/a", "src/a.ts"), false);
});

test("caminhoCobre: arquivo exato e tudo abaixo de uma pasta, com ou sem / no fim", () => {
  assert.equal(caminhoCobre("src/a.js", "src/a.js"), true);
  assert.equal(caminhoCobre("src/", "src/x/a.js"), true);
  assert.equal(caminhoCobre("src", "src/a.js"), true);
});

test("caminhoCobre: prefixo parcial de nome e o contrário não cobrem", () => {
  assert.equal(caminhoCobre("src/", "src2/a.js"), false);
  assert.equal(caminhoCobre("src/a.js", "src"), false);
});

test("caminhoCobre: ignora caixa e barra invertida, e a raiz não cobre nada", () => {
  assert.equal(caminhoCobre("src\\", "SRC/a.js"), true);
  assert.equal(caminhoCobre(".", "a.txt"), false);
  assert.equal(caminhoCobre("", "a.txt"), false);
});
