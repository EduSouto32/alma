import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { planoParaTeste } from "../plano/planoParaTeste.mjs";
import { ErroDeExecucao } from "./erroDeExecucao.mjs";
import { gravarRegistro } from "./gravarRegistro.mjs";
import { ARQUIVO_DO_REGISTRO, atualizarEstadoDaParte, criarRegistroDaExecucao } from "./registroDaExecucao.mjs";

let raiz;
before(async () => {
  raiz = await mkdtemp(path.join(tmpdir(), "alma-gravar-registro-"));
});
after(() => rm(raiz, { recursive: true, force: true, maxRetries: 3 }));

const registroBase = criarRegistroDaExecucao({
  id: "20260105-030409-a1b2",
  plano: planoParaTeste(),
  base: "main",
  inicio: "2026-01-05T03:04:09Z",
});

test("grava <pasta>/execucao.json criando a pasta quando não existe, sem deixar temporário", async () => {
  const pasta = path.join(raiz, "nova", "exec-1");
  const destino = await gravarRegistro(pasta, registroBase);

  assert.equal(destino, path.join(pasta, ARQUIVO_DO_REGISTRO));
  assert.deepEqual(await readdir(pasta), [ARQUIVO_DO_REGISTRO]);
  const lido = JSON.parse(await readFile(destino, "utf8"));
  assert.deepEqual(lido, registroBase);
});

test("substitui a gravação anterior pelo registro novo inteiro, sem deixar temporário", async () => {
  const pasta = path.join(raiz, "substituir");
  await gravarRegistro(pasta, registroBase);

  const atualizado = atualizarEstadoDaParte(registroBase, {
    parte: "a",
    estado: "rodando",
    instante: "2026-01-05T03:05:00Z",
    log: "logs/a.log",
  });
  await gravarRegistro(pasta, atualizado);

  assert.deepEqual(await readdir(pasta), [ARQUIVO_DO_REGISTRO]);
  const lido = JSON.parse(await readFile(path.join(pasta, ARQUIVO_DO_REGISTRO), "utf8"));
  assert.deepEqual(lido, atualizado);
  assert.equal(lido.partes[0].estado, "rodando");
});

test("na falha da troca, o erro sobe e não sobra arquivo temporário na pasta", async () => {
  const pasta = path.join(raiz, "falha");
  await mkdir(path.join(pasta, ARQUIVO_DO_REGISTRO), { recursive: true }); // pasta no lugar do arquivo faz o rename falhar

  await assert.rejects(gravarRegistro(pasta, registroBase));
  assert.deepEqual(await readdir(pasta), [ARQUIVO_DO_REGISTRO]);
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
  const destino = await gravarRegistro(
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

  assert.equal(destino, path.join("exec-fsync", ARQUIVO_DO_REGISTRO));
  assert.deepEqual(eventos, ["mkdir", "open", "writeFile", "sync", "close", "rename"]);
});

test("repete rename em EPERM, EBUSY e EACCES com espera curta até conseguir", async () => {
  const falhas = [erroComCodigo("EPERM"), erroComCodigo("EBUSY"), erroComCodigo("EACCES")];
  const esperas = [];
  const removidos = [];
  let chamadasDeRename = 0;

  const destino = await gravarRegistro(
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

  assert.equal(destino, path.join("exec-retentativa", ARQUIVO_DO_REGISTRO));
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
    gravarRegistro(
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
    gravarRegistro(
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
    gravarRegistro(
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
    gravarRegistro(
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
  await assert.rejects(gravarRegistro("", registroBase), ErroDeExecucao);
  await assert.rejects(gravarRegistro("   ", registroBase), ErroDeExecucao);
  await assert.rejects(gravarRegistro(null, registroBase), ErroDeExecucao);
  await assert.rejects(gravarRegistro(path.join(raiz, "invalido"), null), ErroDeExecucao);
  await assert.rejects(gravarRegistro(path.join(raiz, "invalido"), []), ErroDeExecucao);
});
