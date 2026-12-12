// Prazo, interrupção, morte não confirmada, stash que falha e arquivo ignorado: com git, hooks e processos filhos reais.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { after, test } from "node:test";
import { executarGit } from "../worktrees/executarGit.mjs";
import { FalhaDaPromocao } from "./falhaDaPromocao.mjs";
import { criarCenarioDePromocao } from "./promocaoParaTeste.mjs";
import { promoverExecucao } from "./promoverExecucao.mjs";
import { RecusaDaPromocao } from "./recusaDaPromocao.mjs";
import { rodarGitDoDono } from "./rodarGitDoDono.mjs";
import { matarArvore } from "../adaptadores/comum/matarArvore.mjs";

const cenarios = [];
async function cenario(opcoes) {
  const c = await criarCenarioDePromocao(opcoes);
  cenarios.push(c);
  return c;
}
after(() => Promise.all(cenarios.map((c) => c.limpar())));

const head = (c) => c.git("rev-parse", "HEAD").then((s) => s.trim());
const status = (c) => c.git("status", "--porcelain", "--untracked-files=all");
const falhar = (promessa) => promessa.then(() => null, (erro) => erro);
const HOOK_QUE_AVISA_E_DORME = ['echo vivo > ../hook-iniciou.txt', "sleep 60"];

async function esperarArquivo(caminho, ms = 15000) {
  for (let gasto = 0; !existsSync(caminho); gasto += 50) {
    if (gasto > ms) throw new Error(`${caminho} não apareceu`);
    await esperar(50);
  }
}

test("prazo esgotado com hook cujo filho escreve na árvore: mata tudo, desfaz e nada é escrito depois do reset", async () => {
  const c = await cenario();
  await c.escreverHook("pre-commit", ["( while true; do echo x >> tocado.txt; sleep 0.05; done ) &", "sleep 60"]);
  const antes = await head(c);
  const erro = await falhar(promoverExecucao(c.dados({ prazoDoCommitEmMs: 2000 })));
  assert.ok(erro instanceof FalhaDaPromocao, String(erro));
  assert.match(erro.message, /passou do prazo/);
  assert.equal(erro.arvoreSuja, false, erro.message);
  assert.equal(await head(c), antes);
  assert.equal(existsSync(path.join(c.raiz, "integracao.txt")), false, "o reset desfez o read-tree");
  const tamanho = (await stat(path.join(c.raiz, "tocado.txt"))).size;
  await esperar(1000);
  assert.equal((await stat(path.join(c.raiz, "tocado.txt"))).size, tamanho, "o filho do hook morreu: nada escreve depois do reset");
  const registro = await c.lerRegistroGravado();
  assert.equal(registro.promocaoEmAndamento, null);
  assert.equal(registro.promocao, undefined);
});

test("interrupção durante o hook: mata a árvore, guarda o estado no stash, desfaz e grava 'interrompida'", async () => {
  const c = await cenario();
  await c.escreverHook("pre-commit", HOOK_QUE_AVISA_E_DORME);
  const antes = await head(c);
  const controle = new AbortController();
  const andamento = falhar(promoverExecucao(c.dados({ sinal: controle.signal })));
  await esperarArquivo(path.join(path.dirname(c.raiz), "hook-iniciou.txt"));
  controle.abort();
  const erro = await andamento;
  assert.ok(erro instanceof FalhaDaPromocao, String(erro));
  assert.equal(erro.interrompida, true);
  assert.match(erro.stash, /^[0-9a-f]{40}$/);
  assert.equal(await head(c), antes);
  assert.equal(existsSync(path.join(c.raiz, "integracao.txt")), false);
  const registro = await c.lerRegistroGravado();
  assert.equal(registro.ultimaFalhaDePromocao.motivo, "interrompida");
  assert.equal(registro.ultimaFalhaDePromocao.stash, erro.stash);
  assert.equal(registro.promocaoEmAndamento, null);
});

