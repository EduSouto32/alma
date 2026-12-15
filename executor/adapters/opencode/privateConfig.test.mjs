import assert from "node:assert/strict";
import { test } from "node:test";
import { PRIVATE_CONFIG, PRIVATE_MODEL } from "./privateConfig.mjs";

test("o modelo privado é o do provedor que não guarda os dados", () => {
  assert.equal(PRIVATE_MODEL, "opencode/deepseek-v4.1-flash-free");
});

test("a leitura nega cada tipo de arquivo de segredo, e só eles", () => {
  const negados = Object.entries(PRIVATE_CONFIG.permission.read).filter(([, regra]) => regra === "deny").map(([padrao]) => padrao);
  assert.deepEqual(negados, [
    "*.env", "*.env.*", "**/.env", "**/.env.*", "*.local", "*.pem", "*.key", "*.pfx", "*.p12", "**/appsettings.*.json", "**/secrets*",
  ]);
});

test("nega escrita, terminal, busca, web e leitura de segredos", () => {
  assert.equal(PRIVATE_CONFIG.share, "disabled");
  assert.equal(PRIVATE_CONFIG.permission.edit, "deny");
  assert.equal(PRIVATE_CONFIG.permission.bash, "deny");
  assert.equal(PRIVATE_CONFIG.permission.grep, "deny");
  assert.equal(PRIVATE_CONFIG.permission.webfetch, "deny");
  assert.equal(PRIVATE_CONFIG.permission.websearch, "deny");
  assert.equal(PRIVATE_CONFIG.permission.external_directory, "deny");
  assert.equal(PRIVATE_CONFIG.permission.read["*"], "allow");
  assert.equal(PRIVATE_CONFIG.permission.read["*.env"], "deny");
  assert.equal(PRIVATE_CONFIG.permission.read["*.key"], "deny");
});
