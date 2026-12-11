// Lê as sessões recentes do Claude Code e seus subagentes a partir de ~/.claude/projects.
import { closeSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { join } from "node:path";
import { montarSessao } from "./montarSessao.mjs";
import { resumoDoAgente } from "./resumoDoAgente.mjs";

const SEIS_HORAS_MS = 6 * 60 * 60 * 1000;
const MAXIMO_PADRAO = 8;
const LIMITE_LEITURA_CWD_BYTES = 64 * 1024;
const SUFIXO_JSONL = ".jsonl";
const SUFIXO_META = ".meta.json";

const cachePadrao = new Map();

function reportarErroPadrao(mensagem, erro) {
  console.error(`[arvore-de-agentes] ${mensagem}`, erro);
}

function chaveDoArquivo(stats) {
  return `${stats.mtimeMs}:${stats.size}`;
}

function lerArquivoComCache(cache, caminho, ativos, ler, statsJaLidos = null) {
  const stats = statsJaLidos ?? statSync(caminho);
  const chave = chaveDoArquivo(stats);
  ativos.add(caminho);

  const salvo = cache.get(caminho);
  if (salvo && salvo.chave === chave) return salvo.valor;

  const valor = ler(caminho);
  cache.set(caminho, { chave, valor });
  return valor;
}

function lerCwdDoInicio(caminho) {
  const fd = openSync(caminho, "r");
  try {
    const buffer = Buffer.allocUnsafe(LIMITE_LEITURA_CWD_BYTES);
    const bytesLidos = readSync(fd, buffer, 0, LIMITE_LEITURA_CWD_BYTES, 0);
    const trecho = buffer.toString("utf8", 0, bytesLidos);

    for (const linhaBruta of trecho.split(/\r?\n/)) {
      const linha = linhaBruta.trim();
      if (!linha) continue;

      let evento;
      try {
        evento = JSON.parse(linha);
      } catch {
        // Linha truncada no corte de 64 KB ou malformada é ignorada.
        continue;
      }

      if (evento && typeof evento.cwd === "string" && evento.cwd.trim()) {
        return evento.cwd;
      }
    }

    return null;
  } finally {
    closeSync(fd);
  }
}

function listarSessoesCandidatas({ pastaDosProjetos, agora, janelaMs, aoFalhar }) {
  let pastasDeProjetos;
  try {
    pastasDeProjetos = readdirSync(pastaDosProjetos, { withFileTypes: true });
  } catch (erro) {
    if (erro?.code === "ENOENT" || erro?.code === "ENOTDIR") return [];
    aoFalhar(`Falha ao listar pasta de projetos "${pastaDosProjetos}": ${erro.message}`, erro);
    return [];
  }

  const candidatas = [];

  for (const entradaProjeto of pastasDeProjetos) {
    if (!entradaProjeto.isDirectory()) continue;
    const pastaDoProjeto = join(pastaDosProjetos, entradaProjeto.name);

    let arquivos;
    try {
      arquivos = readdirSync(pastaDoProjeto, { withFileTypes: true });
    } catch (erro) {
      if (erro?.code === "ENOENT") continue;
      aoFalhar(`Falha ao listar projeto "${pastaDoProjeto}": ${erro.message}`, erro);
      continue;
    }

    for (const entrada of arquivos) {
      if (!entrada.isFile() || !entrada.name.endsWith(SUFIXO_JSONL)) continue;
      const caminhoJsonl = join(pastaDoProjeto, entrada.name);

      let stats;
      try {
        stats = statSync(caminhoJsonl);
      } catch (erro) {
        if (erro?.code === "ENOENT") continue;
        aoFalhar(`Falha ao ler metadados de "${caminhoJsonl}": ${erro.message}`, erro);
        continue;
      }

      const ultimaAtividade = Math.round(stats.mtimeMs);
      if (agora - ultimaAtividade > janelaMs) continue;

      candidatas.push({
        id: entrada.name.slice(0, -SUFIXO_JSONL.length),
        pastaDoProjeto,
        caminhoJsonl,
        stats,
        ultimaAtividade,
      });
    }
  }

  candidatas.sort((a, b) => b.ultimaAtividade - a.ultimaAtividade);
  return candidatas;
}

function lerMetaDoAgente({ caminhoMeta, cache, ativos, aoFalhar }) {
  try {
    const meta = lerArquivoComCache(cache, caminhoMeta, ativos, (caminho) =>
      JSON.parse(readFileSync(caminho, "utf8")),
    );
    if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
      throw new Error("conteúdo do meta.json não é um objeto");
    }
    return meta;
  } catch (erro) {
    if (erro?.code === "ENOENT") return null;
    aoFalhar(`Falha ao ler metadados do agente "${caminhoMeta}": ${erro.message}`, erro);
    return null;
  }
}

