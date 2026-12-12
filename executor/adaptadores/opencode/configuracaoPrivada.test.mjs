import assert from "node:assert/strict";
import { test } from "node:test";
import { CONFIGURACAO_PRIVADA, MODELO_PRIVADO } from "./configuracaoPrivada.mjs";

test("o modelo privado é o do provedor que não guarda os dados", () => {
  assert.equal(MODELO_PRIVADO, "opencode/deepseek-v4.1-flash-free");
});

test("a leitura nega cada tipo de arquivo de segredo, e só eles", () => {
  const negados = Object.entries(CONFIGURACAO_PRIVADA.permission.read).filter(([, regra]) => regra === "deny").map(([padrao]) => padrao);
  assert.deepEqual(negados, [
    "*.env", "*.env.*", "**/.env", "**/.env.*", "*.local", "*.pem", "*.key", "*.pfx", "*.p12", "**/appsettings.*.json", "**/secrets*",
  ]);
});

test("nega escrita, terminal, busca, web e leitura de segredos", () => {
  assert.equal(CONFIGURACAO_PRIVADA.share, "disabled");
  assert.equal(CONFIGURACAO_PRIVADA.permission.edit, "deny");
  assert.equal(CONFIGURACAO_PRIVADA.permission.bash, "deny");
  assert.equal(CONFIGURACAO_PRIVADA.permission.grep, "deny");
  assert.equal(CONFIGURACAO_PRIVADA.permission.webfetch, "deny");
  assert.equal(CONFIGURACAO_PRIVADA.permission.websearch, "deny");
  assert.equal(CONFIGURACAO_PRIVADA.permission.external_directory, "deny");
  assert.equal(CONFIGURACAO_PRIVADA.permission.read["*"], "allow");
  assert.equal(CONFIGURACAO_PRIVADA.permission.read["*.env"], "deny");
  assert.equal(CONFIGURACAO_PRIVADA.permission.read["*.key"], "deny");
});
