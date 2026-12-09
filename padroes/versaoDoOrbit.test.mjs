import assert from "node:assert/strict";
import { test } from "node:test";
import { avisoDaVersaoDoOrbit } from "./versaoDoOrbit.mjs";

const FIXADA = "65d72b8c65dffee861b2cc0c094bda291bb37877\n";

test("na versão fixada, sem aviso", () => {
  assert.equal(avisoDaVersaoDoOrbit(FIXADA, "65d72b8c65dffee861b2cc0c094bda291bb37877\n"), null);
});

test("em outro commit, avisa as duas versões e o que rodar", () => {
  assert.equal(
    avisoDaVersaoDoOrbit(FIXADA, "1234567aaaabbbbccccddddeeeeffff0000111122\n"),
    "HM Orbit instalado em 1234567, mas a alma fixa 65d72b8. Rode node instalar.mjs na alma.",
  );
});

test("num branch (alguém deu git pull no Orbit), avisa o branch", () => {
  assert.match(avisoDaVersaoDoOrbit(FIXADA, "ref: refs/heads/main\n"), /no branch main/);
});

test("sem o Orbit instalado, ou sem versão fixada, não há o que comparar", () => {
  assert.equal(avisoDaVersaoDoOrbit(FIXADA, null), null);
  assert.equal(avisoDaVersaoDoOrbit(null, "ref: refs/heads/main\n"), null);
});
