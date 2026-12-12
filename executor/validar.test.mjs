import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const cli = fileURLToPath(new URL("./validar.mjs", import.meta.url));
const exemplo = fileURLToPath(new URL("./plano/exemplo.json", import.meta.url));
const rodar = (...args) => spawnSync(process.execPath, [cli, ...args], { encoding: "utf8" });

test("plano válido sai com 0 e mostra as ondas com quem executa", () => {
  const { status, stdout } = rodar(exemplo);
  assert.equal(status, 0);
  assert.match(stdout, /Plano válido: 3 partes em 2 ondas\. Check: npm test/);
  assert.match(stdout, /Onda 2: cancelar-pedido \(implementador\), botao-cancelar \(gemini\)/);
});

test("plano inválido sai com 1 e lista os erros", () => {
  const pasta = mkdtempSync(join(tmpdir(), "alma-plano-"));
  try {
    const caminho = join(pasta, "plano.json");
    writeFileSync(caminho, JSON.stringify({ formato: 1, objetivo: "x", check: "y", partes: [] }));
    const { status, stderr } = rodar(caminho);
    assert.equal(status, 1);
    assert.match(stderr, /Plano inválido \(1 erro\):\n- plano\.partes/);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test("sem argumento sai com 2 e mostra o uso", () => {
  const { status, stderr } = rodar();
  assert.equal(status, 2);
  assert.match(stderr, /Uso: node executor\/validar\.mjs <plano\.json>/);
});
