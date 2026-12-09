import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { ligarOrbitEm } from "./ligarOrbit.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-ligar-orbit-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

test("cria o marcador na pasta dos projetos, e da segunda vez não faz nada", () => {
  assert.ok(ligarOrbitEm(raiz));
  assert.match(readFileSync(join(raiz, ".orbit"), "utf8"), /HM Orbit/);
  assert.equal(ligarOrbitEm(raiz), null);
});

test("um marcador que a pessoa já tinha fica como está", () => {
  const pasta = mkdtempSync(join(tmpdir(), "alma-ligar-orbit-meu-"));
  writeFileSync(join(pasta, ".orbit"), "meu\n");
  assert.equal(ligarOrbitEm(pasta), null);
  assert.equal(readFileSync(join(pasta, ".orbit"), "utf8"), "meu\n");
  rmSync(pasta, { recursive: true, force: true });
});
