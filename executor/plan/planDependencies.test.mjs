import assert from "node:assert/strict";
import { test } from "node:test";
import { findCycle, antecessores, planWaves, canRunTogether } from "./planDependencies.mjs";

const parte = (id, ...dependeDe) => ({ id, dependeDe });

test("sem dependência, tudo cai na primeira onda, na ordem escrita", () => {
  assert.deepEqual(planWaves([parte("b"), parte("a")]), [["b", "a"]]);
});

test("cada parte entra na onda seguinte à mais tardia que ela espera", () => {
  const partes = [parte("d", "b", "c"), parte("a"), parte("b", "a"), parte("c")];
  assert.deepEqual(planWaves(partes), [["a", "c"], ["b"], ["d"]]);
});

test("acha ciclo direto e indireto, e devolve o caminho fechado", () => {
  assert.deepEqual(findCycle([parte("a", "b"), parte("b", "a")]), ["a", "b", "a"]);
  assert.deepEqual(findCycle([parte("x"), parte("a", "b"), parte("b", "c"), parte("c", "a")]), ["a", "b", "c", "a"]);
  assert.equal(findCycle([parte("a"), parte("b", "a"), parte("c", "a", "b")]), null);
});

test("antecessores incluem os indiretos", () => {
  const mapa = antecessores([parte("a"), parte("b", "a"), parte("c", "b")]);
  assert.deepEqual([...mapa.get("c")].sort(), ["a", "b"]);
  assert.deepEqual([...mapa.get("a")], []);
});

test("podem rodar juntas só as que não esperam uma pela outra, nem indiretamente", () => {
  const mapa = antecessores([parte("a"), parte("b", "a"), parte("c", "b"), parte("d")]);
  assert.equal(canRunTogether("a", "c", mapa), false);
  assert.equal(canRunTogether("c", "a", mapa), false);
  assert.equal(canRunTogether("c", "d", mapa), true);
  assert.equal(canRunTogether("a", "a", mapa), false);
});
