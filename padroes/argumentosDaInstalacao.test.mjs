import assert from "node:assert/strict";
import { test } from "node:test";
import { lerArgumentos } from "./argumentosDaInstalacao.mjs";

test("sem argumentos: instala tudo, sem pasta de projetos", () => {
  assert.deepEqual(lerArgumentos([]), { semOrbit: false, projetos: null });
});

test("lê --sem-orbit e --projetos com a pasta, em qualquer ordem", () => {
  assert.deepEqual(lerArgumentos(["--projetos", "C:\Projetos", "--sem-orbit"]), { semOrbit: true, projetos: "C:\Projetos" });
});

test("--projetos sem a pasta, ou seguido de outra opção, é erro", () => {
  assert.throws(() => lerArgumentos(["--projetos"]), /precisa da pasta/);
  assert.throws(() => lerArgumentos(["--projetos", "--sem-orbit"]), /precisa da pasta/);
});

test("uma opção desconhecida (um erro de digitação) é erro, em vez de ser ignorada", () => {
  assert.throws(() => lerArgumentos(["--sem-orbt"]), /não conheço --sem-orbt/);
});
