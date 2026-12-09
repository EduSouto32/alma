import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { montarCopia } from "./conteudo.mjs";
import { sincronizarCopias } from "./copias.mjs";

const raiz = mkdtempSync(join(tmpdir(), "alma-copias-"));
after(() => rmSync(raiz, { recursive: true, force: true }));

const FONTE = `# CLAUDE.md\n\n## Quem eu sou\n\n${"Padrão world-class em todas as camadas. ".repeat(10)}\n`;
const AGORA = new Date("2026-12-09T15:30:12Z");

function agente(nome, conteudo = null) {
  const pasta = join(raiz, nome);
  mkdirSync(pasta);
  if (conteudo !== null) writeFileSync(join(pasta, "AGENTS.md"), conteudo);
  return { agente: nome, pasta, arquivo: "AGENTS.md" };
}

const ler = ({ pasta, arquivo }) => readFileSync(join(pasta, arquivo), "utf8");
const backups = ({ pasta }) => readdirSync(pasta).filter((nome) => nome.includes(".antes-da-alma-"));

test("agente instalado sem arquivo recebe a cópia; agente não instalado é ignorado", () => {
  const instalado = agente("instalado");
  const ausente = { agente: "ausente", pasta: join(raiz, "nao-existe"), arquivo: "AGENTS.md" };
  const avisos = sincronizarCopias([instalado, ausente], FONTE, null, AGORA);
  assert.equal(ler(instalado), montarCopia(FONTE, "instalado"));
  assert.equal(avisos.length, 1);
  assert.ok(!existsSync(ausente.pasta));
});

test("uma cópia gerada é atualizada sem backup, e da segunda vez nada muda", () => {
  const gerado = agente("gerado", montarCopia("versão antiga", "gerado"));
  sincronizarCopias([gerado], FONTE, null, AGORA);
  assert.equal(ler(gerado), montarCopia(FONTE, "gerado"));
  assert.deepEqual(backups(gerado), []);
  assert.deepEqual(sincronizarCopias([gerado], FONTE, null, AGORA), []);
});

test("uma cópia manual antiga com um trecho acrescentado é atualizada, e o original fica num backup", () => {
  const original = `${FONTE}\n## Só do Codex\n\nRegra que só existe aqui.\n`;
  const manual = agente("manual", original);
  const [aviso] = sincronizarCopias([manual], FONTE, null, AGORA);
  assert.equal(ler(manual), montarCopia(FONTE, "manual"));
  assert.deepEqual(backups(manual), ["AGENTS.md.antes-da-alma-2026-12-09-153012"]);
  assert.equal(readFileSync(join(manual.pasta, backups(manual)[0]), "utf8"), original);
  assert.ok(aviso.includes("antes-da-alma"), "o aviso diz onde ficou o backup");
});

test("um arquivo escrito à mão com outro conteúdo fica intacto", () => {
  const pessoal = agente("pessoal", "# Minhas regras\n\nUse tabs.\n");
  const [aviso] = sincronizarCopias([pessoal], FONTE, null, AGORA);
  assert.equal(ler(pessoal), "# Minhas regras\n\nUse tabs.\n");
  assert.ok(aviso.includes("escrito à mão"));
});

test("a falha num agente vira aviso e não impede os seguintes", () => {
  const quebrado = agente("quebrado");
  mkdirSync(join(quebrado.pasta, "AGENTS.md")); // uma pasta no lugar do arquivo: a leitura falha
  const seguinte = agente("seguinte");
  const avisos = sincronizarCopias([quebrado, seguinte], FONTE, null, AGORA);
  assert.ok(avisos[0].startsWith("quebrado: falhou"));
  assert.equal(ler(seguinte), montarCopia(FONTE, "seguinte"));
});

test("uma cópia gerada que alguém editou depois é atualizada, mas a edição vai para um backup e o aviso diz isso", () => {
  const editada = `${montarCopia("versão antiga", "editada")}\n## Regra que alguém escreveu na cópia\n`;
  const destino = agente("editada", editada);
  const [aviso] = sincronizarCopias([destino], FONTE, null, AGORA);
  assert.equal(ler(destino), montarCopia(FONTE, "editada"));
  assert.equal(readFileSync(join(destino.pasta, backups(destino)[0]), "utf8"), editada);
  assert.match(aviso, /editada à mão/);
});

test("uma cópia de uma versão antiga da alma (marca sem assinatura) é atualizada sem backup", () => {
  const antiga = agente("marca-antiga", "<!-- padroes:gerado -->\nconteúdo antigo\n");
  sincronizarCopias([antiga], FONTE, null, AGORA);
  assert.equal(ler(antiga), montarCopia(FONTE, "marca-antiga"));
  assert.deepEqual(backups(antiga), []);
});
