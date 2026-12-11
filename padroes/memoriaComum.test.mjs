import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { after, test } from "node:test";
import { maquinaParaTeste } from "./maquinaParaTeste.mjs";
import { sincronizarMemoria } from "./memoriaComum.mjs";
import { slugDoCaminho } from "./slugDoCaminho.mjs";

const criadas = [];
after(() => criadas.forEach(({ raiz }) => rmSync(raiz, { recursive: true, force: true })));
const AGORA = new Date("2026-01-02T03:04:05Z");
const BACKUP = "memory.antes-da-alma-2026-01-02-030405";

/** Uma máquina com dois perfis do Claude e um repositório git chamado `produto`. */
function maquina(nome) {
  const locais = maquinaParaTeste(nome);
  criadas.push(locais);
  const perfis = ["conta1", "conta2"].map((conta) => join(locais.perfisDoOrca, conta, "home"));
  perfis.forEach((perfil) => mkdirSync(join(perfil, "projects"), { recursive: true }));
  const repositorio = join(locais.raiz, "projetos", "produto");
  mkdirSync(repositorio, { recursive: true });
  execFileSync("git", ["init", "-q"], { cwd: repositorio });
  return { ...locais, perfis, repositorio };
}

/** Um slug de projeto num perfil, com a transcrição que diz o cwd e a memória dada (sem memória se for null). */
function slug(perfil, nome, cwd, memoria) {
  const pasta = join(perfil, "projects", nome);
  mkdirSync(pasta, { recursive: true });
  if (cwd !== null) writeFileSync(join(pasta, "s.jsonl"), `${JSON.stringify({ cwd })}\n`);
  if (memoria) {
    mkdirSync(join(pasta, "memory"));
    for (const [arquivo, texto] of Object.entries(memoria)) writeFileSync(join(pasta, "memory", arquivo), texto);
  }
  return join(pasta, "memory");
}

const rodar = (m, extra = {}) => sincronizarMemoria({ pastasDoClaude: m.perfis, memoriaComum: m.memoriaComum, agora: AGORA, ...extra });
const ehLink = (caminho) => lstatSync(caminho).isSymbolicLink();
const comum = (m) => join(m.memoriaComum, "produto");

test("primeira execução: mescla a memória dos perfis na pasta comum, liga as junções e guarda a original", () => {
  const m = maquina("memoria-primeira");
  const memoria1 = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A", "MEMORY.md": "- [A](a.md)\n" });
  const memoria2 = slug(m.perfis[1], "slug-produto", m.repositorio, { "b.md": "B", "MEMORY.md": "- [B](b.md)\n" });
  const mudancas = rodar(m);
  assert.equal(mudancas.length, 2);
  assert.ok(mudancas.every((frase) => frase.startsWith("Memória: ")));
  assert.deepEqual(readdirSync(comum(m)).sort(), ["MEMORY.md", "a.md", "b.md"]);
  assert.equal(readFileSync(join(comum(m), "MEMORY.md"), "utf8"), "- [A](a.md)\n- [B](b.md)\n");
  assert.ok(ehLink(memoria1) && ehLink(memoria2));
  assert.equal(readFileSync(join(memoria2, "a.md"), "utf8"), "A");
  assert.equal(readFileSync(join(memoria1, "..", BACKUP, "a.md"), "utf8"), "A");
  assert.equal(existsSync(join(m.memoriaComum, ".lock")), false, "a trava é solta no fim");
});

test("segunda execução sem mudança: silêncio e nada novo no disco", () => {
  const m = maquina("memoria-segunda");
  slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  rodar(m);
  const antes = readdirSync(join(m.perfis[0], "projects", "slug-produto")).sort();
  assert.deepEqual(rodar(m), []);
  assert.deepEqual(readdirSync(join(m.perfis[0], "projects", "slug-produto")).sort(), antes);
});

test("slug sem memory/: não cria pasta nem junção, nem procura o cwd; quando o Claude cria a pasta, a próxima execução liga", () => {
  const m = maquina("memoria-sem-pasta");
  const memoria = slug(m.perfis[0], "slug-produto", m.repositorio, null);
  assert.deepEqual(rodar(m), []);
  assert.equal(existsSync(memoria), false);
  assert.equal(existsSync(comum(m)), false);
  mkdirSync(memoria);
  writeFileSync(join(memoria, "a.md"), "A");
  assert.equal(rodar(m).length, 1);
  assert.ok(ehLink(memoria));
  assert.equal(readFileSync(join(comum(m), "a.md"), "utf8"), "A");
});

