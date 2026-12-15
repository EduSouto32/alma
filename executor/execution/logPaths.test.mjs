import assert from "node:assert/strict";
import { test } from "node:test";
import { logPaths } from "./logPaths.mjs";

test("cada passo da parte tem um arquivo próprio, todos distintos", () => {
  const caminhos = Object.values(logPaths("exec", "a", 2));
  assert.equal(new Set(caminhos).size, caminhos.length);
  assert.ok(caminhos.every((caminho) => caminho.includes("a-t2")));
});
