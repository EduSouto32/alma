import assert from "node:assert/strict";
import { test } from "node:test";
import { logPaths } from "./logPaths.mjs";

test("each step of the part has its own file, all distinct", () => {
  const paths = Object.values(logPaths("exec", "a", 2));
  assert.equal(new Set(paths).size, paths.length);
  assert.ok(paths.every((filePath) => filePath.includes("a-t2")));
});
