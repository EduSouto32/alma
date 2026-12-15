import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { AdapterRecordInsideFolderError } from "./adapterErrors.mjs";
import { validateRecordOutsideFolder } from "./validateRecordOutsideFolder.mjs";

const folder = path.resolve("raiz", "parte");

test("accepts a record outside the folder, including in a sibling folder with a similar name", () => {
  validateRecordOutsideFolder(path.resolve("raiz", "registros", "a.log"), folder, "agy");
  validateRecordOutsideFolder(path.resolve("raiz", "parte-outra", "a.log"), folder, "agy");
  validateRecordOutsideFolder(path.resolve("raiz", "a.log"), folder, "agy");
});

test("refuses a record inside the folder, at any depth or with ..", () => {
  for (const record of [path.join(folder, "a.log"), path.join(folder, "x", "y", "a.log"), path.join(folder, "x", "..", "a.log")]) {
    assert.throws(() => validateRecordOutsideFolder(record, folder, "claude"), AdapterRecordInsideFolderError);
  }
});

test("refuses the record that is the folder itself", () => {
  assert.throws(() => validateRecordOutsideFolder(folder, folder, "agy"), AdapterRecordInsideFolderError);
});

test("the error carries the CLI name in the text", () => {
  assert.throws(() => validateRecordOutsideFolder(path.join(folder, "a.log"), folder, "claude"), (e) => e.cli === "claude" && /^the record/.test(e.message));
});
