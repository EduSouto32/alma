import assert from "node:assert/strict";
import { test } from "node:test";
import { secretInTask } from "./secretInTask.mjs";

// montados em pedaços para o próprio repositório não parecer ter um segredo
const exemplos = {
  "chave privada": `-----BEGIN RSA ${"PRIVATE KEY"}-----`,
  "token do GitHub": `ghp_${"a".repeat(36)}`,
  "chave da AWS": `AKIA${"A1".repeat(8)}`,
  "chave do Google": `AIza${"b".repeat(35)}`,
  "chave de API (sk-, sk_live_, rk_live_)": `sk_live_${"c".repeat(24)}`,
  "token do Slack": `xoxb-${"1".repeat(12)}`,
  "token JWT": `eyJ${"d".repeat(12)}.eyJ${"e".repeat(12)}.${"f".repeat(12)}`,
  "senha numa URL ou texto de conexão": `Host=x;Password=${"g".repeat(8)};`,
};

for (const [tipo, texto] of Object.entries(exemplos)) {
  test(`reconhece ${tipo} e devolve só o tipo`, () => assert.equal(secretInTask(`veja: ${texto}`), tipo));
}

test("senha literal no código conta", () => {
  assert.equal(secretInTask(`var senha = "${"i".repeat(8)}";`), "senha escrita no código");
});

test("senha dentro de uma URL também conta", () => {
  assert.equal(secretInTask(`postgres://app:${"h".repeat(8)}@db/x`), "senha numa URL ou texto de conexão");
});

test("falar de senha, chave ou URL comum não é segredo", () => {
  for (const texto of [
    "Onde a senha do usuário é validada? Veja password no formulário.",
    "o campo senha = {valor} e password=$SENHA no exemplo",
    "por que senha = txtSenha.Text; falha e password = request.password; não?",
    "rode com pwd=/home/x",
    "leia https://github.com/dono/repo e http://localhost:3000/x",
    "a tarefa task-do-implementer usa o prefixo sk- e a pasta C:/Projetos",
  ]) assert.equal(secretInTask(texto), null, texto);
});
