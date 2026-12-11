// A memória de todo agente nesta máquina mora em `<casa>/memoria/<repositório>/`. Cada perfil do Claude guarda a dele
// em `<perfil>/projects/<slug>/memory/`; aqui essa pasta vira uma junção para a pasta comum (mesclada, sem perder nada).
//
// A troca segue uma ordem que não deixa gravação de fora: a pasta sai do lugar (vira o backup, congelado), a junção
// entra, e só então o backup é mesclado na pasta comum. Todo backup só é "mesclado" quando ganha a marca; um que
// ficou sem ela (a máquina caiu no meio) é retomado na próxima execução.
import { existsSync, lstatSync, mkdirSync, readdirSync, readlinkSync, renameSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chaveDoRepositorio, repositorioPrincipalDe } from "./chaveDoRepositorio.mjs";
import { cwdDoSlug } from "./cwdDoSlug.mjs";
import { gravarArquivo } from "./gravarArquivo.mjs";
import { ligarPasta } from "./ligarPasta.mjs";
import { mesclarPastaDeMemoria } from "./mesclarPastaDeMemoria.mjs";
import { nomeDoBackup } from "./nomeDoBackup.mjs";
import { slugDoCaminho } from "./slugDoCaminho.mjs";
import { travar } from "./travaDeMemoria.mjs";

const PREFIXO_DO_BACKUP = "memory.antes-da-alma-";
const MARCA_DE_MESCLADO = ".mesclada-na-memoria-comum";

const lstatOuNada = (caminho) => {
  try {
    return lstatSync(caminho);
  } catch (erro) {
    if (erro.code === "ENOENT") return null;
    throw erro;
  }
};
const mesmoCaminho = (a, b) => resolve(a).toLowerCase() === resolve(b).toLowerCase();

/**
 * @param {{ pastasDoClaude: string[], memoriaComum: string, agora?: Date, ligar?: typeof ligarPasta }} opcoes
 * @returns {string[]} o que foi ligado, mesclado ou merece aviso, uma frase por item; vazio quando já estava tudo certo
 */
export function sincronizarMemoria({ pastasDoClaude, memoriaComum, agora = new Date(), ligar = ligarPasta }) {
  const comProjetos = pastasDoClaude.filter((pasta) => existsSync(join(pasta, "projects")));
  if (comProjetos.length === 0) return [];
  mkdirSync(memoriaComum, { recursive: true });
  // Outra sessão já está nisso: ela faz o trabalho, esta pula em silêncio.
  const trava = travar(join(memoriaComum, ".lock"), agora);
  if (trava === null) return [];
  try {
    const contexto = { perfis: comProjetos, principais: null, memoriaComum, agora, ligar, chaves: new Map(), avisados: new Set(), frases: [] };
    for (const pasta of comProjetos) sincronizarPerfil(contexto, pasta);
    return contexto.frases;
  } finally {
    trava.liberar();
  }
}

