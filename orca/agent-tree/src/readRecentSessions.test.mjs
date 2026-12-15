import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";
import { readRecentSessions } from "./readRecentSessions.mjs";

const NOW = Date.parse("2026-12-11T20:00:00.000Z");
const temporaryFolders = [];

after(() => {
  for (const folder of temporaryFolders) {
    rmSync(folder, { recursive: true, force: true });
  }
});

function createProjectsFolder(prefix) {
  const root = mkdtempSync(join(tmpdir(), `arvore-agentes-${prefix}-`));
  temporaryFolders.push(root);
  return root;
}

function writeWithMtime(path, content, mtimeMs) {
  writeFileSync(path, content, "utf8");
  const date = new Date(mtimeMs);
  utimesSync(path, date, date);
}

function writeSession(projectsFolder, slug, sessionId, { linhas, mtimeMs }) {
  const projectFolder = join(projectsFolder, slug);
  mkdirSync(projectFolder, { recursive: true });
  const caminhoJsonl = join(projectFolder, `${sessionId}.jsonl`);
  writeWithMtime(caminhoJsonl, linhas.join("\n"), mtimeMs);
  return { pastaProjeto: projectFolder, caminhoJsonl };
}

function writeAgent(projectFolder, sessionId, baseName, { meta, linhas }) {
  const subagentsFolder = join(projectFolder, sessionId, "subagents");
  mkdirSync(subagentsFolder, { recursive: true });
  const caminhoMeta = join(subagentsFolder, `${baseName}.meta.json`);
  writeFileSync(caminhoMeta, typeof meta === "string" ? meta : JSON.stringify(meta), "utf8");
  if (linhas !== undefined) {
    const caminhoJsonl = join(subagentsFolder, `${baseName}.jsonl`);
    writeFileSync(caminhoJsonl, linhas.join("\n"), "utf8");
    return { caminhoMeta, caminhoJsonl };
  }
  return { caminhoMeta, caminhoJsonl: join(subagentsFolder, `${baseName}.jsonl`) };
}

function withOneAgent({ pastaProjeto }, sessionId) {
  writeAgent(pastaProjeto, sessionId, "agent-x", {
    meta: { agentType: "explorer", description: "d", toolUseId: `t-${sessionId}`, finished: true },
  });
}

test("a missing projects folder returns an empty list without an error", () => {
  const root = createProjectsFolder("inexistente");
  const errors = [];

  const sessions = readRecentSessions({
    pastaDosProjetos: join(root, "nao-existe"),
    agora: NOW,
    aoFalhar: (mensagem, erro) => errors.push({ mensagem, erro }),
    cache: new Map(),
  });

  assert.deepEqual(sessions, []);
  assert.deepEqual(errors, []);
});

test("extracts cwd from the first 64 KB, applies the window, sorts by most recent and ignores a session without agents", () => {
  const projectsFolder = createProjectsFolder("sem-subagentes");

  // Recent session, but with no agents: it does not enter the tree.
  writeSession(projectsFolder, "proj-d", "sessao-sem-agentes", {
    linhas: [JSON.stringify({ type: "user", cwd: "/projetos/vazio" })],
    mtimeMs: NOW - 10_000,
  });

  // Recent and large session (> 64 KB) with cwd on the 2nd line.
  const padding = JSON.stringify({ type: "assistant", texto: "x".repeat(80_000) });
  withOneAgent(writeSession(projectsFolder, "proj-a", "sessao-recente", {
    linhas: [
      JSON.stringify({ type: "file-history-snapshot", timestamp: "2026-12-11T19:59:00.000Z" }),
      JSON.stringify({ type: "user", cwd: "/home/edu/workspaces/soul-agents/painel", timestamp: "2026-12-11T19:59:01.000Z" }),
      padding,
    ],
    mtimeMs: NOW - 30_000,
  }), "sessao-recente");

  // Within the window, but idle (> 120 s).
  withOneAgent(writeSession(projectsFolder, "proj-b", "sessao-parada", {
    linhas: [JSON.stringify({ type: "user", cwd: "C:\\Projetos\\api", timestamp: "2026-12-11T18:00:00.000Z" })],
    mtimeMs: NOW - 2 * 60 * 60 * 1000,
  }), "sessao-parada");

  // Outside the 6h window: must be ignored.
  writeSession(projectsFolder, "proj-c", "sessao-antiga", {
    linhas: [JSON.stringify({ type: "user", cwd: "/projetos/antigo", timestamp: "2026-12-11T10:00:00.000Z" })],
    mtimeMs: NOW - (6 * 60 * 60 * 1000 + 1000),
  });

  const sessions = readRecentSessions({
    pastaDosProjetos: projectsFolder,
    agora: NOW,
    cache: new Map(),
  });

  assert.equal(sessions.length, 2);
  assert.deepEqual(sessions.map((s) => s.agentes.length), [1, 1]);
  const withoutAgents = sessions.map(({ agentes, ...rest }) => rest);
  assert.deepEqual(withoutAgents[0], {
    id: "sessao-recente",
    nome: "soul-agents · painel",
    titulo: "",
    cwd: "/home/edu/workspaces/soul-agents/painel",
    estado: "trabalhando",
    ultimaAtividade: NOW - 30_000,
  });
  assert.deepEqual(withoutAgents[1], {
    id: "sessao-parada",
    nome: "api",
    titulo: "",
    cwd: "C:\\Projetos\\api",
    estado: "parada",
    ultimaAtividade: NOW - 2 * 60 * 60 * 1000,
  });
});

