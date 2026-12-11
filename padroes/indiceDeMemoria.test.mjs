import assert from "node:assert/strict";
import { test } from "node:test";
import { comLinhaDeConflito, mesclarIndice } from "./indiceDeMemoria.mjs";

test("acrescenta no fim as linhas que faltam, na ordem, sem duplicar", () => {
  const atual = "# Memória\n- [A](a.md) — um\n";
  const chegou = "# Memória\n- [B](b.md) — dois\n- [A](a.md) — um\n- [C](c.md) — três\n";
  assert.equal(mesclarIndice(atual, chegou), "# Memória\n- [A](a.md) — um\n- [B](b.md) — dois\n- [C](c.md) — três\n");
});

test("índices iguais não mudam nada", () => {
  const texto = "- [A](a.md)\n";
  assert.equal(mesclarIndice(texto, texto), texto);
});

test("o que chegou numa pasta vazia vira o índice", () => {
  assert.equal(mesclarIndice("", "- [A](a.md)\n"), "- [A](a.md)\n");
});

test("ignora linhas em branco e diferenças de fim de linha ou espaço", () => {
  assert.equal(mesclarIndice("- [A](a.md)\n", "\n  - [A](a.md)  \r\n\n"), "- [A](a.md)\n");
});

test("acrescenta a quebra de linha quando o índice atual termina sem ela", () => {
  assert.equal(mesclarIndice("- [A](a.md)", "- [B](b.md)"), "- [A](a.md)\n- [B](b.md)\n");
});

test("conflito: reaproveita a descrição da linha do original, com o link trocado e (conflito) no fim", () => {
  const indice = "- [Fato](fato.md) — o que ele diz\n";
  assert.equal(
    comLinhaDeConflito(indice, "fato.md", "fato.conflito-1.md"),
    "- [Fato](fato.md) — o que ele diz\n- [Fato](fato.conflito-1.md) — o que ele diz (conflito)\n",
  );
});

test("conflito sem linha do original no índice: linha simples; repetir não duplica", () => {
  const uma = comLinhaDeConflito("", "fato.md", "fato.conflito-1.md");
  assert.equal(uma, "- [fato.conflito-1.md](fato.conflito-1.md) (conflito)\n");
  assert.equal(comLinhaDeConflito(uma, "fato.md", "fato.conflito-1.md"), uma);
});
