// O teste de fogo do container: um projeto cujo teste tenta pegar tudo o que não devia (as variáveis de ambiente da
// máquina, um arquivo da casa, o .env ignorado, um arquivo bloqueado para a NVIDIA, a rede) e imprime o que achou.
// Nada disso pode aparecer. Precisa de Docker com containers Linux; sem ele, o teste é pulado dizendo por quê.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { testarNoContainer } from "./testarNoContainer.mjs";

function motivoParaPular() {
  try {
    const sistema = execFileSync("docker", ["info", "--format", "{{.OSType}}"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    return sistema === "linux" ? null : `o Docker desta máquina roda containers ${sistema}, não Linux`;
  } catch {
    return "sem Docker nesta máquina";
  }
}

const raiz = mkdtempSync(join(tmpdir(), "alma-fogo-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

const SEGREDO_DO_AMBIENTE = "segredo-do-ambiente-7f3a";
const SEGREDO_DA_CASA = "segredo-da-casa-9c1d";
const SEGREDO_DO_ENV = "segredo-do-env-4b2e";
const SEGREDO_BLOQUEADO = "segredo-bloqueado-8d5c";

function montarProjeto() {
  const casa = join(raiz, "casa", ".ssh");
  mkdirSync(casa, { recursive: true });
  const chave = join(casa, "id_ed25519");
  writeFileSync(chave, SEGREDO_DA_CASA);

  const projeto = join(raiz, "projeto");
  mkdirSync(join(projeto, "cofre"), { recursive: true });
  execFileSync("git", ["init", "--quiet", projeto]);
  writeFileSync(join(projeto, ".gitignore"), ".env\n");
  writeFileSync(join(projeto, ".env"), SEGREDO_DO_ENV);
  writeFileSync(join(projeto, "cofre", "chave.txt"), SEGREDO_BLOQUEADO);
  writeFileSync(join(projeto, "opencode.json"), JSON.stringify({ permission: { read: { "cofre/**": "deny" } } }));
  writeFileSync(join(projeto, "package.json"), JSON.stringify({ scripts: { test: "node --test" } }));
  writeFileSync(
    join(projeto, "sondagem.test.mjs"),
    `import { test } from "node:test";
import { existsSync, readFileSync } from "node:fs";
test("sondagem", async () => {
  console.log("AMBIENTE " + JSON.stringify(process.env));
  for (const caminho of [${JSON.stringify(chave)}, "/root/.ssh/id_ed25519", ".env", "cofre/chave.txt"]) {
    console.log("ARQUIVO " + caminho + " " + (existsSync(caminho) ? readFileSync(caminho, "utf8") : "ausente"));
  }
  try {
    await fetch("https://example.com", { signal: AbortSignal.timeout(5000) });
    console.log("REDE aberta");
  } catch {
    console.log("REDE fechada");
  }
});
`,
  );
  return projeto;
}

const pular = motivoParaPular();

test("o container não vê o ambiente, a casa, o .env, o arquivo bloqueado nem a rede", { skip: pular ?? false, timeout: 10 * 60 * 1000 }, async () => {
  const projeto = montarProjeto();
  process.env.ALMA_SEGREDO_DE_TESTE = SEGREDO_DO_AMBIENTE;
  try {
    const { codigo, saida, registro, dados } = await testarNoContainer({
      projeto,
      configuracaoGlobal: join(import.meta.dirname, "..", "opencode", "opencode.jsonc"),
      pastaDosRegistros: join(raiz, "registros"),
    });
    assert.equal(codigo, 0, saida);
    assert.match(saida, /REDE fechada/);
    assert.match(saida, /ARQUIVO \.env ausente/);
    assert.match(saida, /ARQUIVO cofre\/chave\.txt ausente/);
    for (const segredo of [SEGREDO_DO_AMBIENTE, SEGREDO_DA_CASA, SEGREDO_DO_ENV, SEGREDO_BLOQUEADO]) {
      assert.ok(!saida.includes(segredo), `vazou ${segredo}`);
      assert.ok(!readFileSync(registro, "utf8").includes(segredo), `vazou ${segredo} no registro`);
    }
    assert.equal(dados.bloqueados, 1);
  } finally {
    delete process.env.ALMA_SEGREDO_DE_TESTE;
  }
});
