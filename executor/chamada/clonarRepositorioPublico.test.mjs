import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDoGit } from "../worktrees/erroDoGit.mjs";
import { clonarRepositorioPublico } from "./clonarRepositorioPublico.mjs";
import { ErroDeChamada } from "./erroDeChamada.mjs";

function gitFalso(remoto) {
  const chamadas = [];
  const pastas = [];
  const git = async (argumentos, { cwd }) => {
    chamadas.push(argumentos);
    pastas.push(cwd);
    if (argumentos[0] !== "remote") return "";
    if (remoto instanceof Error) throw remoto;
    return remoto;
  };
  return { git, chamadas, pastas };
}

test("repositório público: pergunta à API sem credencial e clona do endereço limpo, sem o gerenciador de credenciais e fora do projeto", async () => {
  const { git, chamadas, pastas } = gitFalso("https://token@github.com/dono/repo.git\n");
  const pedidos = [];
  await clonarRepositorioPublico({ pasta: "/p", destino: "/trabalho/d", git, buscar: async (url, opcoes) => { pedidos.push([url, opcoes]); return { status: 200 }; } });
  assert.equal(pedidos[0][0], "https://api.github.com/repos/dono/repo");
  assert.equal(pedidos[0][1].headers, undefined);
  assert.deepEqual(chamadas[1], ["-c", "credential.helper=", "clone", "-q", "--depth", "1", "https://github.com/dono/repo.git", "/trabalho/d"]);
  assert.deepEqual(pastas, ["/p", "/trabalho"]);
});

test("qualquer coisa diferente de 200 recusa sem clonar", async () => {
  for (const buscar of [async () => ({ status: 404 }), async () => ({ status: 403 }), async () => { throw new Error("sem rede"); }]) {
    const { git, chamadas } = gitFalso("git@github.com:dono/repo.git");
    await assert.rejects(clonarRepositorioPublico({ pasta: "/p", destino: "/d", git, buscar }), ErroDeChamada);
    assert.equal(chamadas.length, 1);
  }
});

test("sem origin ou com origin de outro servidor recusa sem chamar a API", async () => {
  for (const remoto of [new ErroDoGit("sem origin"), "https://gitlab.com/dono/repo.git"]) {
    const { git } = gitFalso(remoto);
    await assert.rejects(clonarRepositorioPublico({ pasta: "/p", destino: "/d", git, buscar: () => assert.fail("não devia chamar a API") }), ErroDeChamada);
  }
});
