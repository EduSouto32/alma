import assert from "node:assert/strict";
import { test } from "node:test";
import { executorsWithoutAdapter } from "./executorsWithoutAdapter.mjs";

const plano = { partes: [{ id: "a", papel: "front" }, { id: "b", papel: "regra" }, { id: "c", papel: "testes-de-dados" }] };

test("aponta cada parte cujo executor não tem adaptador", () => {
  const erros = executorsWithoutAdapter(plano, ["gemini"]);
  assert.equal(erros.length, 2);
  assert.match(erros[0], /"b".*implementer/);
  assert.match(erros[1], /"c".*tester/);
});

test("reserva sem adaptador não é erro: só o executor principal é cobrado", () => {
  const comReserva = { partes: [{ id: "a", papel: "explorar" }, { id: "b", papel: "front" }, { id: "c", papel: "mecanico" }] };
  assert.deepEqual(executorsWithoutAdapter(comReserva, ["gemini"]), []);
});

test("sem erro quando todos os executores têm adaptador", () => {
  assert.deepEqual(executorsWithoutAdapter(plano, ["gemini", "implementer", "tester"]), []);
});
