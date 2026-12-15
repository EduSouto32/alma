import assert from "node:assert/strict";
import { test } from "node:test";
import { pathCovers, pathsOverlap, invalidPathReason, normalizePath } from "./partPath.mjs";

test("normalizes backslashes, repeated slashes, spaces and \".\" segments", () => {
  assert.equal(normalizePath(".\\src\\\\a.ts"), "src/a.ts");
  assert.equal(normalizePath("././src//x/"), "src/x");
  assert.equal(normalizePath(" src/./a.ts "), "src/a.ts");
  assert.equal(normalizePath("/etc/x"), "/etc/x");
});

test("accepts a relative path to a file and to a folder", () => {
  assert.equal(invalidPathReason("src/a.ts"), null);
  assert.equal(invalidPathReason("src/requests/"), null);
});

test("refuses empty, root, absolute, home and a path that climbs with ..", () => {
  for (const filePath of ["", "  ", ".", "./", "/", "/etc/x", "C:/x", "c:\\x", "~/x", "../outside", "src/../../x", "./.", 3, null]) {
    assert.notEqual(invalidPathReason(filePath), null, `should refuse ${JSON.stringify(filePath)}`);
  }
});

test("refuses a secret file", () => {
  assert.match(invalidPathReason("api/.env.local"), /secret/);
});

test("overlap: same file, a folder that covers the file, and different case", () => {
  assert.equal(pathsOverlap("src/a.ts", "src/a.ts"), true);
  assert.equal(pathsOverlap("src/", "src/x/a.ts"), true);
  assert.equal(pathsOverlap("src/x/a.ts", "src/"), true);
  assert.equal(pathsOverlap("Src/A.ts", "src\\a.ts"), true);
});

test("overlap: a folder without / at the end, spaces and \".\" segments do not hide the conflict", () => {
  assert.equal(pathsOverlap("src/requests", "src/requests/x.ts"), true);
  assert.equal(pathsOverlap("src/a", "src/a/"), true);
  assert.equal(pathsOverlap(" src/a.ts", "src/a.ts"), true);
  assert.equal(pathsOverlap("src/./a.ts", "src/a.ts"), true);
});

test("no overlap: siblings and a prefix that is not a folder", () => {
  assert.equal(pathsOverlap("src/a.ts", "src/b.ts"), false);
  assert.equal(pathsOverlap("src/request/", "src/requests/x.ts"), false);
  assert.equal(pathsOverlap("src/a", "src/a.ts"), false);
});

test("pathCovers: an exact file and everything below a folder, with or without / at the end", () => {
  assert.equal(pathCovers("src/a.js", "src/a.js"), true);
  assert.equal(pathCovers("src/", "src/x/a.js"), true);
  assert.equal(pathCovers("src", "src/a.js"), true);
});

test("pathCovers: a partial name prefix and the reverse do not cover", () => {
  assert.equal(pathCovers("src/", "src2/a.js"), false);
  assert.equal(pathCovers("src/a.js", "src"), false);
});

test("pathCovers: ignores case and backslashes, and the root covers nothing", () => {
  assert.equal(pathCovers("src\\", "SRC/a.js"), true);
  assert.equal(pathCovers(".", "a.txt"), false);
  assert.equal(pathCovers("", "a.txt"), false);
});