function lerTranscricaoDoAgente({ caminhoJsonl, cache, ativos, aoFalhar }) {
  try {
    return lerArquivoComCache(cache, caminhoJsonl, ativos, (caminho) => readFileSync(caminho, "utf8"));
  } catch (erro) {
    if (erro?.code === "ENOENT") return "";
    aoFalhar(`Falha ao ler transcrição do agente "${caminhoJsonl}": ${erro.message}`, erro);
    return "";
  }
}

function lerAgentesDaSessao({ pastaDoProjeto, sessionId, agora, cache, ativos, aoFalhar }) {
  const pastaSubagentes = join(pastaDoProjeto, sessionId, "subagents");

  let entradas;
  try {
    entradas = readdirSync(pastaSubagentes, { withFileTypes: true });
  } catch (erro) {
    if (erro?.code === "ENOENT" || erro?.code === "ENOTDIR") return [];
    aoFalhar(`Falha ao listar subagentes em "${pastaSubagentes}": ${erro.message}`, erro);
    return [];
  }

  const agentes = [];

  for (const entrada of entradas) {
    if (!entrada.isFile() || !entrada.name.endsWith(SUFIXO_META)) continue;

    const caminhoMeta = join(pastaSubagentes, entrada.name);
    const meta = lerMetaDoAgente({ caminhoMeta, cache, ativos, aoFalhar });
    if (!meta) continue;

    const nomeBase = entrada.name.slice(0, -SUFIXO_META.length);
    const caminhoJsonl = join(pastaSubagentes, `${nomeBase}${SUFIXO_JSONL}`);
    const linhas = lerTranscricaoDoAgente({ caminhoJsonl, cache, ativos, aoFalhar });

    agentes.push(resumoDoAgente({ meta, linhas, agora }));
  }

  return agentes;
}

/**
 * Lê as sessões que abriram ao menos um agente e cujo `.jsonl` mudou dentro da janela, mais recentes primeiro, até `maximo`.
 * Mantém cache por arquivo (mtime + tamanho) para evitar releituras desnecessárias.
 *
 * @param {{
 *   pastaDosProjetos: string,
 *   agora?: number,
 *   janelaMs?: number,
 *   maximo?: number,
 *   aoFalhar?: (mensagem: string, erro: unknown) => void,
 *   cache?: Map<string, { chave: string, valor: unknown }>,
 * }} opcoes
 */
export function lerSessoesRecentes({
  pastaDosProjetos,
  agora = Date.now(),
  janelaMs = SEIS_HORAS_MS,
  maximo = MAXIMO_PADRAO,
  aoFalhar = reportarErroPadrao,
  cache = cachePadrao,
}) {
  const limite = Math.max(0, maximo);
  if (limite === 0 || !pastaDosProjetos) return [];

  const ativos = new Set();
  const candidatas = listarSessoesCandidatas({ pastaDosProjetos, agora, janelaMs, aoFalhar });

  const sessoes = candidatas.map((candidata) => {
    let cwd = null;
    try {
      cwd = lerArquivoComCache(cache, candidata.caminhoJsonl, ativos, lerCwdDoInicio, candidata.stats);
    } catch (erro) {
      if (erro?.code !== "ENOENT") {
        aoFalhar(`Falha ao ler cwd da sessão "${candidata.caminhoJsonl}": ${erro.message}`, erro);
      }
    }

    const agentes = lerAgentesDaSessao({
      pastaDoProjeto: candidata.pastaDoProjeto,
      sessionId: candidata.id,
      agora,
      cache,
      ativos,
      aoFalhar,
    });

    return montarSessao({
      id: candidata.id,
      cwd,
      ultimaAtividade: candidata.ultimaAtividade,
      agentes,
      agora,
    });
  });

  const comAgentes = sessoes.filter((sessao) => sessao.agentes.length > 0).slice(0, limite);

  for (const caminho of cache.keys()) {
    if (!ativos.has(caminho)) cache.delete(caminho);
  }

  return comAgentes;
}
