import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { sincronizarPerfis } from "./perfisDoClaude.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-perfis-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

const DO_ORCA = { type: "command", command: "orca-agent-hook.exe" };

/** Uma máquina com o Claude de fora do Orca, um perfil do Orca e a pasta de agentes da alma. */
function maquina(nome, settingsDeFora = {}) {
  const base = join(raiz, nome);
  const foraDoOrca = join(base, "claude");
  const perfisDoOrca = join(base, "perfis");
  const perfil = join(perfisDoOrca, "conta1", "home");
  const agentesGlobais = join(base, "alma", "claude", "agents");
  const pastaDeGanchos = join(foraDoOrca, "hooks");
  for (const pasta of [foraDoOrca, perfil, agentesGlobais]) mkdirSync(pasta, { recursive: true });
  writeFileSync(join(foraDoOrca, "settings.json"), JSON.stringify(settingsDeFora));
  writeFileSync(join(perfil, "settings.json"), JSON.stringify({ hooks: { SessionStart: [{ hooks: [DO_ORCA] }] } }));
  const opcoes = { foraDoOrca, perfisDoOrca, agentesGlobais, script: join(base, "alma", "padroes", "sincronizar.mjs"), scriptDoAviso: join(base, "alma", "delegacao", "avisar.mjs"), pastaDeGanchos, importacao: "@~/alma/CLAUDE.md" };
  return { opcoes, perfil, pastaDeGanchos };
}

const lerSettings = (pasta) => JSON.parse(readFileSync(join(pasta, "settings.json"), "utf8"));

test("primeira execução: o perfil importa o padrão, tem os agentes e o gancho, e os do Orca ficam", () => {
  const { opcoes, perfil } = maquina("primeira");
  assert.ok(sincronizarPerfis(opcoes).length > 0);
  assert.equal(readFileSync(join(perfil, "CLAUDE.md"), "utf8"), "@~/alma/CLAUDE.md\n");
  assert.ok(lstatSync(join(perfil, "agents")).isSymbolicLink());
  const inicio = lerSettings(perfil).hooks.SessionStart.flatMap((g) => g.hooks);
  assert.deepEqual(inicio[0], DO_ORCA);
  assert.ok(inicio.some((h) => (h.args ?? []).join(" ").includes("padroes/sincronizar.mjs")));
  const depoisDaFerramenta = lerSettings(perfil).hooks.PostToolUse.flatMap((g) => g.hooks);
  assert.ok(depoisDaFerramenta.some((h) => (h.args ?? []).join(" ").includes("delegacao/avisar.mjs")));
  assert.deepEqual(sincronizarPerfis(opcoes), [], "da segunda vez, silêncio");
});

test("o gancho global que saiu do Claude de fora do Orca sai também do perfil", () => {
  const guarda = (pasta) => ({ type: "command", command: `python3 "${join(pasta, "um-guarda", "guard.py")}"`, onFailure: "block" });
  const { opcoes, perfil, pastaDeGanchos } = maquina("gancho-removido");
  const comGuarda = { hooks: { PreToolUse: [{ matcher: "Bash", hooks: [guarda(pastaDeGanchos)] }] } };
  writeFileSync(join(opcoes.foraDoOrca, "settings.json"), JSON.stringify(comGuarda));
  sincronizarPerfis(opcoes);
  assert.ok(lerSettings(perfil).hooks.PreToolUse);

  writeFileSync(join(opcoes.foraDoOrca, "settings.json"), "{}");
  sincronizarPerfis(opcoes);
  assert.equal(lerSettings(perfil).hooks.PreToolUse, undefined);
  assert.deepEqual(lerSettings(perfil).hooks.SessionStart[0].hooks[0], DO_ORCA);
});

test("o que a pessoa escreveu no CLAUDE.md da conta fica, abaixo da importação", () => {
  const { opcoes, perfil } = maquina("personalizado");
  writeFileSync(join(perfil, "CLAUDE.md"), "Só nesta conta: respostas curtas.\n");
  sincronizarPerfis(opcoes);
  assert.equal(readFileSync(join(perfil, "CLAUDE.md"), "utf8"), "@~/alma/CLAUDE.md\n\nSó nesta conta: respostas curtas.\n");
});

test("um perfil com settings.json quebrado vira aviso e os outros passos seguem", () => {
  const { opcoes, perfil } = maquina("quebrado");
  writeFileSync(join(perfil, "settings.json"), "{ não é json");
  const mudancas = sincronizarPerfis(opcoes);
  assert.ok(mudancas.some((m) => m.includes("falhou")));
  assert.ok(existsSync(join(perfil, "CLAUDE.md")));
});
