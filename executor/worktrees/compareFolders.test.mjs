import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { isInside, sameFolder } from "./compareFolders.mjs";

const parent = path.resolve("/projetos/repo");

test("sameFolder: equal, with a trailing slash and ./ and ../ segments", () => {
  assert.equal(sameFolder(parent, parent), true);
  assert.equal(sameFolder(parent + path.sep, parent), true);
  assert.equal(sameFolder(path.join(parent, "x", ".."), parent), true);
});

test("sameFolder: different folders, even with a similar name, are not the same", () => {
  assert.equal(sameFolder(parent, path.join(parent, "x")), false);
  assert.equal(sameFolder(parent, `${parent}2`), false);
});

test("sameFolder: case difference only counts on Windows", () => {
  assert.equal(sameFolder(parent, parent.toUpperCase()), process.platform === "win32");
});

test("isInside: the folder itself and its children are inside", () => {
  assert.equal(isInside(parent, parent), true);
  assert.equal(isInside(parent, path.join(parent, "a", "b")), true);
});

test("isInside: the parent folder, a sibling with a similar name, and elsewhere are not inside", () => {
  assert.equal(isInside(parent, path.dirname(parent)), false);
  assert.equal(isInside(parent, `${parent}-outro`), false);
  assert.equal(isInside(parent, path.join(path.dirname(parent), "outro")), false);
});

test("isInside: a name that starts with .. is not mistaken for leaving the folder", () => {
  assert.equal(isInside(parent, path.join(parent, "..oculta")), true);
});

test("isInside on Windows: another drive is not inside", { skip: process.platform !== "win32" }, () => {
  assert.equal(isInside("C:\\projetos", "D:\\projetos\\x"), false);
});
