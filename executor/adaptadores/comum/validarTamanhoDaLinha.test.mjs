import assert from "node:assert/strict";
import { test } from "node:test";
import { tamanhoDaLinhaDeComando } from "./tamanhoDaLinhaDeComando.mjs";
import { TETO_DA_LINHA_DE_COMANDO, validarTamanhoDaLinha } from "./validarTamanhoDaLinha.mjs";

test("a linha no teto exato passa; um caractere a mais é erro com o CLI, o tamanho e o teto", () => {
  const folga = TETO_DA_LINHA_DE_COMANDO - tamanhoDaLinhaDeComando(["a"]);
  const noTeto = ["a".repeat(1 + folga)];
  assert.equal(tamanhoDaLinhaDeComando(noTeto), TETO_DA_LINHA_DE_COMANDO);
  assert.doesNotThrow(() => validarTamanhoDaLinha("claude", noTeto));
  assert.throws(
    () => validarTamanhoDaLinha("claude", [noTeto[0] + "a"]),
    (e) => e.cli === "claude" && e.tamanho === TETO_DA_LINHA_DE_COMANDO + 1 && e.teto === TETO_DA_LINHA_DE_COMANDO && /claude/.test(e.message),
  );
});

test("aspas dobram o custo: poucas aspas num argumento grande estouram o teto", () => {
  assert.throws(() => validarTamanhoDaLinha("agy", ['"'.repeat(13_000)]), /teto/);
});