function sincronizarPerfil(contexto, pasta) {
  try {
    const projetos = join(pasta, "projects");
    for (const slug of readdirSync(projetos, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      const pastaDoSlug = join(projetos, slug.name);
      try {
        sincronizarSlug(contexto, pastaDoSlug, slug.name);
      } catch (erro) {
        contexto.frases.push(`Memória: falhou em ${pastaDoSlug}: ${erro.message}`);
      }
    }
  } catch (erro) {
    contexto.frases.push(`Memória: falhou no perfil ${pasta}: ${erro.message}`);
  }
}

function sincronizarSlug(contexto, pastaDoSlug, nomeDoSlug) {
  const memoria = join(pastaDoSlug, "memory");
  const info = lstatOuNada(memoria);
  const pendentes = backupsPorMesclar(pastaDoSlug);
  if (info?.isSymbolicLink()) return conferirJuncao(contexto, memoria, pendentes);
  if (info !== null && !info.isDirectory()) {
    contexto.frases.push(`Memória: ${memoria} não é uma pasta; não mexi.`);
    return;
  }
  // Sem memory/ (e sem backup para retomar) não há nada a ligar: o Claude cria a pasta e a próxima execução mescla.
  if (info === null && pendentes.length === 0) return;

  const comConteudo = pendentes.length > 0 || (info !== null && readdirSync(memoria).length > 0);
  const chave = chaveDoSlug(contexto, pastaDoSlug, nomeDoSlug);
  if (chave === null) {
    if (comConteudo) avisarUmaVez(contexto, nomeDoSlug, `Memória: a memória de ${nomeDoSlug} ficou fora da pasta comum: não achei o repositório dela (sem cwd, caminho que sumiu ou fora do git).`);
    return;
  }

  const destino = join(contexto.memoriaComum, chave);
  mkdirSync(destino, { recursive: true });
  const aMesclar = [...pendentes];
  let guardada = null;
  if (info !== null) {
    guardada = nomeDoBackup(memoria, contexto.agora, existsSync);
    renameSync(memoria, guardada);
    aMesclar.push(guardada);
  }
  const feito = contexto.ligar(memoria, destino);
  if (!lstatOuNada(memoria)?.isSymbolicLink()) {
    throw new Error("a pasta memory reapareceu durante a troca; a próxima execução mescla");
  }
  contexto.frases.push(`Memória: ${feito ?? `${memoria} ligada a ${destino}`}${guardada ? ` (a pasta anterior ficou em ${guardada})` : ""}`);
  for (const backup of aMesclar) mesclarBackup(contexto, backup, destino);
}

/** Uma junção que já existe: só aponta certo se aponta para uma pasta direto dentro da memória comum. */
function conferirJuncao(contexto, memoria, pendentes) {
  const alvo = readlinkSync(memoria);
  if (!mesmoCaminho(dirname(resolve(alvo)), contexto.memoriaComum)) {
    contexto.frases.push(`Memória: ${memoria} aponta para ${alvo}, fora de ${contexto.memoriaComum}; não mexi.`);
    return;
  }
  if (!existsSync(alvo)) mkdirSync(alvo, { recursive: true });
  for (const backup of pendentes) mesclarBackup(contexto, backup, alvo);
}

function mesclarBackup(contexto, backup, destino) {
  const { conflitos, ignorados } = mesclarPastaDeMemoria(backup, destino);
  for (const conflito of conflitos) {
    contexto.frases.push(`Memória: arquivo de mesmo nome e conteúdo diferente vindo de ${backup}; os dois ficam, o que chegou em ${conflito}`);
  }
  for (const ignorado of ignorados) {
    contexto.frases.push(`Memória: ${ignorado} não é arquivo nem pasta e não foi mesclado; continua em ${backup}.`);
  }
  gravarArquivo(join(backup, MARCA_DE_MESCLADO), "");
}

/** Os backups da pasta memory deste slug cuja mescla ainda não terminou (sem a marca). */
function backupsPorMesclar(pastaDoSlug) {
  return readdirSync(pastaDoSlug, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith(PREFIXO_DO_BACKUP))
    .map((d) => join(pastaDoSlug, d.name))
    .filter((backup) => !existsSync(join(backup, MARCA_DE_MESCLADO)))
    .sort();
}

/** A chave do projeto do slug, ou null quando não dá para saber. Só chave achada fica no cache: um null não mascara outro perfil. */
function chaveDoSlug(contexto, pastaDoSlug, nomeDoSlug) {
  if (contexto.chaves.has(nomeDoSlug)) return contexto.chaves.get(nomeDoSlug);
  const cwd = cwdDoSlug(pastaDoSlug);
  const chave = (cwd === null ? null : chaveDoRepositorio(cwd)) ?? chaveDoPrincipalConhecido(contexto, nomeDoSlug);
  if (chave !== null) contexto.chaves.set(nomeDoSlug, chave);
  return chave;
}

/**
 * O Claude guarda a memória no slug do repositório principal, mas as sessões (e as transcrições) ficam nos slugs dos
 * worktrees. Quando o slug não diz o próprio repositório, vale o mapa dos principais que as transcrições de todos os
 * perfis revelam. O mapa só é montado quando algum slug precisa dele.
 */
function chaveDoPrincipalConhecido(contexto, nomeDoSlug) {
  contexto.principais ??= montarMapaDePrincipais(contexto);
  return contexto.principais.get(nomeDoSlug.toLowerCase()) ?? null;
}

/** slug do repositório principal (em minúsculas) -> chave, a partir do cwd de toda transcrição. */
function montarMapaDePrincipais(contexto) {
  const mapa = new Map();
  for (const pasta of contexto.perfis) {
    const projetos = join(pasta, "projects");
    if (!lstatOuNada(projetos)?.isDirectory()) continue; // o perfil com problema já vira aviso no laço dele
    for (const slug of readdirSync(projetos, { withFileTypes: true }).filter((d) => d.isDirectory())) {
      try {
        const cwd = cwdDoSlug(join(projetos, slug.name));
        const principal = cwd === null ? null : repositorioPrincipalDe(cwd);
        if (principal !== null) mapa.set(slugDoCaminho(principal.caminho).toLowerCase(), principal.chave);
      } catch (erro) {
        contexto.frases.push(`Memória: não consegui ler o repositório de ${slug.name}: ${erro.message}`);
      }
    }
  }
  return mapa;
}

function avisarUmaVez(contexto, nomeDoSlug, frase) {
  if (contexto.avisados.has(nomeDoSlug)) return;
  contexto.avisados.add(nomeDoSlug);
  contexto.frases.push(frase);
}
