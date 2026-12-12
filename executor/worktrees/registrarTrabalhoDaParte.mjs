// Registra no worktree da parte o que ela fez: confere escopo, segredos e modos de tudo o que mudou desde a base
// (o que o agente já commitou e o que ficou solto). Depois grava a árvore do índice num único commit da alma, filho
// direto da base, e move a branch da parte para ele: os commits do agente nunca entram na integração, então um
// segredo commitado e apagado depois não chega ao histórico dela.
//
// Escopo: a comparação com `arquivos` ignora caixa ("A.ts" e "a.ts" são o mesmo arquivo), como no plano,
// porque o dono trabalha em Windows.
//
// Hooks: o commit sai por commit-tree, que não executa hooks. É um commit intermediário do executor, numa branch
// temporária (alma/<execucao>/<parte>); os hooks e o check completo rodam quando a integração é promovida para a
// branch real.
import { pareceArquivoDeSegredo } from "../plano/arquivoDeSegredo.mjs";
import { caminhoCobre, normalizarCaminho } from "../plano/caminhoDaParte.mjs";
import { ErroDeParteForaDoEscopo } from "./erroDeParteForaDoEscopo.mjs";
import { ErroDeWorktree } from "./erroDeWorktree.mjs";
import { executarGit, PRAZO_LONGO_EM_MS } from "./executarGit.mjs";
import { EMAIL_DA_ALMA, IDENTIDADE_DA_ALMA } from "./identidadeDaAlma.mjs";
import { lerMudancasDoDiff } from "./lerMudancasDoDiff.mjs";

const MODO_DE_SYMLINK = "120000";
const MODO_DE_REPOSITORIO_ANINHADO = "160000";

function conferir(mudancas, arquivos) {
  const caminhos = [...new Set(mudancas.map((mudanca) => mudanca.caminho))];
  return {
    foraDoEscopo: caminhos.filter((caminho) => !arquivos.some((item) => caminhoCobre(item, caminho))),
    segredos: caminhos.filter((caminho) => pareceArquivoDeSegredo(normalizarCaminho(caminho))),
    modosProibidos: mudancas
      .filter(({ modoNovo }) => modoNovo === MODO_DE_SYMLINK || modoNovo === MODO_DE_REPOSITORIO_ANINHADO)
      .map(({ caminho }) => caminho),
  };
}

/** Move a branch do worktree (HEAD) para o commit, só se ela ainda estiver onde foi lida. */
const moverBranch = (git, pasta, novo, antigo, motivo) => git(["update-ref", "-m", motivo, "HEAD", novo, antigo], { cwd: pasta });

/**
 * @param {{ pasta: string, base: string, arquivos: string[], mensagem: string, git?: typeof executarGit }} dados
 *   base: o SHA de onde a parte saiu; tudo o que mudou desde ele é conferido
 * @returns {Promise<{ commitou: false, jaRegistrado: boolean, sha: string } | { commitou: true, sha: string, caminhos: string[] }>}
 *   sem commit novo, `sha` é onde a parte está: a base (nada mudou desde ela) ou o commit que já estava registrado (`jaRegistrado`)
 * @throws {ErroDeParteForaDoEscopo}
 */
export async function registrarTrabalhoDaParte({ pasta, base, arquivos, mensagem, git = executarGit }) {
  if (typeof mensagem !== "string" || mensagem.trim() === "") throw new ErroDeWorktree("informe a mensagem do commit");
  if (typeof base !== "string" || base.trim() === "") throw new ErroDeWorktree("informe a base da parte (SHA)");

  // O índice recebe tudo (commitado, solto e não rastreado), então um diff contra a base vê o conjunto.
  await git(["add", "--all"], { cwd: pasta, prazoEmMs: PRAZO_LONGO_EM_MS });
  const desdeABase = lerMudancasDoDiff(await git(["diff", "--cached", "--raw", "-z", "--no-renames", base], { cwd: pasta }));
  const problemas = conferir(desdeABase, arquivos);
  if (Object.values(problemas).some((lista) => lista.length > 0)) {
    await git(["reset", "--quiet"], { cwd: pasta }); // não deixa o que foi recusado no índice
    throw new ErroDeParteForaDoEscopo(problemas);
  }

  const arvore = (await git(["write-tree"], { cwd: pasta })).trim();
  const [arvoreDaBase, arvoreDoHead, linhaDoHead] = await Promise.all([
    git(["rev-parse", `${base}^{tree}`], { cwd: pasta }),
    git(["rev-parse", "HEAD^{tree}"], { cwd: pasta }),
    git(["log", "-1", "--format=%ae %P", "HEAD"], { cwd: pasta }),
  ]).then((saidas) => saidas.map((saida) => saida.trim()));
  const headAntigo = (await git(["rev-parse", "HEAD"], { cwd: pasta })).trim();
  const baseResolvida = (await git(["rev-parse", "--verify", `${base}^{commit}`], { cwd: pasta })).trim();

  if (arvore === arvoreDaBase) {
    if (headAntigo !== baseResolvida) await moverBranch(git, pasta, baseResolvida, headAntigo, "alma: parte sem mudança, volta para a base");
    return { commitou: false, jaRegistrado: false, sha: baseResolvida };
  }
  const [autorDoHead, ...paisDoHead] = linhaDoHead.split(" ");
  if (arvore === arvoreDoHead && autorDoHead === EMAIL_DA_ALMA && paisDoHead.join() === baseResolvida) {
    return { commitou: false, jaRegistrado: true, sha: headAntigo };
  }

  const sha = (await git([...IDENTIDADE_DA_ALMA, "commit-tree", arvore, "-p", baseResolvida, "-m", mensagem], { cwd: pasta })).trim();
  await moverBranch(git, pasta, sha, headAntigo, mensagem);
  return { commitou: true, sha, caminhos: desdeABase.map(({ caminho }) => caminho) };
}
