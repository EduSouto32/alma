import assert from "node:assert/strict";
import { test } from "node:test";
import { secretInTask } from "./secretInTask.mjs";

// assembled in pieces so the repository itself does not look like it holds a secret
const examples = {
  "private key": `-----BEGIN RSA ${"PRIVATE KEY"}-----`,
  "GitHub token": `ghp_${"a".repeat(36)}`,
  "AWS key": `AKIA${"A1".repeat(8)}`,
  "Google key": `AIza${"b".repeat(35)}`,
  "API key (sk-, sk_live_, rk_live_)": `sk_live_${"c".repeat(24)}`,
  "Slack token": `xoxb-${"1".repeat(12)}`,
  "JWT token": `eyJ${"d".repeat(12)}.eyJ${"e".repeat(12)}.${"f".repeat(12)}`,
  "password in a URL or connection string": `Host=x;Password=${"g".repeat(8)};`,
};

for (const [type, text] of Object.entries(examples)) {
  test(`recognizes ${type} and returns only the type`, () => assert.equal(secretInTask(`veja: ${text}`), type));
}

test("a literal password in code counts", () => {
  assert.equal(secretInTask(`var senha = "${"i".repeat(8)}";`), "password written in code");
});

test("a password inside a URL also counts", () => {
  assert.equal(secretInTask(`postgres://app:${"h".repeat(8)}@db/x`), "password in a URL or connection string");
});

test("talking about passwords, keys or an ordinary URL is not a secret", () => {
  for (const text of [
    "Onde a senha do usuário é validada? Veja password no formulário.",
    "o campo senha = {valor} e password=$SENHA no exemplo",
    "por que senha = txtSenha.Text; falha e password = request.password; não?",
    "rode com pwd=/home/x",
    "leia https://github.com/dono/repo e http://localhost:3000/x",
    "a tarefa task-do-implementer usa o prefixo sk- e a pasta C:/Projetos",
  ]) assert.equal(secretInTask(text), null, text);
});