test("interrupção antes do read-tree sai sem tocar na árvore nem deixar marca", async () => {
  const c = await cenario();
  const controle = new AbortController();
  controle.abort();
  const antes = await head(c);
  const erro = await falhar(promoverExecucao(c.dados({ sinal: controle.signal })));
  assert.ok(erro instanceof FalhaDaPromocao);
  assert.equal(erro.interrompida, true);
  assert.equal(erro.arvoreSuja, false);
  assert.equal(await head(c), antes);
  assert.equal(await status(c), "");
  const registro = await c.lerRegistroGravado();
  assert.equal(registro.promocaoEmAndamento ?? null, null);
  assert.equal(registro.ultimaFalhaDePromocao.motivo, "interrompida");
});

test("morte não confirmada: não roda stash nem reset, avisa do hook vivo e a próxima rodada recusa sem desfazer nada", async () => {
  const c = await cenario();
  const antes = await head(c);
  const rodarGitSemMorteConfirmada = async () => ({ codigo: null, prazoEsgotado: true, abortado: false, mortoConfirmado: false });
  const erro = await falhar(promoverExecucao(c.dados({ rodarGitDoDono: rodarGitSemMorteConfirmada })));
  assert.ok(erro instanceof FalhaDaPromocao);
  assert.equal(erro.arvoreSuja, true);
  assert.match(erro.message, /pode haver hook vivo/);
  assert.match(erro.message, /index\.lock/);
  assert.equal(erro.stash, null);
  assert.equal(await c.git("stash", "list"), "", "nenhum stash foi criado");
  assert.equal(existsSync(path.join(c.raiz, "integracao.txt")), true, "o estado ficou na árvore");
  assert.match(await status(c), /integracao\.txt/);
  assert.equal(await head(c), antes);
  const registro = await c.lerRegistroGravado();
  assert.equal(registro.promocaoEmAndamento.de, antes);
  assert.equal(registro.promocaoEmAndamento.branch, "main");

  const estadoAntes = await status(c);
  const proxima = await falhar(promoverExecucao(c.dados()));
  assert.ok(proxima instanceof RecusaDaPromocao);
  assert.match(proxima.message, /podem ser de uma promoção interrompida/);
  assert.match(proxima.message, new RegExp(antes));
  assert.equal(await status(c), estadoAntes, "nada foi desfeito sozinho");
  assert.equal(await c.git("stash", "list"), "");
});

