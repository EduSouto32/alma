import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { ErroDoGit } from "./erroDoGit.mjs";
import { executarGit } from "./executarGit.mjs";
import { criarRepositorioParaTeste } from "./repositorioParaTeste.mjs";

const VARIAVEIS = ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE", "GIT_COMMON_DIR", "GIT_OBJECT_DIRECTORY", "GIT_PREFIX", "GIT_ALTERNATE_OBJECT_DIRECTORIES"];

async function comRepositorio(corpo) {
  const repo = await criarRepositorioParaTeste();
  try {
    await corpo(repo);
  } finally {
    await repo.limpar();
  }
}

test("devolve a saída padrão e, no erro, sobe com o comando, a pasta e o stderr", () =>
  comRepositorio(async (repo) => {
    assert.equal((await executarGit(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: repo.raiz })).trim(), "main");
    await assert.rejects(
      executarGit(["rev-parse", "--verify", "refs/heads/nao-existe"], { cwd: repo.raiz }),
      (erro) => erro instanceof ErroDoGit && erro.message.includes("git rev-parse --verify refs/heads/nao-existe") && erro.message.includes(repo.raiz) && /fatal|Needed a single revision/i.test(erro.message),
    );
  }));

test("argumento com metacaracteres de shell não executa nada: nenhum arquivo é criado", () =>
  comRepositorio(async (repo) => {
    const marca = "marca-do-shell";
    for (const argumento of [`x; mkdir ${marca}`, `x && mkdir ${marca}`, `x > ${marca}`, `$(mkdir ${marca})`]) {
      await assert.rejects(executarGit(["rev-parse", "--verify", argumento], { cwd: repo.raiz }), ErroDoGit);
    }
    assert.equal(existsSync(path.join(repo.raiz, marca)), false);
    assert.equal(existsSync(path.join(process.cwd(), marca)), false);
  }));

test("ignora as variáveis GIT_* que redirecionam o git, herdadas do ambiente", () =>
  comRepositorio(async (repo) => {
    const antes = { ...process.env };
    for (const nome of VARIAVEIS) process.env[nome] = path.join(repo.raiz, "nao-existe");
    try {
      assert.equal((await executarGit(["rev-parse", "--abbrev-ref", "HEAD"], { cwd: repo.raiz })).trim(), "main");
    } finally {
      for (const nome of VARIAVEIS) {
        if (antes[nome] === undefined) delete process.env[nome];
        else process.env[nome] = antes[nome];
      }
    }
  }));

test("estoura o prazo e sobe como ErroDoGit", () =>
  comRepositorio(async (repo) => {
    await assert.rejects(
      executarGit(["cat-file", "--batch"], { cwd: repo.raiz, prazoEmMs: 200 }),
      (erro) => erro instanceof ErroDoGit && erro.cause?.killed === true,
    );
  }));
