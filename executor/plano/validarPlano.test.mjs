import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parteParaTeste as parte, planoParaTeste as plano } from "./planoParaTeste.mjs";
import { validarPlano } from "./validarPlano.mjs";

/** Valida e confere que algum erro casa com o padrão. */
function recusa(entrada, padrao) {
  const resultado = validarPlano(entrada);
  assert.equal(resultado.valido, false, "deveria ser inválido");
  assert.equal(resultado.ondas, null);
  assert.ok(resultado.erros.some((erro) => padrao.test(erro)), `nenhum erro casa ${padrao}: ${JSON.stringify(resultado.erros)}`);
  return resultado;
}

test("o plano de exemplo é válido e tem duas ondas", async () => {
  const exemplo = JSON.parse(await readFile(new URL("./exemplo.json", import.meta.url), "utf8"));
  assert.deepEqual(validarPlano(exemplo), {
    valido: true,
    erros: [],
    ondas: [["onde-fica-o-pedido"], ["cancelar-pedido", "botao-cancelar"]],
  });
});

test("plano mínimo de uma parte é válido", () => {
  assert.deepEqual(validarPlano(plano()), { valido: true, erros: [], ondas: [["a"]] });
});

test("recusa o que não é objeto", () => {
  for (const entrada of [null, [], "x", 1]) recusa(entrada, /objeto JSON/);
});

test("recusa formato diferente do atual, sem objetivo e sem check", () => {
  recusa(plano(undefined, { formato: 2 }), /plano\.formato/);
  recusa(plano(undefined, { objetivo: " " }), /plano\.objetivo/);
  recusa(plano(undefined, { check: undefined }), /plano\.check/);
});

test("recusa plano sem partes", () => {
  recusa(plano([]), /ao menos uma parte/);
  recusa(plano(undefined, { partes: undefined }), /ao menos uma parte/);
});

test("recusa campo desconhecido no plano e na parte (erro de digitação não passa calado)", () => {
  recusa(plano(undefined, { obejtivo: "x" }), /plano\.obejtivo: campo desconhecido/);
  recusa(plano([parte("a", { dependeu: [] })]), /parte "a"\.dependeu: campo desconhecido/);
});

test("devolve todos os erros de uma vez, não só o primeiro", () => {
  const { erros } = validarPlano(plano([parte("a", { papel: "x", pronto: "" }), parte("B")], { check: "" }));
  assert.ok(erros.length >= 4, JSON.stringify(erros));
});

test("recusa id fora da forma e id repetido", () => {
  recusa(plano([parte("Dominio")]), /partes\[0\]\.id/);
  recusa(plano([parte("a b")]), /partes\[0\]\.id/);
  recusa(plano([parte("a"), parte("a", { arquivos: ["outro/"] })]), /parte "a": id repetido/);
});

test("recusa papel que não está na tabela", () => {
  recusa(plano([parte("a", { papel: "revisao" })]), /papel: "revisao" não existe/);
});

test("tarefa: exige texto e aceita até 15 linhas, não 16", () => {
  recusa(plano([parte("a", { tarefa: "" })]), /tarefa: escreva/);
  assert.equal(validarPlano(plano([parte("a", { tarefa: Array(15).fill("linha").join("\n") })])).valido, true);
  recusa(plano([parte("a", { tarefa: Array(16).fill("linha").join("\r\n") })]), /16 linhas/);
});

test("exige critério de pronto", () => {
  recusa(plano([parte("a", { pronto: undefined })]), /pronto: diga o critério/);
});

test("partida: aceita até 3 caminhos, não 4", () => {
  assert.equal(validarPlano(plano([parte("a", { partida: ["x", "y", "z"] })])).valido, true);
  recusa(plano([parte("a", { partida: ["w", "x", "y", "z"] })]), /partida: 4 caminhos/);
});

test("recusa caminho inválido ou de segredo em arquivos e em partida", () => {
  recusa(plano([parte("a", { arquivos: ["../fora/"] })]), /arquivos\[0\].*sai do repositório/);
  recusa(plano([parte("a", { partida: [".env"] })]), /partida\[0\].*segredo/);
});

test("papel que escreve tem que declarar os arquivos dele", () => {
  recusa(plano([parte("a", { arquivos: [] })]), /papel "regra" escreve/);
  recusa(plano([parte("a", { papel: "front", arquivos: undefined })]), /papel "front" escreve/);
});

test("regra e testes-de-dados exigem revisar: true; front e mecanico não", () => {
  recusa(plano([parte("a", { revisar: undefined })]), /"regra" um erro perde dados/);
  recusa(plano([parte("a", { papel: "testes-de-dados", revisar: false })]), /"testes-de-dados" um erro perde dados/);
  assert.equal(validarPlano(plano([parte("a", { papel: "front", revisar: undefined })])).valido, true);
  assert.equal(validarPlano(plano([parte("a", { papel: "mecanico", revisar: false })])).valido, true);
});

test("arquivos que não é lista gera um erro só", () => {
  const { erros } = validarPlano(plano([parte("a", { arquivos: "src/" })]));
  assert.deepEqual(erros, ['parte "a".arquivos: uma lista de caminhos']);
});

test("papel que só lê não declara arquivos nem pede revisão", () => {
  assert.equal(validarPlano(plano([parte("a", { papel: "explorar", arquivos: undefined, revisar: undefined })])).valido, true);
  recusa(plano([parte("a", { papel: "explorar", revisar: undefined })]), /só lê; tire os arquivos/);
  recusa(plano([parte("a", { papel: "explorar", arquivos: undefined, revisar: true })]), /não há diff para revisar/);
});

test("revisar só aceita booleano", () => {
  recusa(plano([parte("a", { revisar: "sim" })]), /revisar: true ou false/);
});

test("dependeDe: lista de ids, sem a própria parte e sem id que não existe", () => {
  recusa(plano([parte("a", { dependeDe: "b" })]), /dependeDe: uma lista/);
  recusa(plano([parte("a", { dependeDe: ["a"] })]), /depender de si mesma/);
  recusa(plano([parte("a", { dependeDe: ["fantasma"] })]), /não existe parte "fantasma"/);
});

test("recusa ciclo e mostra o caminho", () => {
  const ciclo = [parte("a", { dependeDe: ["b"] }), parte("b", { dependeDe: ["a"] })];
  recusa(plano(ciclo), /ciclo: a → b → a/);
});

test("recusa duas partes que podem rodar juntas tocando o mesmo arquivo", () => {
  const partes = [parte("a", { arquivos: ["src/registro.ts"] }), parte("b", { arquivos: ["src/"] })];
  recusa(plano(partes), /"a" e "b" podem rodar juntas.*src\/registro\.ts/);
});

test("recusa conflito entre partes paralelas mesmo em ondas diferentes", () => {
  // c está na onda 2, d na onda 1, mas d não espera c nem c espera d.
  const partes = [
    parte("a", { arquivos: ["src/a/"] }),
    parte("c", { arquivos: ["src/comum.ts"], dependeDe: ["a"] }),
    parte("d", { arquivos: ["src/comum.ts"] }),
  ];
  recusa(plano(partes), /"c" e "d" podem rodar juntas/);
});

test("aceita o mesmo arquivo em partes em sequência, mesmo indireta", () => {
  const partes = [
    parte("a", { arquivos: ["src/comum.ts"] }),
    parte("b", { arquivos: ["src/b/"], dependeDe: ["a"] }),
    parte("c", { arquivos: ["src/comum.ts"], dependeDe: ["b"] }),
  ];
  assert.deepEqual(validarPlano(plano(partes)).ondas, [["a"], ["b"], ["c"]]);
});
