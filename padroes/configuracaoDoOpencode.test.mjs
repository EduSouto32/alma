import assert from "node:assert/strict";
import { test } from "node:test";
import { ehDaAlma, montarConfiguracaoDoOpencode, montarDoModelo } from "./configuracaoDoOpencode.mjs";

const MODELO = '\uFEFF{\n  "instructions": ["{{ALMA}}/CLAUDE.md", "{{CASA}}/.config/opencode/extra.md"]\n}\n';

test("troca os caminhos pelos da máquina, com barra normal, e marca como da alma", () => {
  const texto = montarConfiguracaoDoOpencode(MODELO, "C:\\Users\\Ana\\alma", "C:\\Users\\Ana");
  assert.ok(texto.includes('"C:/Users/Ana/alma/CLAUDE.md"'));
  assert.ok(texto.includes('"C:/Users/Ana/.config/opencode/extra.md"'));
  assert.ok(!texto.includes("{{"));
  assert.ok(!texto.includes("\uFEFF"));
  assert.equal(ehDaAlma(texto), true);
});

test("uma configuração escrita à mão não é da alma", () => {
  assert.equal(ehDaAlma('{ "model": "outro" }'), false);
});

test("outro modelo da alma leva a origem dele na marca", () => {
  const texto = montarDoModelo('const S = "{{ALMA}}/x"\n', "C:\\alma", "C:\\casa", "opencode/tools/x.ts");
  assert.match(texto.split("\n")[0], /a partir de opencode\/tools\/x\.ts da alma/);
  assert.ok(texto.includes('"C:/alma/x"'));
  assert.equal(ehDaAlma(texto), true);
});
