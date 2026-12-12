import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { localizarOpencode } from "./localizarOpencode.mjs";

const conjunto = (arquivos) => {
  const existentes = new Set(arquivos);
  return (caminho) => existentes.has(caminho);
};

test("no Windows, acha opencode.exe direto no PATH", () => {
  const achado = localizarOpencode({
    plataforma: "win32",
    pathEnv: "C:\\vazio;C:\\ferramentas",
    ehExecutavel: conjunto(["C:\\ferramentas\\opencode.exe"]),
  });
  assert.equal(achado, "C:\\ferramentas\\opencode.exe");
});

test("no Windows, ao lado de opencode.cmd acha node_modules/opencode-ai/bin/opencode.exe e nunca devolve .cmd", () => {
  const doNpm = "C:\\npm\\node_modules\\opencode-ai\\bin\\opencode.exe";
  const achado = localizarOpencode({
    plataforma: "win32",
    pathEnv: '"C:\\npm";C:\\outro',
    ehExecutavel: conjunto(["C:\\npm\\opencode.cmd", doNpm, "C:\\outro\\opencode.exe"]),
  });
  assert.equal(achado, doNpm);
});

test("no Windows, opencode.exe tem prioridade sobre opencode.cmd na mesma pasta", () => {
  const achado = localizarOpencode({
    plataforma: "win32",
    pathEnv: "C:\\npm",
    ehExecutavel: conjunto([
      "C:\\npm\\opencode.exe",
      "C:\\npm\\opencode.cmd",
      "C:\\npm\\node_modules\\opencode-ai\\bin\\opencode.exe",
    ]),
  });
  assert.equal(achado, "C:\\npm\\opencode.exe");
});

test("no Windows, opencode.cmd sem o binário do npm não é devolvido e continua procurando no PATH", () => {
  const semOutro = localizarOpencode({
    plataforma: "win32",
    pathEnv: "C:\\npm",
    ehExecutavel: conjunto(["C:\\npm\\opencode.cmd"]),
  });
  assert.equal(semOutro, null);

  const comOutro = localizarOpencode({
    plataforma: "win32",
    pathEnv: "C:\\npm;C:\\bin",
    ehExecutavel: conjunto(["C:\\npm\\opencode.cmd", "C:\\bin\\opencode.exe"]),
  });
  assert.equal(comOutro, "C:\\bin\\opencode.exe");
});

test("no Windows, binário dentro de node_modules sem opencode.cmd ao lado é ignorado", () => {
  const achado = localizarOpencode({
    plataforma: "win32",
    pathEnv: "C:\\npm",
    ehExecutavel: conjunto(["C:\\npm\\node_modules\\opencode-ai\\bin\\opencode.exe"]),
  });
  assert.equal(achado, null);
});

test("no Windows, lê a chave Path com qualquer caixa no ambiente e devolve null quando não acha ou PATH é vazio", () => {
  assert.equal(
    localizarOpencode({ plataforma: "win32", ambiente: { Path: ";;C:\\bin;" }, ehExecutavel: conjunto(["C:\\bin\\opencode.exe"]) }),
    "C:\\bin\\opencode.exe",
  );
  assert.equal(localizarOpencode({ plataforma: "win32", pathEnv: "", ehExecutavel: conjunto(["C:\\bin\\opencode.exe"]) }), null);
  assert.equal(localizarOpencode({ plataforma: "win32", pathEnv: "C:\\bin", ehExecutavel: conjunto([]) }), null);
});

test("nos outros sistemas (linux e darwin), acha o executável opencode no PATH e devolve null se não achar", () => {
  for (const plataforma of ["linux", "darwin"]) {
    assert.equal(
      localizarOpencode({
        plataforma,
        pathEnv: "/usr/local/bin:/usr/bin",
        ehExecutavel: conjunto(["/usr/bin/opencode"]),
      }),
      "/usr/bin/opencode",
    );
    assert.equal(
      localizarOpencode({
        plataforma,
        pathEnv: "/usr/local/bin:/usr/bin",
        ehExecutavel: conjunto(["/usr/local/bin/opencode.exe", "/usr/local/bin/opencode.cmd"]),
      }),
      null,
    );
    assert.equal(localizarOpencode({ plataforma, pathEnv: "", ehExecutavel: conjunto(["/usr/bin/opencode"]) }), null);
  }
});

test("no disco real deste sistema, encontra o arquivo certo e ignora pasta ou arquivo sem permissão", async () => {
  const raiz = await mkdtemp(path.join(tmpdir(), "alma-opencode-path-"));
  try {
    if (process.platform === "win32") {
      const pastaDiretorio = path.join(raiz, "so-pasta");
      await mkdir(path.join(pastaDiretorio, "opencode.exe"), { recursive: true });
      assert.equal(localizarOpencode({ pathEnv: pastaDiretorio }), null);

      const pastaNpm = path.join(raiz, "npm");
      const pastaBin = path.join(pastaNpm, "node_modules", "opencode-ai", "bin");
      await mkdir(pastaBin, { recursive: true });
      await writeFile(path.join(pastaNpm, "opencode.cmd"), "@echo off\r\n");
      const exe = path.join(pastaBin, "opencode.exe");
      await writeFile(exe, "");
      assert.equal(localizarOpencode({ pathEnv: `${pastaDiretorio};${pastaNpm}` }), exe);
    } else {
      const pastaDiretorio = path.join(raiz, "so-pasta");
      await mkdir(path.join(pastaDiretorio, "opencode"), { recursive: true });
      assert.equal(localizarOpencode({ pathEnv: pastaDiretorio }), null);

      const pastaBin = path.join(raiz, "bin");
      await mkdir(pastaBin, { recursive: true });
      const bin = path.join(pastaBin, "opencode");
      await writeFile(bin, "#!/bin/sh\n");
      await chmod(bin, 0o644);
      assert.equal(localizarOpencode({ pathEnv: pastaBin }), null);

      await chmod(bin, 0o755);
      assert.equal(localizarOpencode({ pathEnv: `${pastaDiretorio}:${pastaBin}` }), bin);
    }
  } finally {
    await rm(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
