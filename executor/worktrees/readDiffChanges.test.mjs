import assert from "node:assert/strict";
import { test } from "node:test";
import { readDiffChanges } from "./readDiffChanges.mjs";

test("empty output has no changes", () => {
  assert.deepEqual(readDiffChanges(""), []);
});

test("reads path and modes for add, modify and remove", () => {
  const output = ":000000 100644 0000 abcd A\0new.txt\0:100644 100755 aaaa bbbb M\0folder with space/ação.sh\0:100644 000000 cccc 0000 D\0old.txt\0";
  assert.deepEqual(readDiffChanges(output), [
    { filePath: "new.txt", oldMode: "000000", newMode: "100644" },
    { filePath: "folder with space/ação.sh", oldMode: "100644", newMode: "100755" },
    { filePath: "old.txt", oldMode: "100644", newMode: "000000" },
  ]);
});
