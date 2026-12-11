import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { mesclarPastaDeMemoria } from "./mesclarPastaDeMemoria.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-mesclar-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

function pastaCom(nome, arquivos) {
  const pasta = join(raiz, nome);
  mkdirSync(pasta, { recursive: true });
  for (const [arquivo, texto] of Object.entries(arquivos)) {
    mkdirSync(join(pasta, arquivo, ".."), { recursive: true });
    writeFileSync(join(pasta, arquivo), texto);
  }
  return pasta;
}

test("copia o que o destino não tem, inclusive em subpastas, e deixa a origem intacta", () => {
  const origem = pastaCom("o1", { "a.md": "A", "sub/b.md": "B" });
  const destino = join(raiz, "d1");
  const r = mesclarPastaDeMemoria(origem, destino);
  assert.equal(r.mudou, true);
  assert.equal(readFileSync(join(destino, "sub", "b.md"), "utf8"), "B");
  assert.ok(existsSync(join(origem, "a.md")));
});

test("mesmo nome e mesmo conteúdo: um só, sem mudança", () => {
  const origem = pastaCom("o2", { "a.md": "A" });
  const destino = pastaCom("d2", { "a.md": "A" });
  assert.deepEqual(mesclarPastaDeMemoria(origem, destino), { mudou: false, conflitos: [], ignorados: [] });
});

test("mesmo nome e conteúdo diferente: mantém os dois, com sufixo no que chegou, e repetir não duplica", () => {
  const origem = pastaCom("o3", { "a.md": "do perfil 2" });
  const destino = pastaCom("d3", { "a.md": "do perfil 1" });
  const r = mesclarPastaDeMemoria(origem, destino);
  assert.deepEqual(r.conflitos, [join(destino, "a.conflito-1.md")]);
  assert.equal(readFileSync(join(destino, "a.md"), "utf8"), "do perfil 1");
  assert.equal(readFileSync(join(destino, "a.conflito-1.md"), "utf8"), "do perfil 2");
  assert.deepEqual(mesclarPastaDeMemoria(origem, destino), { mudou: false, conflitos: [], ignorados: [] });
});

test("um terceiro conteúdo diferente ganha o próximo sufixo", () => {
  const destino = pastaCom("d4", { "a.md": "1", "a.conflito-1.md": "2" });
  const r = mesclarPastaDeMemoria(pastaCom("o4", { "a.md": "3" }), destino);
  assert.deepEqual(r.conflitos, [join(destino, "a.conflito-2.md")]);
});

test("MEMORY.md dos dois lados: une as linhas sem duplicar e não vira conflito", () => {
  const origem = pastaCom("o5", { "MEMORY.md": "- [A](a.md)\n- [B](b.md)\n" });
  const destino = pastaCom("d5", { "MEMORY.md": "- [A](a.md)\n- [C](c.md)\n" });
  const r = mesclarPastaDeMemoria(origem, destino);
  assert.deepEqual(r.conflitos, []);
  assert.equal(readFileSync(join(destino, "MEMORY.md"), "utf8"), "- [A](a.md)\n- [C](c.md)\n- [B](b.md)\n");
  assert.equal(existsSync(join(destino, "MEMORY.conflito-1.md")), false);
});

test("o conflito ganha uma linha no MEMORY.md do destino, com a descrição do original", () => {
  const origem = pastaCom("o6", { "fato.md": "novo" });
  const destino = pastaCom("d6", { "fato.md": "velho", "MEMORY.md": "- [Fato](fato.md) — descrição\n" });
  mesclarPastaDeMemoria(origem, destino);
  assert.equal(
    readFileSync(join(destino, "MEMORY.md"), "utf8"),
    "- [Fato](fato.md) — descrição\n- [Fato](fato.conflito-1.md) — descrição (conflito)\n",
  );
  mesclarPastaDeMemoria(origem, destino);
  assert.equal(readFileSync(join(destino, "MEMORY.md"), "utf8").split("\n").length, 3);
});

test("conflito num destino sem MEMORY.md cria o índice com a linha dele", () => {
  const destino = pastaCom("d7", { "fato.md": "velho" });
  mesclarPastaDeMemoria(pastaCom("o7", { "fato.md": "novo" }), destino);
  assert.equal(readFileSync(join(destino, "MEMORY.md"), "utf8"), "- [fato.conflito-1.md](fato.conflito-1.md) (conflito)\n");
});

test("um link dentro da origem não é seguido: vai para os ignorados e o resto é mesclado", () => {
  const origem = pastaCom("o8", { "a.md": "A" });
  const fora = pastaCom("fora8", { "segredo.md": "S" });
  symlinkSync(fora, join(origem, "atalho"), "junction");
  const destino = join(raiz, "d8");
  const r = mesclarPastaDeMemoria(origem, destino);
  assert.deepEqual(r.ignorados, [join(origem, "atalho")]);
  assert.equal(existsSync(join(destino, "atalho")), false);
  assert.equal(readFileSync(join(destino, "a.md"), "utf8"), "A");
});

test("não deixa temporário para trás", () => {
  const destino = join(raiz, "d9");
  mesclarPastaDeMemoria(pastaCom("o9", { "a.md": "A", "MEMORY.md": "- x\n" }), destino);
  assert.deepEqual(readdirSync(destino).sort(), ["MEMORY.md", "a.md"]);
});
