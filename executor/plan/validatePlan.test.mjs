import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { partForTest as part, planForTest as plan } from "./planForTest.mjs";
import { validatePlan } from "./validatePlan.mjs";

/** Validates and checks that some error matches the pattern. */
function refuse(input, pattern) {
  const result = validatePlan(input);
  assert.equal(result.valido, false, "should be invalid");
  assert.equal(result.ondas, null);
  assert.ok(result.erros.some((error) => pattern.test(error)), `no error matches ${pattern}: ${JSON.stringify(result.erros)}`);
  return result;
}

test("the example plan is valid and has two waves", async () => {
  const example = JSON.parse(await readFile(new URL("./example.json", import.meta.url), "utf8"));
  assert.deepEqual(validatePlan(example), {
    valido: true,
    erros: [],
    ondas: [["onde-fica-o-pedido"], ["cancelar-pedido", "botao-cancelar"]],
  });
});

test("a minimal plan with one part is valid", () => {
  assert.deepEqual(validatePlan(plan()), { valido: true, erros: [], ondas: [["a"]] });
});

test("refuses what is not an object", () => {
  for (const input of [null, [], "x", 1]) refuse(input, /JSON object/);
});

test("refuses a format other than the current one, and a missing goal and check", () => {
  refuse(plan(undefined, { formato: 2 }), /plan\.formato/);
  refuse(plan(undefined, { objetivo: " " }), /plan\.objetivo/);
  refuse(plan(undefined, { check: undefined }), /plan\.check/);
});

test("refuses a plan without parts", () => {
  refuse(plan([]), /at least one part/);
  refuse(plan(undefined, { partes: undefined }), /at least one part/);
});

test("refuses an unknown field in the plan and in a part (a typo does not pass silently)", () => {
  refuse(plan(undefined, { obejtivo: "x" }), /plan\.obejtivo: unknown field/);
  refuse(plan([part("a", { dependeu: [] })]), /part "a"\.dependeu: unknown field/);
});

test("returns all the errors at once, not only the first", () => {
  const { erros } = validatePlan(plan([part("a", { papel: "x", pronto: "" }), part("B")], { check: "" }));
  assert.ok(erros.length >= 4, JSON.stringify(erros));
});

test("refuses an id outside the shape and a repeated id", () => {
  refuse(plan([part("Dominio")]), /partes\[0\]\.id/);
  refuse(plan([part("a b")]), /partes\[0\]\.id/);
  refuse(plan([part("a"), part("a", { arquivos: ["outro/"] })]), /part "a": repeated id/);
});

test("refuses a role that is not in the table", () => {
  refuse(plan([part("a", { papel: "revisao" })]), /papel: "revisao" does not exist/);
});

test("task: requires text and accepts up to 15 lines, not 16", () => {
  refuse(plan([part("a", { tarefa: "" })]), /tarefa: write the task/);
  assert.equal(validatePlan(plan([part("a", { tarefa: Array(15).fill("linha").join("\n") })])).valido, true);
  refuse(plan([part("a", { tarefa: Array(16).fill("linha").join("\r\n") })]), /16 lines/);
});

test("requires a done criterion", () => {
  refuse(plan([part("a", { pronto: undefined })]), /pronto: state the done criterion/);
});

test("partida: accepts up to 3 paths, not 4", () => {
  assert.equal(validatePlan(plan([part("a", { partida: ["x", "y", "z"] })])).valido, true);
  refuse(plan([part("a", { partida: ["w", "x", "y", "z"] })]), /partida: 4 paths/);
});

test("refuses an invalid or secret path in arquivos and in partida", () => {
  refuse(plan([part("a", { arquivos: ["../fora/"] })]), /arquivos\[0\].*leaves the repository/);
  refuse(plan([part("a", { partida: [".env"] })]), /partida\[0\].*secret/);
});

test("a role that writes must declare its files", () => {
  refuse(plan([part("a", { arquivos: [] })]), /the role "regra" writes/);
  refuse(plan([part("a", { papel: "front", arquivos: undefined })]), /the role "front" writes/);
});

test("regra and testes-de-dados require revisar: true; front and mecanico do not", () => {
  refuse(plan([part("a", { revisar: undefined })]), /"regra" an error loses data/);
  refuse(plan([part("a", { papel: "testes-de-dados", revisar: false })]), /"testes-de-dados" an error loses data/);
  assert.equal(validatePlan(plan([part("a", { papel: "front", revisar: undefined })])).valido, true);
  assert.equal(validatePlan(plan([part("a", { papel: "mecanico", revisar: false })])).valido, true);
});

test("arquivos that is not a list gives a single error", () => {
  const { erros } = validatePlan(plan([part("a", { arquivos: "src/" })]));
  assert.deepEqual(erros, ['part "a".arquivos: a list of paths']);
});

test("a role that only reads declares no files and asks for no review", () => {
  assert.equal(validatePlan(plan([part("a", { papel: "explorar", arquivos: undefined, revisar: undefined })])).valido, true);
  refuse(plan([part("a", { papel: "explorar", revisar: undefined })]), /only reads; remove the files/);
  refuse(plan([part("a", { papel: "explorar", arquivos: undefined, revisar: true })]), /there is no diff to review/);
});

test("revisar only accepts a boolean", () => {
  refuse(plan([part("a", { revisar: "sim" })]), /revisar: true or false/);
});

test("dependeDe: a list of ids, without the part itself and without an id that does not exist", () => {
  refuse(plan([part("a", { dependeDe: "b" })]), /dependeDe: a list/);
  refuse(plan([part("a", { dependeDe: ["a"] })]), /cannot depend on itself/);
  refuse(plan([part("a", { dependeDe: ["fantasma"] })]), /part "fantasma" does not exist/);
});

test("refuses a cycle and shows the path", () => {
  const cycle = [part("a", { dependeDe: ["b"] }), part("b", { dependeDe: ["a"] })];
  refuse(plan(cycle), /cycle: a → b → a/);
});

test("refuses two parts that can run together touching the same file", () => {
  const parts = [part("a", { arquivos: ["src/registro.ts"] }), part("b", { arquivos: ["src/"] })];
  refuse(plan(parts), /"a" and "b" can run together.*src\/registro\.ts/);
});

test("refuses a conflict between parallel parts even in different waves", () => {
  // c is in wave 2, d in wave 1, but d does not wait for c nor c for d.
  const parts = [
    part("a", { arquivos: ["src/a/"] }),
    part("c", { arquivos: ["src/comum.ts"], dependeDe: ["a"] }),
    part("d", { arquivos: ["src/comum.ts"] }),
  ];
  refuse(plan(parts), /"c" and "d" can run together/);
});

test("accepts the same file in parts in sequence, even indirectly", () => {
  const parts = [
    part("a", { arquivos: ["src/comum.ts"] }),
    part("b", { arquivos: ["src/b/"], dependeDe: ["a"] }),
    part("c", { arquivos: ["src/comum.ts"], dependeDe: ["b"] }),
  ];
  assert.deepEqual(validatePlan(plan(parts)).ondas, [["a"], ["b"], ["c"]]);
});
