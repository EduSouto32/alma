import assert from "node:assert/strict";
import { test } from "node:test";
import { CONFIGURACAO_PRIVADA } from "./configuracaoPrivada.mjs";
import { montarAmbiente } from "./montarAmbiente.mjs";

test("define XDG_CONFIG_HOME e OPENCODE_CONFIG_CONTENT do modo privado e remove toda OPENCODE_* herdada", () => {
  const base = {
    PATH: "/usr/bin",
    HOME: "/home/dev",
    XDG_CONFIG_HOME: "/home/dev/.config",
    xdg_config_home: "/antigo",
    OPENCODE_CONFIG: "/etc/opencode.json",
    OPENCODE_CONFIG_CONTENT: '{"permission":{"bash":"allow"}}',
    OPENCODE_CONFIG_DIR: "/home/dev/.opencode",
    OPENCODE_DISABLE_AUTOUPDATE: "true",
    opencode_api_key: "segredo",
    VAZIA: undefined,
  };
  const ambiente = montarAmbiente({ pastaDeConfig: "/tmp/vazia", ambienteBase: base });

  assert.equal(ambiente.PATH, "/usr/bin");
  assert.equal(ambiente.HOME, "/home/dev");
  assert.equal(ambiente.XDG_CONFIG_HOME, "/tmp/vazia");
  assert.equal("xdg_config_home" in ambiente, false);
  assert.equal("VAZIA" in ambiente, false);
  assert.deepEqual(JSON.parse(ambiente.OPENCODE_CONFIG_CONTENT), CONFIGURACAO_PRIVADA);

  const chavesOpencode = Object.keys(ambiente).filter((chave) => /^opencode_/i.test(chave));
  assert.deepEqual(chavesOpencode, ["OPENCODE_CONFIG_CONTENT"]);
  assert.equal(base.OPENCODE_CONFIG, "/etc/opencode.json");
});
