import assert from "node:assert/strict";
import { test } from "node:test";
import { chaveDoArquivo, contaComoCodigo, contaComoLeitura } from "./arquivoDeCodigo.mjs";

test("o caminho absoluto do Windows e o relativo são o mesmo arquivo", () => {
  assert.equal(chaveDoArquivo("C:\\Projetos\\X\\src\\Nota.cs"), chaveDoArquivo("src/Nota.cs"));
});

test("memória, temporários, configuração do Claude e registros não contam como leitura", () => {
  for (const caminho of ["C:\\Users\\U\\memoria\\x\\MEMORY.md", "/tmp/a.cs", "C:\\Users\\U\\AppData\\Local\\Temp\\claude\\a.mjs", "/casa/.claude/skills/a/SKILL.md", "testes.log"]) {
    assert.equal(contaComoLeitura(caminho), false, caminho);
  }
  assert.equal(contaComoLeitura("src/templates/a.ts"), true);
});

test("documento e configuração contam como leitura, mas não como código", () => {
  assert.equal(contaComoLeitura("docs/adr.md"), true);
  assert.equal(contaComoCodigo("docs/adr.md"), false);
  assert.equal(contaComoCodigo("src/Nota.cs"), true);
});