test("colisão de nomes: mantém os dois arquivos, aponta o conflito no MEMORY.md e relata", () => {
  const m = maquina("memoria-colisao");
  slug(m.perfis[0], "slug-produto", m.repositorio, { "fato.md": "versão 1", "MEMORY.md": "- [Fato](fato.md) — assim\n" });
  slug(m.perfis[1], "slug-produto", m.repositorio, { "fato.md": "versão 2" });
  const mudancas = rodar(m);
  assert.equal(readFileSync(join(comum(m), "fato.md"), "utf8"), "versão 1");
  assert.equal(readFileSync(join(comum(m), "fato.conflito-1.md"), "utf8"), "versão 2");
  assert.equal(
    readFileSync(join(comum(m), "MEMORY.md"), "utf8"),
    "- [Fato](fato.md) — assim\n- [Fato](fato.conflito-1.md) — assim (conflito)\n",
  );
  assert.ok(mudancas.some((frase) => frase.includes("conteúdo diferente") && frase.includes("fato.conflito-1.md")));
  assert.deepEqual(rodar(m), []);
});

test("dois slugs do mesmo repositório mesclam no mesmo destino", () => {
  const m = maquina("memoria-dois-slugs");
  slug(m.perfis[0], "C--projetos-produto", m.repositorio, { "a.md": "A" });
  slug(m.perfis[0], "x-worktree-produto", m.repositorio, { "b.md": "B" });
  rodar(m);
  assert.deepEqual(readdirSync(comum(m)).sort(), ["a.md", "b.md"]);
});

test("memória não vazia sem chave (sem cwd, caminho que sumiu, fora do git): um aviso por slug, e nada é mexido", () => {
  const m = maquina("memoria-sem-chave");
  const solta = join(m.raiz, "projetos", "solta");
  mkdirSync(solta);
  const memorias = [
    slug(m.perfis[0], "sem-cwd", null, { "a.md": "A" }),
    slug(m.perfis[0], "sumiu", join(m.raiz, "projetos", "apagada"), { "a.md": "A" }),
    slug(m.perfis[0], "sem-git", solta, { "a.md": "A" }),
    slug(m.perfis[1], "sem-git", solta, { "a.md": "A" }),
  ];
  const mudancas = rodar(m);
  assert.equal(mudancas.length, 3);
  for (const nome of ["sem-cwd", "sumiu", "sem-git"]) assert.equal(mudancas.filter((f) => f.includes(`de ${nome} `)).length, 1, nome);
  for (const memoria of memorias) {
    assert.equal(ehLink(memoria), false);
    assert.equal(readFileSync(join(memoria, "a.md"), "utf8"), "A");
  }
});

test("memória vazia sem chave: silêncio", () => {
  const m = maquina("memoria-vazia-sem-chave");
  slug(m.perfis[0], "sem-cwd", null, {});
  assert.deepEqual(rodar(m), []);
});

test("um slug sem chave num perfil não mascara o mesmo slug em outro perfil", () => {
  const m = maquina("memoria-cache");
  slug(m.perfis[0], "slug-produto", null, { "a.md": "A" });
  const memoria2 = slug(m.perfis[1], "slug-produto", m.repositorio, { "b.md": "B" });
  const mudancas = rodar(m);
  assert.ok(ehLink(memoria2));
  assert.equal(mudancas.filter((f) => f.includes("ficou fora da pasta comum")).length, 1);
});

test("perfil sem a pasta projects: nada a fazer, e a pasta comum nem é criada", () => {
  const m = maquina("memoria-sem-projects");
  m.perfis.forEach((perfil) => rmSync(join(perfil, "projects"), { recursive: true }));
  assert.deepEqual(rodar(m), []);
  assert.equal(existsSync(m.memoriaComum), false);
});

test("junção cujo alvo sumiu: recria a pasta de destino em silêncio", () => {
  const m = maquina("memoria-alvo-sumiu");
  const memoria = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  rodar(m);
  rmSync(comum(m), { recursive: true });
  assert.deepEqual(rodar(m), []);
  assert.ok(existsSync(comum(m)));
  writeFileSync(join(memoria, "novo.md"), "N");
  assert.ok(existsSync(join(comum(m), "novo.md")));
});

test("junção que aponta para outro lugar: um aviso e nada é mexido", () => {
  const m = maquina("memoria-alvo-outro");
  const outro = join(m.raiz, "outro");
  mkdirSync(outro);
  const memoria = slug(m.perfis[0], "slug-produto", m.repositorio, null);
  symlinkSync(outro, memoria, "junction");
  const mudancas = rodar(m);
  assert.equal(mudancas.length, 1);
  assert.match(mudancas[0], /aponta para .*não mexi/);
  assert.equal(existsSync(comum(m)), false);
});

test("falha em um perfil vira aviso e os outros seguem", () => {
  const m = maquina("memoria-perfil-falha");
  rmSync(join(m.perfis[0], "projects"), { recursive: true });
  writeFileSync(join(m.perfis[0], "projects"), "não é pasta");
  const memoria2 = slug(m.perfis[1], "slug-produto", m.repositorio, { "a.md": "A" });
  const mudancas = rodar(m);
  assert.ok(mudancas.some((f) => f.includes("falhou no perfil")));
  assert.ok(ehLink(memoria2));
});

