import assert from "node:assert/strict";
import { test } from "node:test";
import { ehDaAlma, montarConfiguracaoDoOpencode } from "./configuracaoDoOpencode.mjs";

const MODELO = '\uFEFF{\n  "instructions": ["{{ALMA}}/CLAUDE.md", "{{CASA}}/.claude/hooks/hm-orbit/ORBIT.md"]\n}\n';

test("troca os caminhos pelos da máquina, com barra normal, e marca como da alma", () => {
  const texto = montarConfiguracaoDoOpencode(MODELO, "C:\\Users\\Ana\\alma", "C:\\Users\\Ana");
  assert.ok(texto.includes('"C:/Users/Ana/alma/CLAUDE.md"'));
  assert.ok(texto.includes('"C:/Users/Ana/.claude/hooks/hm-orbit/ORBIT.md"'));
  assert.ok(!texto.includes("{{"));
  assert.ok(!texto.includes("\uFEFF"));
  assert.equal(ehDaAlma(texto), true);
});

test("uma configuração escrita à mão não é da alma", () => {
  assert.equal(ehDaAlma('{ "model": "outro" }'), false);
});
