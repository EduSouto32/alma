import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { ExecutionError } from "./executionError.mjs";
import { executionLocation } from "./executionLocation.mjs";

const FOLDER = path.join(path.sep, "repo.executions");

test("joins the executions folder with the id", () => {
  assert.equal(executionLocation(FOLDER, "20260105-030409-a1z0"), path.join(FOLDER, "20260105-030409-a1z0"));
});

for (const id of ["", "..", "../outside", "a/b", "a\\b", "A1", "a--b", "-a", "a-", "a b", undefined, null, 5]) {
  test(`refuses the id ${JSON.stringify(id)}`, () => {
    assert.throws(() => executionLocation(FOLDER, id), ExecutionError);
  });
}
