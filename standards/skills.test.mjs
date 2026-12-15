import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { sincronizarSkills } from "./skills.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-skills-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

/** Uma alma com as skills dadas e a pasta de skills de um agente instalado (e a de um que não está). */
function cenario(nome, skills) {
  const base = join(raiz, nome);
  const daAlma = join(base, "alma", "skills");
  for (const skill of skills) {
    mkdirSync(join(daAlma, skill), { recursive: true });
    writeFileSync(join(daAlma, skill, "SKILL.md"), `# ${skill}\n`);
  }
  const instalado = join(base, "claude", "skills");
  mkdirSync(instalado, { recursive: true });
  return { daAlma, instalado, ausente: join(base, "codex", "skills") };
}

test("liga cada skill da alma no agente instalado, ignora o que não está instalado e, da segunda vez, fica em silêncio", () => {
  const { daAlma, instalado, ausente } = cenario("liga", ["review-screen", "frontend-feature"]);
  const avisos = sincronizarSkills({ daAlma, pastas: [instalado, ausente] });
  assert.equal(avisos.length, 2);
  assert.equal(readFileSync(join(instalado, "review-screen", "SKILL.md"), "utf8"), "# review-screen\n");
  assert.ok(!existsSync(ausente));
  assert.deepEqual(sincronizarSkills({ daAlma, pastas: [instalado, ausente] }), []);
});

test("agente instalado sem a pasta de skills: ela é criada e as skills ligadas", () => {
  const { daAlma, ausente } = cenario("sem-pasta", ["review-screen"]);
  mkdirSync(join(ausente, ".."), { recursive: true });
  sincronizarSkills({ daAlma, pastas: [ausente] });
  assert.ok(lstatSync(join(ausente, "review-screen")).isSymbolicLink());
});

test("uma pasta de verdade com o nome de uma skill da alma é da pessoa: fica, e vira aviso", () => {
  const { daAlma, instalado } = cenario("pessoal", ["review-screen"]);
  mkdirSync(join(instalado, "review-screen"));
  writeFileSync(join(instalado, "review-screen", "SKILL.md"), "minha\n");
  const [aviso] = sincronizarSkills({ daAlma, pastas: [instalado] });
  assert.match(aviso, /é uma pasta sua/);
  assert.equal(lstatSync(join(instalado, "review-screen")).isSymbolicLink(), false);
  assert.equal(readFileSync(join(instalado, "review-screen", "SKILL.md"), "utf8"), "minha\n");
});

test("a skill que saiu da alma é desligada; links para fora da alma ficam", () => {
  const { daAlma, instalado } = cenario("orfa", ["fica", "sai"]);
  const deFora = join(raiz, "orfa", "outra-skill");
  mkdirSync(deFora);
  symlinkSync(deFora, join(instalado, "de-fora"), "junction");
  sincronizarSkills({ daAlma, pastas: [instalado] });
  rmSync(join(daAlma, "sai"), { recursive: true });
  const avisos = sincronizarSkills({ daAlma, pastas: [instalado] });
  assert.deepEqual(avisos, [`Skills: ${join(instalado, "sai")} saiu da alma e foi desligada`]);
  assert.ok(lstatSync(join(instalado, "fica")).isSymbolicLink());
  assert.ok(lstatSync(join(instalado, "de-fora")).isSymbolicLink());
});

test("sem a pasta de skills na alma, não faz nada", () => {
  const { instalado } = cenario("sem-skills", []);
  assert.deepEqual(sincronizarSkills({ daAlma: join(raiz, "nao-existe"), pastas: [instalado] }), []);
});
