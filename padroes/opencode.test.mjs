import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { montarConfiguracaoDoOpencode, montarDoModelo } from "./configuracaoDoOpencode.mjs";
import { sincronizarOpencode } from "./opencode.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-opencode-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

const MODELO = '{ "instructions": ["{{ALMA}}/CLAUDE.md"] }\n';
const FERRAMENTA = 'const SCRIPT = "{{ALMA}}/ferramentas/x.mjs"\n';

function maquina(nome) {
  const base = join(raiz, nome);
  const alma = join(base, "alma");
  const pasta = join(base, "opencode");
  mkdirSync(join(alma, "opencode", "agents"), { recursive: true });
  mkdirSync(join(alma, "opencode", "tools"), { recursive: true });
  writeFileSync(join(alma, "opencode", "tools", "rodar.ts"), FERRAMENTA);
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(alma, "opencode", "opencode.jsonc"), MODELO);
  const opencode = {
    pasta,
    configuracao: join(pasta, "opencode.jsonc"),
    modelo: join(alma, "opencode", "opencode.jsonc"),
    agentes: join(pasta, "agents"),
    agentesDaAlma: join(alma, "opencode", "agents"),
    ferramentas: join(pasta, "tools"),
    ferramentasDaAlma: join(alma, "opencode", "tools"),
  };
  return { alma, casa: base, opencode };
}

test("gera a configuração e as ferramentas e liga os agentes; da segunda vez fica em silêncio", () => {
  const { alma, casa, opencode } = maquina("nova");
  assert.equal(sincronizarOpencode(opencode, alma, casa).length, 3);
  assert.equal(readFileSync(join(opencode.ferramentas, "rodar.ts"), "utf8"), montarDoModelo(FERRAMENTA, alma, casa, "opencode/tools/rodar.ts"));
  assert.ok(!lstatSync(opencode.ferramentas).isSymbolicLink());
  assert.equal(readFileSync(opencode.configuracao, "utf8"), montarConfiguracaoDoOpencode(MODELO, alma, casa));
  assert.ok(lstatSync(opencode.agentes).isSymbolicLink());
  assert.deepEqual(sincronizarOpencode(opencode, alma, casa), []);
});

test("uma configuração escrita à mão fica intacta", () => {
  const { alma, casa, opencode } = maquina("manual");
  writeFileSync(opencode.configuracao, '{ "model": "meu" }\n');
  const [aviso] = sincronizarOpencode(opencode, alma, casa);
  assert.ok(aviso.includes("escrito à mão"));
  assert.equal(readFileSync(opencode.configuracao, "utf8"), '{ "model": "meu" }\n');
});

test("sem o modelo, a configuração falha com aviso e os agentes ainda são ligados", () => {
  const { alma, casa, opencode } = maquina("sem-modelo");
  const [falha, , agentes] = sincronizarOpencode({ ...opencode, modelo: join(alma, "nao-existe.jsonc") }, alma, casa);
  assert.ok(falha.startsWith("OpenCode: falhou"));
  assert.ok(agentes.includes("agentes"));
  assert.ok(lstatSync(opencode.agentes).isSymbolicLink());
});

test("o OpenCode não instalado é ignorado", () => {
  const { alma, casa, opencode } = maquina("sem-opencode");
  assert.deepEqual(sincronizarOpencode({ ...opencode, pasta: join(raiz, "nao-existe") }, alma, casa), []);
});

test("uma configuração gerada que alguém editou depois é atualizada, e a edição vai para um backup", () => {
  const { alma, casa, opencode } = maquina("editada");
  sincronizarOpencode(opencode, alma, casa);
  const editada = readFileSync(opencode.configuracao, "utf8").replace('"instructions"', '"model": "meu", "instructions"');
  writeFileSync(opencode.configuracao, editada);
  const [aviso] = sincronizarOpencode(opencode, alma, casa, new Date("2026-12-09T15:30:12Z"));
  assert.match(aviso, /editado à mão/);
  assert.equal(readFileSync(`${opencode.configuracao}.antes-da-alma-2026-12-09-153012`, "utf8"), editada);
  assert.equal(readFileSync(opencode.configuracao, "utf8"), montarConfiguracaoDoOpencode(MODELO, alma, casa));
});

test("uma ferramenta escrita à mão com o mesmo nome fica intacta", () => {
  const { alma, casa, opencode } = maquina("ferramenta-manual");
  mkdirSync(opencode.ferramentas);
  writeFileSync(join(opencode.ferramentas, "rodar.ts"), "minha\n");
  const avisos = sincronizarOpencode(opencode, alma, casa);
  assert.ok(avisos.some((aviso) => aviso.includes("rodar.ts foi escrito à mão")));
  assert.equal(readFileSync(join(opencode.ferramentas, "rodar.ts"), "utf8"), "minha\n");
});

test("alma sem ferramentas: nada é criado", () => {
  const { alma, casa, opencode } = maquina("sem-ferramentas");
  rmSync(opencode.ferramentasDaAlma, { recursive: true });
  assert.equal(sincronizarOpencode(opencode, alma, casa).length, 2);
  assert.equal(existsSync(opencode.ferramentas), false);
});
