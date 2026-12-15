import assert from "node:assert/strict";
import { test } from "node:test";
import { readStatus } from "./readStatus.mjs";

test("separates modified, untracked and ignored", () => {
  const text = " M a.txt\n?? new.txt\n!! node_modules/\n!! dist/x.js\n";
  assert.deepEqual(readStatus(text), {
    changes: [" M a.txt", "?? new.txt"],
    ignored: ["node_modules/", "dist/x.js"],
  });
});

test("empty output or only blank lines has nothing", () => {
  assert.deepEqual(readStatus(""), { changes: [], ignored: [] });
  assert.deepEqual(readStatus("\n \r\n"), { changes: [], ignored: [] });
});

test("only ignored files: no changes", () => {
  assert.deepEqual(readStatus("!! a.log\r\n"), { changes: [], ignored: ["a.log"] });
});
