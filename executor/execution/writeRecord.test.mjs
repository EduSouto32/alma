import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { planForTest } from "../plan/planForTest.mjs";
import { ExecutionError } from "./executionError.mjs";
import { writeRecord } from "./writeRecord.mjs";
import { RECORD_FILE, updatePartState, createExecutionRecord } from "./executionRecord.mjs";

let raiz;
before(async () => {
  raiz = await mkdtemp(path.join(tmpdir(), "soul-agents-gravar-registro-"));
});
after(() => rm(raiz, { recursive: true, force: true, maxRetries: 3 }));

const registroBase = createExecutionRecord({
  id: "20260105-030409-a1b2",
  plano: planForTest(),
  base: "main",
  inicio: "2026-01-05T03:04:09Z",
});

test("grava <pasta>/execucao.json criando a pasta quando não existe, sem deixar temporário", async () => {
  const pasta = path.join(raiz, "nova", "exec-1");
  const destino = await writeRecord(pasta, registroBase);

  assert.equal(destino, path.join(pasta, RECORD_FILE));
  assert.deepEqual(await readdir(pasta), [RECORD_FILE]);
  const lido = JSON.parse(await readFile(destino, "utf8"));
  assert.deepEqual(lido, registroBase);
});

test("substitui a gravação anterior pelo registro novo inteiro, sem deixar temporário", async () => {
  const pasta = path.join(raiz, "substituir");
  await writeRecord(pasta, registroBase);

  const atualizado = updatePartState(registroBase, {
    parte: "a",
    estado: "rodando",
    instante: "2026-01-05T03:05:00Z",
    log: "logs/a.log",
  });
  await writeRecord(pasta, atualizado);

  assert.deepEqual(await readdir(pasta), [RECORD_FILE]);
  const lido = JSON.parse(await readFile(path.join(pasta, RECORD_FILE), "utf8"));
  assert.deepEqual(lido, atualizado);
  assert.equal(lido.partes[0].estado, "rodando");
});

test("na falha da troca, o erro sobe e não sobra arquivo temporário na pasta", async () => {
  const pasta = path.join(raiz, "falha");
  await mkdir(path.join(pasta, RECORD_FILE), { recursive: true }); // pasta no lugar do arquivo faz o rename falhar

  await assert.rejects(writeRecord(pasta, registroBase));
  assert.deepEqual(await readdir(pasta), [RECORD_FILE]);
});

function erroComCodigo(codigo) {
  const erro = new Error(`erro simulado ${codigo}`);
  erro.code = codigo;
  return erro;
}

function criarFsFalso(mudancas = {}) {
  return {
    mkdir: async () => {},
    open: async () => ({
      writeFile: async () => {},
      sync: async () => {},
      close: async () => {},
    }),
    rename: async () => {},
    rm: async () => {},
    esperar: async () => {},
    ...mudancas,
  };
}

test("executa writeFile, fsync e close no temporário antes do rename", async () => {
  const eventos = [];
  const destino = await writeRecord(
    "exec-fsync",
    registroBase,
    criarFsFalso({
      mkdir: async () => { eventos.push("mkdir"); },
      open: async () => {
        eventos.push("open");
        return {
          writeFile: async () => { eventos.push("writeFile"); },
          sync: async () => { eventos.push("sync"); },
          close: async () => { eventos.push("close"); },
        };
      },
      rename: async () => { eventos.push("rename"); },
      rm: async () => { eventos.push("rm"); },
    }),
  );

  assert.equal(destino, path.join("exec-fsync", RECORD_FILE));
  assert.deepEqual(eventos, ["mkdir", "open", "writeFile", "sync", "close", "rename"]);
});

test("repete rename em EPERM, EBUSY e EACCES com espera curta até conseguir", async () => {
  const falhas = [erroComCodigo("EPERM"), erroComCodigo("EBUSY"), erroComCodigo("EACCES")];
  const esperas = [];
  const removidos = [];
  let chamadasDeRename = 0;

  const destino = await writeRecord(
    "exec-retentativa",
    registroBase,
    criarFsFalso({
      rename: async () => {
        const erro = falhas[chamadasDeRename];
        chamadasDeRename++;
        if (erro) throw erro;
      },
      esperar: async (ms) => { esperas.push(ms); },
      rm: async (caminho) => { removidos.push(caminho); },
    }),
  );

  assert.equal(destino, path.join("exec-retentativa", RECORD_FILE));
  assert.equal(chamadasDeRename, 4);
  assert.equal(esperas.length, 3);
  assert.ok(esperas.every((ms) => ms > 0));
  assert.deepEqual(removidos, []);
});

test("desiste após 5 tentativas de rename em EPERM e remove o temporário", async () => {
  const erroOriginal = erroComCodigo("EPERM");
  const esperas = [];
  const removidos = [];
  let chamadasDeRename = 0;

  await assert.rejects(
    writeRecord(
      "exec-eperm-esgotado",
      registroBase,
      criarFsFalso({
        rename: async () => {
          chamadasDeRename++;
          throw erroOriginal;
        },
        esperar: async (ms) => { esperas.push(ms); },
        rm: async (caminho, opcoes) => { removidos.push({ caminho, opcoes }); },
      }),
    ),
    (erro) => erro === erroOriginal,
  );

  assert.equal(chamadasDeRename, 5);
  assert.equal(esperas.length, 4);
  assert.equal(removidos.length, 1);
  assert.deepEqual(removidos[0].opcoes, { force: true });
});

test("não repete rename em erro que não é transitório e remove o temporário", async () => {
  const erroOriginal = erroComCodigo("EXDEV");
  const esperas = [];
  const removidos = [];
  let chamadasDeRename = 0;

  await assert.rejects(
    writeRecord(
      "exec-exdev",
      registroBase,
      criarFsFalso({
        rename: async () => {
          chamadasDeRename++;
          throw erroOriginal;
        },
        esperar: async (ms) => { esperas.push(ms); },
        rm: async (caminho) => { removidos.push(caminho); },
      }),
    ),
    (erro) => erro === erroOriginal,
  );

  assert.equal(chamadasDeRename, 1);
  assert.deepEqual(esperas, []);
  assert.equal(removidos.length, 1);
});

test("falha no rm do temporário não esconde o erro original do rename nem do fsync", async () => {
  const erroDoRename = erroComCodigo("EIO");
  await assert.rejects(
    writeRecord(
      "exec-rm-falha-rename",
      registroBase,
      criarFsFalso({
        rename: async () => { throw erroDoRename; },
        rm: async () => { throw new Error("falha no rm"); },
      }),
    ),
    (erro) => erro === erroDoRename,
  );

  const erroDoSync = erroComCodigo("EIO");
  await assert.rejects(
    writeRecord(
      "exec-rm-falha-sync",
      registroBase,
      criarFsFalso({
        open: async () => ({
          writeFile: async () => {},
          sync: async () => { throw erroDoSync; },
          close: async () => { throw new Error("falha no close"); },
        }),
        rm: async () => { throw new Error("falha no rm"); },
      }),
    ),
    (erro) => erro === erroDoSync,
  );
});

test("recusa pasta vazia ou registro que não é objeto", async () => {
  await assert.rejects(writeRecord("", registroBase), ExecutionError);
  await assert.rejects(writeRecord("   ", registroBase), ExecutionError);
  await assert.rejects(writeRecord(null, registroBase), ExecutionError);
  await assert.rejects(writeRecord(path.join(raiz, "invalido"), null), ExecutionError);
  await assert.rejects(writeRecord(path.join(raiz, "invalido"), []), ExecutionError);
});
