import assert from "node:assert/strict";
import { test } from "node:test";
import { ExecutionError } from "./executionError.mjs";
import { generateExecutionId } from "./generateExecutionId.mjs";

const ID_FORMAT = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function sequencia(valores) {
  let i = 0;
  return () => valores[i++];
}

test("formata data e hora de um dígito com zero à esquerda e sufixo de 4 caracteres em [a-z0-9]", () => {
  const data = new Date(Date.UTC(2026, 0, 5, 3, 4, 9));
  const id = generateExecutionId(data, sequencia([10, 1, 35, 0]));
  assert.equal(id, "20260105-030409-a1z0");
  assert.match(id, ID_FORMAT);
});

test("preenche zeros na virada do ano e aceita os extremos do alfabeto (0 e z)", () => {
  const inicioDoAno = new Date(Date.UTC(2026, 0, 1, 0, 0, 0));
  assert.equal(generateExecutionId(inicioDoAno, () => 0), "20260101-000000-0000");

  const fimDoAno = new Date(Date.UTC(2026, 11, 31, 23, 59, 59));
  assert.equal(generateExecutionId(fimDoAno, () => 35), "20261231-235959-zzzz");
});

test("chama a fonte de aleatório 4 vezes com limite 36", () => {
  const chamadas = [];
  const aleatorio = (limite) => {
    chamadas.push(limite);
    return 0;
  };
  generateExecutionId(new Date(Date.UTC(2026, 5, 10, 12, 30, 45)), aleatorio);
  assert.deepEqual(chamadas, [36, 36, 36, 36]);
});

test("usa a fonte de aleatório padrão quando omitida e casa com a forma do id", () => {
  const id = generateExecutionId(new Date(Date.UTC(2026, 4, 9, 8, 7, 6)));
  assert.match(id, /^20260509-080706-[a-z0-9]{4}$/);
  assert.match(id, ID_FORMAT);
});

test("recusa data ausente, inválida ou fora do intervalo de 4 dígitos", () => {
  const invalidas = [undefined, null, "2026-01-05T03:04:09Z", 0, new Date("invalida"), new Date(Date.UTC(-1, 0, 1))];
  for (const data of invalidas) {
    assert.throws(() => generateExecutionId(data, () => 0), ExecutionError);
  }
});

test("recusa fonte de aleatório que não é função ou devolve índice fora de 0..35", () => {
  const data = new Date(Date.UTC(2026, 0, 5, 3, 4, 9));
  assert.throws(() => generateExecutionId(data, null), ExecutionError);
  assert.throws(() => generateExecutionId(data, 123), ExecutionError);

  for (const valor of [-1, 36, 1.5, Number.NaN, "0", undefined]) {
    assert.throws(() => generateExecutionId(data, () => valor), ExecutionError);
  }
});
