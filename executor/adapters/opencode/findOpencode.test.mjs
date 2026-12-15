import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { findOpencode } from "./findOpencode.mjs";

const fileSet = (files) => {
  const existing = new Set(files);
  return (filePath) => existing.has(filePath);
};

test("on Windows, finds opencode.exe directly on PATH", () => {
  const found = findOpencode({
    plataforma: "win32",
    pathEnv: "C:\\vazio;C:\\ferramentas",
    ehExecutavel: fileSet(["C:\\ferramentas\\opencode.exe"]),
  });
  assert.equal(found, "C:\\ferramentas\\opencode.exe");
});

test("on Windows, next to opencode.cmd it finds node_modules/opencode-ai/bin/opencode.exe and never returns .cmd", () => {
  const fromNpm = "C:\\npm\\node_modules\\opencode-ai\\bin\\opencode.exe";
  const found = findOpencode({
    plataforma: "win32",
    pathEnv: '"C:\\npm";C:\\outro',
    ehExecutavel: fileSet(["C:\\npm\\opencode.cmd", fromNpm, "C:\\outro\\opencode.exe"]),
  });
  assert.equal(found, fromNpm);
});

test("on Windows, opencode.exe takes priority over opencode.cmd in the same folder", () => {
  const found = findOpencode({
    plataforma: "win32",
    pathEnv: "C:\\npm",
    ehExecutavel: fileSet([
      "C:\\npm\\opencode.exe",
      "C:\\npm\\opencode.cmd",
      "C:\\npm\\node_modules\\opencode-ai\\bin\\opencode.exe",
    ]),
  });
  assert.equal(found, "C:\\npm\\opencode.exe");
});

test("on Windows, an opencode.cmd without the npm binary is not returned and keeps searching PATH", () => {
  const withoutOther = findOpencode({
    plataforma: "win32",
    pathEnv: "C:\\npm",
    ehExecutavel: fileSet(["C:\\npm\\opencode.cmd"]),
  });
  assert.equal(withoutOther, null);

  const withOther = findOpencode({
    plataforma: "win32",
    pathEnv: "C:\\npm;C:\\bin",
    ehExecutavel: fileSet(["C:\\npm\\opencode.cmd", "C:\\bin\\opencode.exe"]),
  });
  assert.equal(withOther, "C:\\bin\\opencode.exe");
});

test("on Windows, a binary inside node_modules without opencode.cmd next to it is ignored", () => {
  const found = findOpencode({
    plataforma: "win32",
    pathEnv: "C:\\npm",
    ehExecutavel: fileSet(["C:\\npm\\node_modules\\opencode-ai\\bin\\opencode.exe"]),
  });
  assert.equal(found, null);
});

test("on Windows, reads the Path key in any case from the environment and returns null when nothing is found or PATH is empty", () => {
  assert.equal(
    findOpencode({ plataforma: "win32", ambiente: { Path: ";;C:\\bin;" }, ehExecutavel: fileSet(["C:\\bin\\opencode.exe"]) }),
    "C:\\bin\\opencode.exe",
  );
  assert.equal(findOpencode({ plataforma: "win32", pathEnv: "", ehExecutavel: fileSet(["C:\\bin\\opencode.exe"]) }), null);
  assert.equal(findOpencode({ plataforma: "win32", pathEnv: "C:\\bin", ehExecutavel: fileSet([]) }), null);
});

test("on the other systems (linux and darwin), finds the opencode executable on PATH and returns null if not found", () => {
  for (const plataforma of ["linux", "darwin"]) {
    assert.equal(
      findOpencode({
        plataforma,
        pathEnv: "/usr/local/bin:/usr/bin",
        ehExecutavel: fileSet(["/usr/bin/opencode"]),
      }),
      "/usr/bin/opencode",
    );
    assert.equal(
      findOpencode({
        plataforma,
        pathEnv: "/usr/local/bin:/usr/bin",
        ehExecutavel: fileSet(["/usr/local/bin/opencode.exe", "/usr/local/bin/opencode.cmd"]),
      }),
      null,
    );
    assert.equal(findOpencode({ plataforma, pathEnv: "", ehExecutavel: fileSet(["/usr/bin/opencode"]) }), null);
  }
});

test("on this system's real disk, finds the right file and ignores a folder or a file without permission", async () => {
  const root = await mkdtemp(path.join(tmpdir(), "soul-agents-opencode-path-"));
  try {
    if (process.platform === "win32") {
      const directoryFolder = path.join(root, "so-pasta");
      await mkdir(path.join(directoryFolder, "opencode.exe"), { recursive: true });
      assert.equal(findOpencode({ pathEnv: directoryFolder }), null);

      const npmFolder = path.join(root, "npm");
      const binFolder = path.join(npmFolder, "node_modules", "opencode-ai", "bin");
      await mkdir(binFolder, { recursive: true });
      await writeFile(path.join(npmFolder, "opencode.cmd"), "@echo off\r\n");
      const exe = path.join(binFolder, "opencode.exe");
      await writeFile(exe, "");
      assert.equal(findOpencode({ pathEnv: `${directoryFolder};${npmFolder}` }), exe);
    } else {
      const directoryFolder = path.join(root, "so-pasta");
      await mkdir(path.join(directoryFolder, "opencode"), { recursive: true });
      assert.equal(findOpencode({ pathEnv: directoryFolder }), null);

      const binFolder = path.join(root, "bin");
      await mkdir(binFolder, { recursive: true });
      const bin = path.join(binFolder, "opencode");
      await writeFile(bin, "#!/bin/sh\n");
      await chmod(bin, 0o644);
      assert.equal(findOpencode({ pathEnv: binFolder }), null);

      await chmod(bin, 0o755);
      assert.equal(findOpencode({ pathEnv: `${directoryFolder}:${binFolder}` }), bin);
    }
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
});