test("respects the maximum limit, returning only the most recent sessions", () => {
  const projectsFolder = createProjectsFolder("maximo");

  withOneAgent(writeSession(projectsFolder, "proj", "s1", {
    linhas: [JSON.stringify({ cwd: "/p/s1" })],
    mtimeMs: NOW - 300_000,
  }), "s1");
  withOneAgent(writeSession(projectsFolder, "proj", "s2", {
    linhas: [JSON.stringify({ cwd: "/p/s2" })],
    mtimeMs: NOW - 100_000,
  }), "s2");
  withOneAgent(writeSession(projectsFolder, "proj", "s3", {
    linhas: [JSON.stringify({ cwd: "/p/s3" })],
    mtimeMs: NOW - 200_000,
  }), "s3");

  const sessions = readRecentSessions({
    pastaDosProjetos: projectsFolder,
    agora: NOW,
    maximo: 2,
    cache: new Map(),
  });

  assert.deepEqual(
    sessions.map((s) => s.id),
    ["s2", "s3"],
  );
});

test("reads finished, blocked, running, interrupted subagents and a meta without a jsonl, and ignores a broken JSON line", () => {
  const projectsFolder = createProjectsFolder("subagentes");

  const { pastaProjeto } = writeSession(projectsFolder, "proj-alma", "sessao-principal", {
    linhas: [JSON.stringify({ cwd: "/home/edu/workspaces/soul-agents/arvore" })],
    mtimeMs: NOW - 5_000,
  });

  writeAgent(pastaProjeto, "sessao-principal", "agent-pronto", {
    meta: {
      agentType: "implementer",
      description: "Implements module",
      toolUseId: "id-pronto",
      model: "claude-sonnet-4-6",
      spawnDepth: 1,
      finished: true,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Create the modules." }, timestamp: "2026-12-11T19:40:00.000Z" }),
      "{broken json line in the middle",
      JSON.stringify({
        type: "assistant",
        message: { content: [{ type: "tool_use", name: "Write" }, { type: "text", text: "Delivered." }] },
        timestamp: "2026-12-11T19:45:00.000Z",
      }),
    ],
  });

  writeAgent(pastaProjeto, "sessao-principal", "agent-bloqueado", {
    meta: {
      agentType: "reviewer",
      description: "Reviews contract",
      toolUseId: "id-bloqueado",
      model: "claude-sonnet-4-6",
      finished: true,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Review." }, timestamp: "2026-12-11T19:46:00.000Z" }),
      JSON.stringify({
        type: "assistant",
        message: { content: [{ type: "text", text: "STATUS: BLOQUEADO\nAmbiguous contract." }] },
        timestamp: "2026-12-11T19:47:00.000Z",
      }),
    ],
  });

  writeAgent(pastaProjeto, "sessao-principal", "agent-interrompido", {
    meta: {
      agentType: "gemini",
      description: "Reads directory",
      toolUseId: "id-interrompido",
      model: "gemini-2.5-pro",
      finished: false,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Explore." }, timestamp: "2026-12-11T19:30:00.000Z" }),
      JSON.stringify({
        type: "assistant",
        message: { content: [{ type: "text", text: "Reading..." }] },
        timestamp: "2026-12-11T19:40:00.000Z",
      }),
    ],
  });

  writeAgent(pastaProjeto, "sessao-principal", "agent-rodando", {
    meta: {
      agentType: "tester",
      description: "Writes tests",
      toolUseId: "id-rodando",
      model: "claude-haiku-4-5",
      finished: false,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Test everything." }, timestamp: "2026-12-11T19:58:00.000Z" }),
      JSON.stringify({
        type: "assistant",
        message: { content: [{ type: "text", text: "Writing..." }] },
        timestamp: "2026-12-11T19:59:30.000Z",
      }),
    ],
  });

  // Meta without a .jsonl file next to it.
  writeAgent(pastaProjeto, "sessao-principal", "agent-sem-jsonl", {
    meta: {
      agentType: "gemini",
      description: "Just started",
      toolUseId: "id-sem-jsonl",
      model: "gemini-2.5-pro",
      finished: false,
    },
  });

  const [session] = readRecentSessions({
    pastaDosProjetos: projectsFolder,
    agora: NOW,
    cache: new Map(),
  });

  assert.equal(session.agentes.length, 5);
  assert.deepEqual(
    session.agentes.map((a) => ({ id: a.id, estado: a.estado, ia: a.ia })),
    [
      { id: "id-interrompido", estado: "interrompido", ia: "gemini" },
      { id: "id-pronto", estado: "pronto", ia: "claude" },
      { id: "id-bloqueado", estado: "bloqueado", ia: "claude" },
      { id: "id-rodando", estado: "rodando", ia: "claude" },
      { id: "id-sem-jsonl", estado: "rodando", ia: "gemini" },
    ],
  );
  assert.equal(session.agentes[1].ferramentas, 1);
  assert.equal(session.agentes[4].inicio, null);
});

