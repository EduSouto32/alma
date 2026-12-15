import assert from "node:assert/strict";
import { test } from "node:test";
import { readStatus } from "./readStatus.mjs";

test("separates modified, untracked and ignored", () => {
  const text = " M a.txt\n?? novo.txt\n!! node_modules/\n!! dist/x.js\n";
  assert.deepEqual(readStatus(text), {
    mudancas: [" M a.txt", "?? novo.txt"],
    ignorados: ["node_modules/", "dist/x.js"],
  });
});

test("empty output or only blank lines has nothing", () => {
  assert.deepEqual(readStatus(""), { mudancas: [], ignorados: [] });
  assert.deepEqual(readStatus("\n \r\n"), { mudancas: [], ignorados: [] });
});

test("only ignored files: no changes", () => {
  assert.deepEqual(readStatus("!! a.log\r\n"), { mudancas: [], ignorados: ["a.log"] });
});
