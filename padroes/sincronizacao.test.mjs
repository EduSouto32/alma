import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { MODELO_DO_EU, maquinaParaTeste } from "./maquinaParaTeste.mjs";
import { sincronizar } from "./sincronizacao.mjs";

const criadas = [];
after(() => criadas.forEach(({ raiz }) => rmSync(raiz, { recursive: true, force: true })));
function maquina(nome) {
  const locais = maquinaParaTeste(nome);
  criadas.push(locais);
  return locais;
}

test("primeira execução num clone novo: cria o EU.md do modelo e liga o Claude; da segunda vez, silêncio", () => {
  const locais = maquina("primeira");
  mkdirSync(locais.claudeForaDoOrca);
  const { recusa, avisos } = sincronizar(locais);
  assert.equal(recusa, null);
  assert.equal(readFileSync(locais.eu, "utf8"), MODELO_DO_EU);
  assert.ok(avisos.some((a) => a.includes("EU.md")));
  assert.match(readFileSync(join(locais.claudeForaDoOrca, "CLAUDE.md"), "utf8"), /^@~\/.+\/CLAUDE\.md\n$|^@.+alma\/CLAUDE\.md\n$/);
  assert.deepEqual(sincronizar(locais), { recusa: null, avisos: [] });
});

test("o EU.md que a pessoa escreveu nunca é tocado", () => {
  const locais = maquina("eu-escrito");
  writeFileSync(locais.eu, "# Quem eu sou\n\nSou dev backend.\n");
  sincronizar(locais);
  assert.equal(readFileSync(locais.eu, "utf8"), "# Quem eu sou\n\nSou dev backend.\n");
});

test("a cópia de um agente leva o EU.md no lugar da linha que o importa", () => {
  const locais = maquina("copia-com-eu");
  writeFileSync(locais.eu, "# Quem eu sou\n\nSou dev backend.\n");
  mkdirSync(join(locais.casa, ".codex"));
  sincronizar(locais);
  const copia = readFileSync(join(locais.casa, ".codex", "AGENTS.md"), "utf8");
  assert.ok(copia.includes("Sou dev backend."));
  assert.ok(!copia.includes("@EU.md"));
});

test("sem o Claude instalado, não cria a pasta dele", () => {
  const locais = maquina("sem-claude");
  assert.equal(sincronizar(locais).recusa, null);
  assert.throws(() => readFileSync(join(locais.claudeForaDoOrca, "CLAUDE.md")), /ENOENT/);
});

test("num worktree, recusa sem tocar em nada", () => {
  const locais = maquina("worktree");
  rmSync(join(locais.alma, ".git"), { recursive: true });
  writeFileSync(join(locais.alma, ".git"), "gitdir: /outro/.git/worktrees/x\n");
  const { recusa, avisos } = sincronizar(locais);
  assert.match(recusa, /worktree/);
  assert.deepEqual(avisos, []);
  assert.throws(() => readFileSync(join(locais.claudeForaDoOrca, "CLAUDE.md")), /ENOENT/);
});

test("com o CLAUDE.md vazio, recusa sem tocar em nada", () => {
  const locais = maquina("fonte-vazia");
  writeFileSync(locais.fonte, "");
  mkdirSync(join(locais.casa, ".codex"));
  writeFileSync(join(locais.casa, ".codex", "AGENTS.md"), "# Minhas regras\n");
  assert.match(sincronizar(locais).recusa, /vazio ou curto/);
  assert.equal(readFileSync(join(locais.casa, ".codex", "AGENTS.md"), "utf8"), "# Minhas regras\n");
});

test("o Orbit instalado fora da versão fixada vira aviso; na versão certa, silêncio", () => {
  const locais = maquina("orbit-versao");
  mkdirSync(join(locais.alma, "orbit"), { recursive: true });
  writeFileSync(locais.orbit.versao, "65d72b8c65dffee861b2cc0c094bda291bb37877\n");
  mkdirSync(join(locais.orbit.pasta, ".git"), { recursive: true });
  writeFileSync(join(locais.orbit.pasta, ".git", "HEAD"), "ref: refs/heads/main\n");
  assert.ok(sincronizar(locais).avisos.some((a) => a.includes("HM Orbit instalado no branch main")));
  writeFileSync(join(locais.orbit.pasta, ".git", "HEAD"), "65d72b8c65dffee861b2cc0c094bda291bb37877\n");
  assert.ok(!sincronizar(locais).avisos.some((a) => a.includes("HM Orbit")));
});