test("a read error or an invalid meta.json is reported explicitly without breaking the other files", () => {
  const projectsFolder = createProjectsFolder("erros");
  const errors = [];

  const { pastaProjeto } = writeSession(projectsFolder, "proj-1", "sessao-1", {
    linhas: [JSON.stringify({ cwd: "/projetos/app" })],
    mtimeMs: NOW - 10_000,
  });

  writeAgent(pastaProjeto, "sessao-1", "agent-invalido", {
    meta: "{corrupted json",
  });

  writeAgent(pastaProjeto, "sessao-1", "agent-valido", {
    meta: {
      agentType: "implementer",
      description: "Still standing",
      toolUseId: "id-ok",
      model: "claude-sonnet-4-6",
      finished: true,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Do it." }, timestamp: "2026-12-11T19:59:00.000Z" }),
      JSON.stringify({
        type: "assistant",
        message: { content: [{ type: "text", text: "Done." }] },
        timestamp: "2026-12-11T19:59:30.000Z",
      }),
    ],
  });

  const sessions = readRecentSessions({
    pastaDosProjetos: projectsFolder,
    agora: NOW,
    aoFalhar: (mensagem, erro) => errors.push({ mensagem, erro }),
    cache: new Map(),
  });

  assert.equal(errors.length, 1);
  assert.match(errors[0].mensagem, /agent-invalido\.meta\.json/);
  assert.equal(sessions.length, 1);
  assert.deepEqual(
    sessions[0].agentes.map((a) => a.id),
    ["id-ok"],
  );
});

test("a cache by mtime and size avoids re-reading what did not change and updates when the file changes", () => {
  const projectsFolder = createProjectsFolder("cache");
  const cache = new Map();

  const { pastaProjeto, caminhoJsonl } = writeSession(projectsFolder, "proj-cache", "sessao-cache", {
    linhas: [JSON.stringify({ cwd: "/projetos/original" })],
    mtimeMs: NOW - 10_000,
  });

  const { caminhoMeta, caminhoJsonl: caminhoAgenteJsonl } = writeAgent(pastaProjeto, "sessao-cache", "agent-1", {
    meta: {
      agentType: "implementer",
      description: "Initial",
      toolUseId: "id-cache",
      model: "claude-sonnet-4-6",
      finished: false,
    },
    linhas: [
      JSON.stringify({ type: "user", message: { content: "Task" }, timestamp: "2026-12-11T19:58:00.000Z" }),
    ],
  });

  const first = readRecentSessions({ pastaDosProjetos: projectsFolder, agora: NOW, cache });
  assert.equal(first[0].nome, "original");
  assert.equal(first[0].agentes[0].estado, "rodando");
  assert.ok(cache.has(caminhoJsonl));
  assert.ok(cache.has(caminhoMeta));
  assert.ok(cache.has(caminhoAgenteJsonl));

  // Replaces only the cached value keeping the same mtime+size key:
  // proves that the second call does not re-read the file from disk.
  const cwdEntry = cache.get(caminhoJsonl);
  cache.set(caminhoJsonl, { chave: cwdEntry.chave, valor: { cwd: "/projetos/do-cache", titulo: "" } });

  const second = readRecentSessions({ pastaDosProjetos: projectsFolder, agora: NOW, cache });
  assert.equal(second[0].nome, "do-cache");

  // Changing the size and mtime on disk invalidates the cache and the file is read again.
  writeWithMtime(
    caminhoJsonl,
    JSON.stringify({ cwd: "/projetos/atualizado-no-disco" }),
    NOW - 5_000,
  );
  writeWithMtime(
    caminhoMeta,
    JSON.stringify({
      agentType: "implementer",
      description: "Completed",
      toolUseId: "id-cache",
      model: "claude-sonnet-4-6",
      finished: true,
    }),
    NOW - 4_000,
  );

  const third = readRecentSessions({ pastaDosProjetos: projectsFolder, agora: NOW, cache });
  assert.equal(third[0].nome, "atualizado-no-disco");
  assert.equal(third[0].agentes[0].estado, "pronto");
});