test("entrada de memory/ que é link: aviso, e os dados continuam no backup", () => {
  const m = maquina("memoria-entrada-link");
  const memoria = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  symlinkSync(m.repositorio, join(memoria, "atalho"), "junction");
  const mudancas = rodar(m);
  assert.ok(mudancas.some((f) => f.includes("não é arquivo nem pasta") && f.includes("atalho")));
  assert.equal(existsSync(join(comum(m), "atalho")), false);
  assert.equal(readFileSync(join(comum(m), "a.md"), "utf8"), "A");
  assert.ok(lstatSync(join(memoria, "..", BACKUP, "atalho")).isSymbolicLink());
});

test("a junção falha depois de a pasta sair do lugar: a próxima execução se recupera sem perder nada", () => {
  const m = maquina("memoria-falha-no-meio");
  const memoria = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  const mudancas = rodar(m, { ligar: () => { throw new Error("disco cheio"); } });
  assert.ok(mudancas.some((f) => f.includes("falhou") && f.includes("disco cheio")));
  assert.equal(existsSync(memoria), false);
  assert.equal(readFileSync(join(memoria, "..", BACKUP, "a.md"), "utf8"), "A");
  assert.equal(existsSync(join(m.memoriaComum, ".lock")), false, "a trava é solta mesmo com falha");

  assert.equal(rodar(m).length, 1);
  assert.ok(ehLink(memoria));
  assert.equal(readFileSync(join(comum(m), "a.md"), "utf8"), "A");
  assert.deepEqual(rodar(m), []);
});

test("o Claude recria memory/ no meio da troca: a próxima execução mescla as duas pastas", () => {
  const m = maquina("memoria-reaparece");
  const memoria = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  const ligarEReaparecer = () => {
    mkdirSync(memoria);
    writeFileSync(join(memoria, "durante.md"), "D");
    return "ligada";
  };
  assert.ok(rodar(m, { ligar: ligarEReaparecer }).some((f) => f.includes("reapareceu")));
  assert.equal(rodar(m, { agora: new Date("2026-01-02T03:04:06Z") }).length, 1);
  assert.ok(ehLink(memoria));
  assert.deepEqual(readdirSync(comum(m)).sort(), ["a.md", "durante.md"]);
});

test("trava ocupada: pula em silêncio sem tocar em nada; trava órfã é retomada", () => {
  const m = maquina("memoria-trava");
  const memoria = slug(m.perfis[0], "slug-produto", m.repositorio, { "a.md": "A" });
  const trava = join(m.memoriaComum, ".lock");
  mkdirSync(trava, { recursive: true });
  const emUso = { agora: new Date(Date.now() + 1000) };
  assert.deepEqual(rodar(m, emUso), []);
  assert.equal(ehLink(memoria), false);
  const velha = new Date("2020-01-01T00:00:00Z");
  utimesSync(trava, velha, velha);
  assert.equal(rodar(m, emUso).length, 1);
  assert.ok(ehLink(memoria));
});

/** O repositório `produto` com um commit e um worktree fora dele (como os do Orca); devolve o caminho do worktree. */
function comWorktree(m) {
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], { cwd: m.repositorio, stdio: "ignore" });
  git("commit", "-q", "--allow-empty", "-m", "x");
  const worktree = join(m.raiz, "orca", "produto-wt");
  git("worktree", "add", "-q", worktree, "-b", "ramo");
  return worktree;
}

test("memória no slug do principal, sem transcrição, e sessões no slug de um worktree: liga pela chave do worktree", () => {
  const m = maquina("memoria-principal-por-worktree");
  const worktree = comWorktree(m);
  const memoria = slug(m.perfis[0], slugDoCaminho(m.repositorio), null, { "a.md": "A" });
  slug(m.perfis[1], slugDoCaminho(worktree), worktree, null);
  const mudancas = rodar(m);
  assert.equal(mudancas.length, 1);
  assert.ok(ehLink(memoria));
  assert.equal(readFileSync(join(comum(m), "a.md"), "utf8"), "A");
  assert.deepEqual(rodar(m), []);
});

test("o slug do principal é achado sem diferenciar maiúsculas de minúsculas", () => {
  const m = maquina("memoria-principal-caixa");
  const worktree = comWorktree(m);
  const memoria = slug(m.perfis[0], slugDoCaminho(m.repositorio).toUpperCase(), null, { "a.md": "A" });
  slug(m.perfis[0], slugDoCaminho(worktree), worktree, null);
  rodar(m);
  assert.ok(ehLink(memoria));
});

test("slug sem transcrição que nenhum worktree explica continua com o aviso de memória fora da pasta comum", () => {
  const m = maquina("memoria-principal-desconhecido");
  slug(m.perfis[0], "slug-qualquer", null, { "a.md": "A" });
  assert.ok(rodar(m).some((f) => f.includes("ficou fora da pasta comum")));
});
