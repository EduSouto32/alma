import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { OWNER_MODEL, machineForTest } from "./machineForTest.mjs";
import { sincronizar } from "./synchronization.mjs";

const criadas = [];
after(() => criadas.forEach(({ raiz }) => rmSync(raiz, { recursive: true, force: true })));
function maquina(nome) {
  const locais = machineForTest(nome);
  criadas.push(locais);
  return locais;
}

test("primeira execução num clone novo: cria o EU.md do modelo e liga o Claude; da segunda vez, silêncio", () => {
  const locais = maquina("primeira");
  mkdirSync(locais.claudeForaDoOrca);
  const { recusa, avisos } = sincronizar(locais);
  assert.equal(recusa, null);
  assert.equal(readFileSync(locais.eu, "utf8"), OWNER_MODEL);
  assert.ok(avisos.some((a) => a.includes("EU.md")));
  assert.match(readFileSync(join(locais.claudeForaDoOrca, "CLAUDE.md"), "utf8"), /^@~\/.+\/CLAUDE\.md\n$|^@.+soul-agents\/CLAUDE\.md\n$/);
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
  rmSync(join(locais.soulAgents, ".git"), { recursive: true });
  writeFileSync(join(locais.soulAgents, ".git"), "gitdir: /outro/.git/worktrees/x\n");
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
