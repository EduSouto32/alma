import assert from "node:assert/strict";
import { test } from "node:test";
import { acharCiclo, antecessores, ondasDoPlano, podemRodarJuntas } from "./dependenciasDoPlano.mjs";

const parte = (id, ...dependeDe) => ({ id, dependeDe });

test("sem dependência, tudo cai na primeira onda, na ordem escrita", () => {
  assert.deepEqual(ondasDoPlano([parte("b"), parte("a")]), [["b", "a"]]);
});

test("cada parte entra na onda seguinte à mais tardia que ela espera", () => {
  const partes = [parte("d", "b", "c"), parte("a"), parte("b", "a"), parte("c")];
  assert.deepEqual(ondasDoPlano(partes), [["a", "c"], ["b"], ["d"]]);
});

test("acha ciclo direto e indireto, e devolve o caminho fechado", () => {
  assert.deepEqual(acharCiclo([parte("a", "b"), parte("b", "a")]), ["a", "b", "a"]);
  assert.deepEqual(acharCiclo([parte("x"), parte("a", "b"), parte("b", "c"), parte("c", "a")]), ["a", "b", "c", "a"]);
  assert.equal(acharCiclo([parte("a"), parte("b", "a"), parte("c", "a", "b")]), null);
});

test("antecessores incluem os indiretos", () => {
  const mapa = antecessores([parte("a"), parte("b", "a"), parte("c", "b")]);
  assert.deepEqual([...mapa.get("c")].sort(), ["a", "b"]);
  assert.deepEqual([...mapa.get("a")], []);
});

test("podem rodar juntas só as que não esperam uma pela outra, nem indiretamente", () => {
  const mapa = antecessores([parte("a"), parte("b", "a"), parte("c", "b"), parte("d")]);
  assert.equal(podemRodarJuntas("a", "c", mapa), false);
  assert.equal(podemRodarJuntas("c", "a", mapa), false);
  assert.equal(podemRodarJuntas("c", "d", mapa), true);
  assert.equal(podemRodarJuntas("a", "a", mapa), false);
});
