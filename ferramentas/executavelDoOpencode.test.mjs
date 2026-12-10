import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { executavelDoOpencode } from "./executavelDoOpencode.mjs";

test("fora do Windows, o nome basta", () => {
  assert.equal(executavelDoOpencode("linux", "/usr/bin", () => false), "opencode");
});

test("no Windows, o .exe do pacote do npm, na primeira pasta do PATH que tiver", () => {
  const exe = join("C:\\npm", "node_modules", "opencode-ai", "bin", "opencode.exe");
  assert.equal(executavelDoOpencode("win32", "C:\\outra;C:\\npm", (c) => c === exe), exe);
});

test("no Windows, um opencode.exe solto no PATH também serve", () => {
  const exe = join("C:\\bin", "opencode.exe");
  assert.equal(executavelDoOpencode("win32", "C:\\bin", (c) => c === exe), exe);
});

test("no Windows sem o executável, erro dizendo como instalar", () => {
  assert.throws(() => executavelDoOpencode("win32", "C:\\nada", () => false), /npm install -g opencode-ai/);
  assert.throws(() => executavelDoOpencode("win32", undefined, () => false), /opencode\.exe/);
});
