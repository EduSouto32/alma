import assert from "node:assert/strict";
import { test } from "node:test";
import { ErroDeReceita, receitaDeTeste } from "./receitaDeTeste.mjs";

const leitor = (arquivos) => (nome) => arquivos[nome] ?? null;
const receita = (arquivos, filtro) => receitaDeTeste({ arquivos: Object.keys(arquivos), ler: leitor(arquivos), filtro });

test("Go: a imagem segue a versão do go.mod e o teste roda tudo", () => {
  const r = receita({ "go.mod": "module x\n\ngo 1.27.4\n" });
  assert.equal(r.imagem, "golang:1.27.4");
  assert.deepEqual(r.preparo, ["go", "mod", "download"]);
  assert.deepEqual(r.teste, ["go", "test", "./..."]);
  assert.equal(r.ambiente.GOTOOLCHAIN, "local");
});

test("Go: a linha toolchain vale mais que a linha go", () => {
  assert.equal(receita({ "go.mod": "go 1.26\ntoolchain go1.27.1\n" }).imagem, "golang:1.27.1");
});

test("Go: o filtro troca os pacotes", () => {
  assert.deepEqual(receita({ "go.mod": "go 1.27\n" }, ["./internal/x/..."]).teste, ["go", "test", "./internal/x/..."]);
});

test("Go: go.mod sem versão é erro de receita", () => {
  assert.throws(() => receita({ "go.mod": "module x\n" }), ErroDeReceita);
});

const GLOBAL_MTP = JSON.stringify({ sdk: { version: "10.0.401" }, test: { runner: "Microsoft.Testing.Platform" } });

test(".NET com a plataforma nova: solução inteira, sem restore no teste", () => {
  const r = receita({ "App.slnx": "", "global.json": GLOBAL_MTP });
  assert.equal(r.imagem, "mcr.microsoft.com/dotnet/sdk:10.0");
  assert.deepEqual(r.preparo, ["dotnet", "restore", "App.slnx"]);
  assert.deepEqual(r.teste, ["dotnet", "test", "--solution", "App.slnx", "--no-restore"]);
});

test(".NET com a plataforma nova: o filtro é um projeto de teste, e só ele é restaurado", () => {
  const r = receita({ "App.slnx": "", "global.json": GLOBAL_MTP }, ["tests/A.Tests"]);
  assert.deepEqual(r.preparo, ["dotnet", "restore", "tests/A.Tests"]);
  assert.deepEqual(r.teste, ["dotnet", "test", "--project", "tests/A.Tests", "--no-restore"]);
});

test(".NET com mais de um projeto no filtro é erro de receita", () => {
  assert.throws(() => receita({ "App.slnx": "", "global.json": GLOBAL_MTP }, ["a", "b"]), ErroDeReceita);
});

test(".NET clássico sem global.json: versão do TargetFramework", () => {
  const r = receita({ "A.csproj": "<TargetFramework>net9.0</TargetFramework>" });
  assert.equal(r.imagem, "mcr.microsoft.com/dotnet/sdk:9.0");
  assert.deepEqual(r.teste, ["dotnet", "test", "A.csproj", "--no-restore"]);
});

test(".NET sem versão nenhuma é erro de receita", () => {
  assert.throws(() => receita({ "A.sln": "" }), ErroDeReceita);
});

test("Node: versão do engines, npm ci sem scripts quando há lockfile", () => {
  const r = receita({ "package.json": JSON.stringify({ scripts: { test: "vitest run" }, engines: { node: ">=24" } }), "package-lock.json": "{}" });
  assert.equal(r.imagem, "node:24");
  assert.deepEqual(r.preparo, ["npm", "ci", "--ignore-scripts"]);
  assert.deepEqual(r.teste, ["npm", "test"]);
});

test("Node: .nvmrc vale mais que engines; sem lockfile, npm install sem scripts", () => {
  const r = receita({ "package.json": JSON.stringify({ scripts: { test: "jest" }, engines: { node: "24" } }), ".nvmrc": "v22.11.0" });
  assert.equal(r.imagem, "node:22");
  assert.deepEqual(r.preparo, ["npm", "install", "--ignore-scripts"]);
});

test("Node: com node --test, o filtro são os arquivos", () => {
  const r = receita({ "package.json": JSON.stringify({ scripts: { test: 'node --test "src/**/*.test.ts"' } }) }, ["src/a.test.ts"]);
  assert.deepEqual(r.teste, ["node", "--test", "src/a.test.ts"]);
  assert.equal(r.imagem, "node:24");
});

test("Node: com outro executor, o filtro vai depois do --", () => {
  const r = receita({ "package.json": JSON.stringify({ scripts: { test: "vitest run" } }) }, ["a.test.ts"]);
  assert.deepEqual(r.teste, ["npm", "test", "--", "a.test.ts"]);
});

test("Node sem script de teste é erro de receita", () => {
  assert.throws(() => receita({ "package.json": "{}" }), ErroDeReceita);
});

test("pasta sem pilha conhecida é erro de receita", () => {
  assert.throws(() => receita({ "README.md": "" }), ErroDeReceita);
});

test("Go vem antes de Node quando a pasta tem os dois", () => {
  assert.equal(receita({ "go.mod": "go 1.27\n", "package.json": "{}" }).pilha, "go");
});
