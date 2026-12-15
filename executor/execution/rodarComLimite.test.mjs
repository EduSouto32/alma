import assert from "node:assert/strict";
import { test } from "node:test";
import { rodarComLimite } from "./rodarComLimite.mjs";

test("nunca passa do limite ao mesmo tempo e devolve os resultados na ordem dos itens", async () => {
  let rodando = 0;
  let maximo = 0;
  const resultados = await rodarComLimite([1, 2, 3, 4, 5], 2, async (item) => {
    maximo = Math.max(maximo, ++rodando);
    await new Promise((resolve) => setTimeout(resolve, 10));
    rodando--;
    return item * 10;
  });
  assert.deepEqual(resultados, [10, 20, 30, 40, 50]);
  assert.equal(maximo, 2);
});

test("lista vazia devolve lista vazia", async () => {
  assert.deepEqual(await rodarComLimite([], 3, async () => 1), []);
});

test("na falha, não começa item novo e relança o primeiro erro", async () => {
  const comecou = [];
  await assert.rejects(
    rodarComLimite([1, 2, 3, 4], 1, async (item) => {
      comecou.push(item);
      if (item === 2) throw new Error("falhou 2");
    }),
    /falhou 2/,
  );
  assert.deepEqual(comecou, [1, 2]);
});

test("recusa limite que não é inteiro positivo", async () => {
  for (const limite of [0, -1, 1.5, Number.NaN]) await assert.rejects(rodarComLimite([1], limite, async () => 1), RangeError);
});
