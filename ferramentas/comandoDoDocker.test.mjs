import assert from "node:assert/strict";
import { test } from "node:test";
import { argumentosDoDocker } from "./comandoDoDocker.mjs";

const FASE = {
  nome: "alma-testes-1",
  imagem: "node:24",
  volume: "alma-testes-1-codigo",
  pastaDeTrabalho: "frontend",
  comando: ["npm", "test"],
  rede: false,
  ambiente: { CI: "1" },
  caches: { npm: "/cache/npm" },
};

const valorDe = (argumentos, opcao) => argumentos[argumentos.indexOf(opcao) + 1];

test("a fase de teste roda sem rede, sem privilégios e só com os volumes do código e do cache", () => {
  const argumentos = argumentosDoDocker(FASE);
  assert.equal(valorDe(argumentos, "--network"), "none");
  assert.equal(valorDe(argumentos, "--cap-drop"), "ALL");
  assert.equal(valorDe(argumentos, "--security-opt"), "no-new-privileges");
  const montagens = argumentos.filter((_, i) => argumentos[i - 1] === "--mount");
  assert.deepEqual(montagens, ["type=volume,src=alma-testes-1-codigo,dst=/src", "type=volume,src=alma-testes-npm,dst=/cache/npm"]);
});

test("só vai para o container o ambiente da receita", () => {
  const argumentos = argumentosDoDocker(FASE);
  assert.deepEqual(argumentos.filter((_, i) => argumentos[i - 1] === "--env"), ["CI=1"]);
  assert.ok(!argumentos.includes("--env-file"));
});

test("o preparo tem rede", () => {
  assert.equal(valorDe(argumentosDoDocker({ ...FASE, rede: true }), "--network"), "bridge");
});

test("o comando vai como argumentos separados, depois da imagem, sem shell", () => {
  const argumentos = argumentosDoDocker({ ...FASE, comando: ["node", "--test", "a; rm -rf /"] });
  assert.deepEqual(argumentos.slice(-4), ["node:24", "node", "--test", "a; rm -rf /"]);
});

test("pasta de trabalho na raiz do projeto vira /src", () => {
  assert.equal(valorDe(argumentosDoDocker({ ...FASE, pastaDeTrabalho: "." }), "--workdir"), "/src");
  assert.equal(valorDe(argumentosDoDocker({ ...FASE, pastaDeTrabalho: "" }), "--workdir"), "/src");
});
