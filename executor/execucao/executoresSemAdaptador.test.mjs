import assert from "node:assert/strict";
import { test } from "node:test";
import { executoresSemAdaptador } from "./executoresSemAdaptador.mjs";

const plano = { partes: [{ id: "a", papel: "front" }, { id: "b", papel: "regra" }, { id: "c", papel: "testes-de-dados" }] };

test("aponta cada parte cujo executor não tem adaptador", () => {
  const erros = executoresSemAdaptador(plano, ["gemini"]);
  assert.equal(erros.length, 2);
  assert.match(erros[0], /"b".*implementador/);
  assert.match(erros[1], /"c".*testador/);
});

test("reserva sem adaptador não é erro: só o executor principal é cobrado", () => {
  const comReserva = { partes: [{ id: "a", papel: "explorar" }, { id: "b", papel: "front" }, { id: "c", papel: "mecanico" }] };
  assert.deepEqual(executoresSemAdaptador(comReserva, ["gemini"]), []);
});

test("sem erro quando todos os executores têm adaptador", () => {
  assert.deepEqual(executoresSemAdaptador(plano, ["gemini", "implementador", "testador"]), []);
});
