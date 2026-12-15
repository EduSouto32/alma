import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { locaisDe, pastaDeDadosDosApps } from "./destinos.mjs";

const CASA = join("/casa", "ana");

test("no Windows, os dados dos apps ficam em APPDATA, ou em AppData/Roaming sem ele", () => {
  assert.equal(pastaDeDadosDosApps("win32", { APPDATA: "D:\dados" }, CASA), "D:\dados");
  assert.equal(pastaDeDadosDosApps("win32", {}, CASA), join(CASA, "AppData", "Roaming"));
});

test("no Mac, em Library/Application Support", () => {
  assert.equal(pastaDeDadosDosApps("darwin", { XDG_CONFIG_HOME: "/x" }, CASA), join(CASA, "Library", "Application Support"));
});

test("no Linux, em XDG_CONFIG_HOME, ou em ~/.config sem ele", () => {
  assert.equal(pastaDeDadosDosApps("linux", { XDG_CONFIG_HOME: "/xdg" }, CASA), "/xdg");
  assert.equal(pastaDeDadosDosApps("linux", {}, CASA), join(CASA, ".config"));
});

test("os perfis do Orca ficam na pasta de dados dos apps; o resto, na alma e na casa", () => {
  const locais = locaisDe({ alma: "/alma", casa: CASA, dadosDosApps: "/dados" });
  assert.equal(locais.perfisDoOrca, join("/dados", "orca", "claude-profiles"));
  assert.equal(locais.fonte, join("/alma", "CLAUDE.md"));
  assert.equal(locais.eu, join("/alma", "EU.md"));
  assert.equal(locais.claudeForaDoOrca, join(CASA, ".claude"));
  assert.ok(locais.destinos.every((d) => d.pasta.startsWith(CASA)));
});