test("a mesma recusa vale para processo derrubado sem tratamento: marca no registro e árvore suja", async () => {
  const c = await cenario();
  const registro = await c.lerRegistroGravado();
  await writeFile(path.join(c.pastaDaExecucao, "execucao.json"), JSON.stringify({ ...registro, promocaoEmAndamento: { branch: "main", de: c.base, instante: "2026-01-01T00:00:00.000Z" } }));
  await writeFile(path.join(c.raiz, "a.txt"), "meio de uma promoção\n");
  const erro = await falhar(promoverExecucao(c.dados()));
  assert.ok(erro instanceof RecusaDaPromocao);
  assert.match(erro.message, /a\.txt/);
  assert.match(erro.message, /promoção interrompida \(iniciada em 2026-01-01/);
  assert.equal(await readFile(path.join(c.raiz, "a.txt"), "utf8"), "meio de uma promoção\n");
});

test("stash que falha impede o reset: o estado fica na árvore e a mensagem diz que desfazer falhou", async () => {
  const c = await cenario();
  await c.escreverHook("pre-commit", ["exit 1"]);
  const git = (argumentos, opcoes) => (argumentos.includes("stash") && argumentos.includes("create") ? Promise.reject(new Error("stash quebrou")) : executarGit(argumentos, opcoes));
  const antes = await head(c);
  const erro = await falhar(promoverExecucao(c.dados({ git })));
  assert.ok(erro instanceof FalhaDaPromocao);
  assert.equal(erro.arvoreSuja, true);
  assert.match(erro.message, /desfazer falhou \(stash quebrou\)/);
  assert.equal(existsSync(path.join(c.raiz, "integracao.txt")), true, "sem stash não houve reset");
  assert.equal(await head(c), antes);
  assert.ok((await c.lerRegistroGravado()).promocaoEmAndamento, "a marca fica, a árvore está suja");
});

test("edição do dono em arquivo rastreado durante o hook vai para o stash", async () => {
  const c = await cenario();
  await c.escreverHook("pre-commit", ['echo "edição do dono" >> a.txt', "exit 1"]);
  const erro = await falhar(promoverExecucao(c.dados()));
  assert.ok(erro instanceof FalhaDaPromocao);
  assert.match(await c.git("show", `${erro.stash}:a.txt`), /edição do dono/);
  assert.equal(await status(c), "");
  assert.doesNotMatch(await readFile(path.join(c.raiz, "a.txt"), "utf8"), /edição do dono/);
});

test("recusa arquivo ignorado pelo .gitignore que a integração traz, sem sobrescrevê-lo", async () => {
  const c = await cenario();
  await c.commitarNaMain({ ".gitignore": "integracao.txt\n" });
  await writeFile(path.join(c.raiz, "integracao.txt"), "segredo local ignorado\n");
  assert.equal(await status(c), "");
  const antes = await head(c);
  const erro = await falhar(promoverExecucao(c.dados()));
  assert.ok(erro instanceof RecusaDaPromocao, String(erro));
  assert.match(erro.message, /sobrescreveria[\s\S]*integracao\.txt/);
  assert.equal(await readFile(path.join(c.raiz, "integracao.txt"), "utf8"), "segredo local ignorado\n");
  assert.equal(await head(c), antes);
  assert.equal((await c.lerRegistroGravado()).promocaoEmAndamento ?? null, null);
});

test("recusa arquivo ignorado no lugar de uma pasta que a integração traz", async () => {
  const c = await cenario({ arquivosDaIntegracao: { "pasta/dentro.txt": "x\n" } });
  await c.commitarNaMain({ ".gitignore": "pasta\n" });
  await writeFile(path.join(c.raiz, "pasta"), "sou um arquivo\n");
  const erro = await falhar(promoverExecucao(c.dados()));
  assert.ok(erro instanceof RecusaDaPromocao, String(erro));
  assert.match(erro.message, /\npasta$/);
  assert.equal(await readFile(path.join(c.raiz, "pasta"), "utf8"), "sou um arquivo\n");
});

test("recusa pasta ignorada no lugar de um arquivo que a integração traz", async () => {
  const c = await cenario({ arquivosDaIntegracao: { docs: "sou um arquivo\n" } });
  await c.commitarNaMain({ ".gitignore": "docs/\n" });
  await mkdir(path.join(c.raiz, "docs"));
  await writeFile(path.join(c.raiz, "docs", "meu.txt"), "meu\n");
  const erro = await falhar(promoverExecucao(c.dados()));
  assert.ok(erro instanceof RecusaDaPromocao, String(erro));
  assert.match(erro.message, /\ndocs$/);
  assert.equal(await readFile(path.join(c.raiz, "docs", "meu.txt"), "utf8"), "meu\n");
});

test("rodarGitDoDono: com a morte não confirmada devolve na hora, sem esperar o git sair", async () => {
  const c = await cenario();
  let matouDeVerdade;
  const matar = (filho) => { matouDeVerdade = matarArvore(filho); return Promise.resolve(false); };
  const inicio = Date.now();
  const resultado = await rodarGitDoDono(["-c", "alias.dorme=!sleep 30", "dorme"], { cwd: c.raiz, log: path.join(c.pastaDaExecucao, "x.log"), prazoEmMs: 300, matar });
  assert.equal(resultado.mortoConfirmado, false);
  assert.equal(resultado.prazoEsgotado, true);
  assert.ok(Date.now() - inicio < 5000);
  await matouDeVerdade;
});

test("rodarGitDoDono: abortar o sinal mata a árvore e devolve abortado com a morte confirmada", async () => {
  const c = await cenario();
  const controle = new AbortController();
  setTimeout(() => controle.abort(), 400);
  const resultado = await rodarGitDoDono(["-c", "alias.dorme=!sleep 30", "dorme"], { cwd: c.raiz, log: path.join(c.pastaDaExecucao, "y.log"), sinal: controle.signal });
  assert.equal(resultado.abortado, true);
  assert.equal(resultado.mortoConfirmado, true);
  assert.notEqual(resultado.codigo, 0);
});
