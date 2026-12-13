import assert from "node:assert/strict";
import { test } from "node:test";
import { LIMITE_DE_CODIGO, LIMITE_DE_LEITURA, decidirAviso } from "./decidirAviso.mjs";

const leu = (n, ...lidos) => ({ id: `u${n}`, lidos, mudados: [], delegou: false });
const leituras = (quantas, de = 0) => Array.from({ length: quantas }, (_, i) => leu(de + i, `a${de + i}.ts`));
const DELEGOU = { id: "d", lidos: [], mudados: [], delegou: true };
const avisosAoLongoDe = (usos) => usos.map((u, i) => decidirAviso(usos.slice(0, i + 1), u.id)).filter(Boolean);

test("avisa exatamente no limite de leitura, e uma vez só", () => {
  assert.equal(avisosAoLongoDe(leituras(LIMITE_DE_LEITURA - 1)).length, 0);
  const avisos = avisosAoLongoDe(leituras(LIMITE_DE_LEITURA * 3));
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /abriu 8 arquivos/);
});

test("reler o mesmo arquivo não conta de novo", () => {
  assert.deepEqual(avisosAoLongoDe(Array.from({ length: 20 }, (_, i) => leu(i, "a.ts"))), []);
});

test("um comando só que passa do limite avisa com o total", () => {
  assert.match(decidirAviso([leu(1, ..."abcdefghij")], "u1"), /abriu 10 arquivos/);
});

test("delegar zera a contagem, e passar do limite outra vez avisa de novo", () => {
  const antes = leituras(LIMITE_DE_LEITURA - 1);
  assert.deepEqual(avisosAoLongoDe([...antes, DELEGOU, ...leituras(LIMITE_DE_LEITURA - 1, 50)]), []);
  assert.equal(avisosAoLongoDe([...leituras(LIMITE_DE_LEITURA), DELEGOU, ...leituras(LIMITE_DE_LEITURA, 50)]).length, 2);
});

test("ganchos em paralelo que leem o registro já completo não repetem o aviso", () => {
  const usos = leituras(LIMITE_DE_LEITURA + 4);
  assert.equal(usos.map((u) => decidirAviso(usos, u.id)).filter(Boolean).length, 1);
});

test("mudar código tem limite e aviso próprios", () => {
  const usos = Array.from({ length: LIMITE_DE_CODIGO }, (_, i) => ({ id: `m${i}`, lidos: [], mudados: [`a${i}.ts`], delegou: false }));
  const avisos = avisosAoLongoDe(usos);
  assert.equal(avisos.length, 1);
  assert.match(avisos[0], /mudou 5 arquivos de código/);
});

test("uso que não está no registro não avisa", () => {
  assert.equal(decidirAviso([], "x"), null);
});
