import assert from "node:assert/strict";
import { test } from "node:test";
import { executorsWithoutAdapter } from "./executorsWithoutAdapter.mjs";

const plano = { partes: [{ id: "a", papel: "front" }, { id: "b", papel: "regra" }, { id: "c", papel: "testes-de-dados" }] };

test("points to each part whose executor has no adapter", () => {
  const erros = executorsWithoutAdapter(plano, ["gemini"]);
  assert.equal(erros.length, 2);
  assert.match(erros[0], /"b".*implementer/);
  assert.match(erros[1], /"c".*tester/);
});

test("a reserve without an adapter is not an error: only the main executor is charged", () => {
  const withReserve = { partes: [{ id: "a", papel: "explorar" }, { id: "b", papel: "front" }, { id: "c", papel: "mecanico" }] };
  assert.deepEqual(executorsWithoutAdapter(withReserve, ["gemini"]), []);
});

test("no error when every executor has an adapter", () => {
  assert.deepEqual(executorsWithoutAdapter(plano, ["gemini", "implementer", "tester"]), []);
});
