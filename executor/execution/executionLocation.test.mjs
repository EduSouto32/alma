import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { ExecutionError } from "./executionError.mjs";
import { executionLocation } from "./executionLocation.mjs";

const PASTA = path.join(path.sep, "repo.execucoes");

test("junta a pasta das execuções com o id", () => {
  assert.equal(executionLocation(PASTA, "20260105-030409-a1z0"), path.join(PASTA, "20260105-030409-a1z0"));
});

for (const id of ["", "..", "../fora", "a/b", "a\\b", "A1", "a--b", "-a", "a-", "a b", undefined, null, 5]) {
  test(`recusa o id ${JSON.stringify(id)}`, () => {
    assert.throws(() => executionLocation(PASTA, id), ExecutionError);
  });
}
