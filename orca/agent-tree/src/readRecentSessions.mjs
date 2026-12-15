// Reads the recent Claude Code sessions and their subagents from ~/.claude/projects.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { sessionHeader } from "./sessionHeader.mjs";
import { buildSession } from "./buildSession.mjs";
import { readSessionTips } from "./sessionTips.mjs";
import { agentSummary } from "./agentSummary.mjs";

const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const DEFAULT_MAX = 8;
const JSONL_SUFFIX = ".jsonl";
const META_SUFFIX = ".meta.json";

const defaultCache = new Map();

function reportDefaultError(message, error) {
  console.error(`[agent-tree] ${message}`, error);
}

function fileKey(stats) {
  return `${stats.mtimeMs}:${stats.size}`;
}

function readFileWithCache(cache, path, ativos, read, alreadyReadStats = null) {
  const stats = alreadyReadStats ?? statSync(path);
  const chave = fileKey(stats);
  ativos.add(path);

  const saved = cache.get(path);
  if (saved && saved.chave === chave) return saved.valor;

  const valor = read(path);
  cache.set(path, { chave, valor });
  return valor;
}

function readHeader(path) {
  return sessionHeader(readSessionTips(path));
}

function listCandidateSessions({ pastaDosProjetos, agora, janelaMs, aoFalhar }) {
  let projectFolders;
  try {
    projectFolders = readdirSync(pastaDosProjetos, { withFileTypes: true });
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return [];
    aoFalhar(`Failed to list projects folder "${pastaDosProjetos}": ${error.message}`, error);
    return [];
  }

  const candidates = [];

  for (const projectEntry of projectFolders) {
    if (!projectEntry.isDirectory()) continue;
    const pastaDoProjeto = join(pastaDosProjetos, projectEntry.name);

    let files;
    try {
      files = readdirSync(pastaDoProjeto, { withFileTypes: true });
    } catch (error) {
      if (error?.code === "ENOENT") continue;
      aoFalhar(`Failed to list project "${pastaDoProjeto}": ${error.message}`, error);
      continue;
    }

    for (const entry of files) {
      if (!entry.isFile() || !entry.name.endsWith(JSONL_SUFFIX)) continue;
      const caminhoJsonl = join(pastaDoProjeto, entry.name);

      let stats;
      try {
        stats = statSync(caminhoJsonl);
      } catch (error) {
        if (error?.code === "ENOENT") continue;
        aoFalhar(`Failed to read metadata of "${caminhoJsonl}": ${error.message}`, error);
        continue;
      }

      const ultimaAtividade = Math.round(stats.mtimeMs);
      if (agora - ultimaAtividade > janelaMs) continue;

      candidates.push({
        id: entry.name.slice(0, -JSONL_SUFFIX.length),
        pastaDoProjeto,
        caminhoJsonl,
        stats,
        ultimaAtividade,
      });
    }
  }

  candidates.sort((a, b) => b.ultimaAtividade - a.ultimaAtividade);
  return candidates;
}

function readAgentMeta({ caminhoMeta, cache, ativos, aoFalhar }) {
  try {
    const meta = readFileWithCache(cache, caminhoMeta, ativos, (path) =>
      JSON.parse(readFileSync(path, "utf8")),
    );
    if (!meta || typeof meta !== "object" || Array.isArray(meta)) {
      throw new Error("meta.json content is not an object");
    }
    return meta;
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    aoFalhar(`Failed to read agent metadata "${caminhoMeta}": ${error.message}`, error);
    return null;
  }
}

function readAgentTranscript({ caminhoJsonl, cache, ativos, aoFalhar }) {
  try {
    return readFileWithCache(cache, caminhoJsonl, ativos, (path) => readFileSync(path, "utf8"));
  } catch (error) {
    if (error?.code === "ENOENT") return "";
    aoFalhar(`Failed to read agent transcript "${caminhoJsonl}": ${error.message}`, error);
    return "";
  }
}

function readSessionAgents({ pastaDoProjeto, sessionId, agora, cache, ativos, aoFalhar }) {
  const subagentsFolder = join(pastaDoProjeto, sessionId, "subagents");

  let entries;
  try {
    entries = readdirSync(subagentsFolder, { withFileTypes: true });
  } catch (error) {
    if (error?.code === "ENOENT" || error?.code === "ENOTDIR") return [];
    aoFalhar(`Failed to list subagents in "${subagentsFolder}": ${error.message}`, error);
    return [];
  }

  const agents = [];

  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(META_SUFFIX)) continue;

    const caminhoMeta = join(subagentsFolder, entry.name);
    const meta = readAgentMeta({ caminhoMeta, cache, ativos, aoFalhar });
    if (!meta) continue;

    const baseName = entry.name.slice(0, -META_SUFFIX.length);
    const caminhoJsonl = join(subagentsFolder, `${baseName}${JSONL_SUFFIX}`);
    const linhas = readAgentTranscript({ caminhoJsonl, cache, ativos, aoFalhar });

    agents.push(agentSummary({ meta, linhas, agora }));
  }

  return agents;
}

/**
 * Reads the sessions that opened at least one agent and whose `.jsonl` changed within the window, most recent first, up to `maximo`.
 * Keeps a per-file cache (mtime + size) to avoid unnecessary re-reads.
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
export function readRecentSessions({
  pastaDosProjetos,
  agora = Date.now(),
  janelaMs = SIX_HOURS_MS,
  maximo = DEFAULT_MAX,
  aoFalhar = reportDefaultError,
  cache = defaultCache,
}) {
  const limit = Math.max(0, maximo);
  if (limit === 0 || !pastaDosProjetos) return [];

  const ativos = new Set();
  const candidates = listCandidateSessions({ pastaDosProjetos, agora, janelaMs, aoFalhar });

  const sessions = candidates.map((candidate) => {
    let header = { cwd: null, titulo: "" };
    try {
      header = readFileWithCache(cache, candidate.caminhoJsonl, ativos, readHeader, candidate.stats);
    } catch (error) {
      if (error?.code !== "ENOENT") {
        aoFalhar(`Failed to read session header "${candidate.caminhoJsonl}": ${error.message}`, error);
      }
    }

    const agentes = readSessionAgents({
      pastaDoProjeto: candidate.pastaDoProjeto,
      sessionId: candidate.id,
      agora,
      cache,
      ativos,
      aoFalhar,
    });

    return buildSession({
      id: candidate.id,
      cwd: header.cwd,
      titulo: header.titulo,
      ultimaAtividade: candidate.ultimaAtividade,
      agentes,
      agora,
    });
  });

  const withAgents = sessions.filter((session) => session.agentes.length > 0).slice(0, limit);

  for (const path of cache.keys()) {
    if (!ativos.has(path)) cache.delete(path);
  }

  return withAgents;
}
