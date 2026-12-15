import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { ligarPasta } from "./ligarPasta.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-ligar-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

function pastaCom(nome, arquivo) {
  const pasta = join(raiz, nome);
  mkdirSync(pasta);
  writeFileSync(join(pasta, arquivo), nome);
  return pasta;
}

test("liga quando não há nada no caminho, e da segunda vez não faz nada", () => {
  const alvo = pastaCom("alvo1", "a.md");
  const link = join(raiz, "link1");
  assert.ok(ligarPasta(link, alvo));
  assert.equal(readFileSync(join(link, "a.md"), "utf8"), "alvo1");
  assert.equal(ligarPasta(link, alvo), null);
});

test("refaz o link que aponta para outra pasta", () => {
  const velho = pastaCom("velho", "v.md");
  const novo = pastaCom("novo", "n.md");
  const link = join(raiz, "link2");
  ligarPasta(link, velho);
  assert.ok(ligarPasta(link, novo));
  assert.ok(existsSync(join(link, "n.md")));
  assert.ok(existsSync(join(velho, "v.md")), "a pasta para onde o link velho apontava continua inteira");
});

test("uma pasta de verdade no caminho fica, se não disserem onde guardar", () => {
  const alvo = pastaCom("alvo3", "a.md");
  const pessoal = pastaCom("pessoal3", "meu.md");
  assert.equal(ligarPasta(pessoal, alvo), null);
  assert.equal(lstatSync(pessoal).isSymbolicLink(), false);
});

test("uma pasta de verdade é guardada, nunca apagada, antes de ligar", () => {
  const alvo = pastaCom("alvo4", "a.md");
  const pessoal = pastaCom("pessoal4", "meu.md");
  const guarda = join(raiz, "pessoal4.guardada");
  assert.ok(ligarPasta(pessoal, alvo, guarda));
  assert.equal(readFileSync(join(guarda, "meu.md"), "utf8"), "pessoal4");
  assert.ok(existsSync(join(pessoal, "a.md")));
});
