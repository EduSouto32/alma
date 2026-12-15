import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { instalar } from "./installation.mjs";
import { machineForTest } from "./machineForTest.mjs";

const criadas = [];
after(() => criadas.forEach(({ raiz }) => rmSync(raiz, { recursive: true, force: true })));
function maquina(nome) {
  const locais = machineForTest(nome);
  criadas.push(locais);
  return locais;
}

const MESMO_SEGUNDO = () => new Date("2026-12-09T15:30:12Z");
const opcoes = { agora: MESMO_SEGUNDO };
const backups = (pasta) => readdirSync(pasta).filter((nome) => nome.includes(".antes-da-alma-")).sort();

/** Uma casa de antes da soulAgents: o padrão antigo no CLAUDE.md e uma pasta de agentes de verdade. */
function casaAntiga(locais) {
  mkdirSync(join(locais.claudeForaDoOrca, "agents"), { recursive: true });
  writeFileSync(join(locais.claudeForaDoOrca, "CLAUDE.md"), "# CLAUDE.md antigo\n\nPadrão de antes da soulAgents.\n");
  writeFileSync(join(locais.claudeForaDoOrca, "agents", "meu.md"), "meu agente\n");
}

test("primeira instalação: guarda o CLAUDE.md e os agentes de antes, importa a soulAgents e sincroniza", () => {
  const locais = maquina("primeira");
  casaAntiga(locais);
  const { feito, sincronizacao } = instalar(locais, opcoes);
  const claude = locais.claudeForaDoOrca;
  assert.deepEqual(backups(claude), ["CLAUDE.md.antes-da-alma-2026-12-09-153012", "agents.antes-da-alma-2026-12-09-153012"]);
  assert.equal(readFileSync(join(claude, "agents.antes-da-alma-2026-12-09-153012", "meu.md"), "utf8"), "meu agente\n");
  assert.ok(lstatSync(join(claude, "agents")).isSymbolicLink());
  assert.ok(feito.length >= 3);
  assert.equal(sincronizacao.recusa, null);
  assert.ok(existsSync(locais.eu), "a sincronização criou o EU.md");
});

test("de novo, no mesmo segundo: não refaz backup e preserva o que a pessoa escreveu na conta", () => {
  const locais = maquina("de-novo");
  casaAntiga(locais);
  instalar(locais, opcoes);
  const caminho = join(locais.claudeForaDoOrca, "CLAUDE.md");
  writeFileSync(caminho, `${readFileSync(caminho, "utf8")}\nSó desta conta.\n`);
  const { feito } = instalar(locais, opcoes);
  assert.deepEqual(feito, []);
  assert.match(readFileSync(caminho, "utf8"), /Só desta conta\./);
  assert.equal(backups(locais.claudeForaDoOrca).length, 2);
});

test("uma pasta de agentes de verdade de novo no caminho, no mesmo segundo, ganha outro backup em vez de falhar", () => {
  const locais = maquina("colisao");
  casaAntiga(locais);
  instalar(locais, opcoes);
  const link = join(locais.claudeForaDoOrca, "agents");
  rmSync(link, { recursive: true });
  mkdirSync(link);
  instalar(locais, opcoes);
  assert.ok(backups(locais.claudeForaDoOrca).includes("agents.antes-da-alma-2026-12-09-153012-2"));
});

test("num worktree, para antes de mexer em qualquer coisa", () => {
  const locais = maquina("worktree");
  casaAntiga(locais);
  rmSync(join(locais.soulAgents, ".git"), { recursive: true });
  writeFileSync(join(locais.soulAgents, ".git"), "gitdir: /outro/.git/worktrees/x\n");
  assert.throws(() => instalar(locais, opcoes), /worktree/);
  assert.deepEqual(backups(locais.claudeForaDoOrca), []);
});
