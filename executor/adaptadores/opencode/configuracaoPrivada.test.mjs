import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { CONFIGURACAO_PRIVADA, MODELO_PRIVADO } from "./configuracaoPrivada.mjs";

test("o modelo e a configuração privada batem sem mudar nada com agentes/opencode.md", async () => {
  const agente = await readFile(new URL("../../../agentes/opencode.md", import.meta.url), "utf8");
  assert.equal(MODELO_PRIVADO, "opencode/deepseek-v4.1-flash-free");
  assert.ok(agente.includes(`\`${MODELO_PRIVADO}\``), "o modelo privado divergiu do agente opencode");

  const casado = /OPENCODE_CONFIG_CONTENT='([^']+)'/.exec(agente);
  assert.ok(casado, "OPENCODE_CONFIG_CONTENT não encontrado em agentes/opencode.md");
  const esperado = casado[1].replace("<web>", "deny");
  assert.equal(JSON.stringify(CONFIGURACAO_PRIVADA), esperado);
  assert.deepEqual(CONFIGURACAO_PRIVADA, JSON.parse(esperado));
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
