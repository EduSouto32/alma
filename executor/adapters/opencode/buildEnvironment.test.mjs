import assert from "node:assert/strict";
import { test } from "node:test";
import { PRIVATE_CONFIG } from "./privateConfig.mjs";
import { buildEnvironment } from "./buildEnvironment.mjs";

test("sets XDG_CONFIG_HOME and OPENCODE_CONFIG_CONTENT from the private mode and replaces every inherited OPENCODE_* with the isolation", () => {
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
  const environment = buildEnvironment({ pasta: "/parte", pastaDeConfig: "/tmp/vazia", ambienteBase: base });

  assert.equal(environment.PATH, "/usr/bin");
  assert.equal(environment.HOME, "/home/dev");
  assert.equal(environment.XDG_CONFIG_HOME, "/tmp/vazia");
  assert.equal("xdg_config_home" in environment, false);
  assert.equal("VAZIA" in environment, false);
  assert.deepEqual(JSON.parse(environment.OPENCODE_CONFIG_CONTENT), PRIVATE_CONFIG);

  const opencodeKeys = Object.keys(environment).filter((key) => /^opencode_/i.test(key));
  assert.deepEqual(opencodeKeys.sort(), ["OPENCODE_CONFIG_CONTENT", "OPENCODE_DISABLE_CLAUDE_CODE", "OPENCODE_DISABLE_EXTERNAL_SKILLS", "OPENCODE_DISABLE_PROJECT_CONFIG"]);
  assert.equal(base.OPENCODE_CONFIG, "/etc/opencode.json");
});

// OpenCode opens PWD, not the process cwd: with the terminal's PWD it read the main checkout instead of the worktree or clone.
test("PWD is always the part's folder, never the one from the terminal that called", () => {
  const environment = buildEnvironment({ pasta: "/parte", pastaDeConfig: "/c", ambienteBase: { PWD: "/projeto", Pwd: "/projeto", OLDPWD: "/antes" } });
  assert.deepEqual(Object.entries(environment).filter(([key]) => /pwd$/i.test(key)), [["PWD", "/parte"]]);
});
