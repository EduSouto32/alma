// Finds the OpenCode executable on PATH without depending on a shell.
// On Windows npm installs opencode.cmd, which Node does not start with shell: false: it looks for opencode.exe and,
// next to opencode.cmd, node_modules/opencode-ai/bin/opencode.exe. On other systems, it looks for an executable opencode.
import { accessSync, constants, statSync } from "node:fs";
import path from "node:path";

function isExecutableOnDisk(filePath, isWindows) {
  try {
    if (!statSync(filePath).isFile()) return false;
    if (!isWindows) accessSync(filePath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function readPath(environment) {
  if (typeof environment.PATH === "string") return environment.PATH;
  const key = Object.keys(environment).find((name) => name.toLowerCase() === "path");
  return key && typeof environment[key] === "string" ? environment[key] : "";
}

/**
 * @param {{
 *   pathEnv?: string,
 *   ambiente?: NodeJS.ProcessEnv,
 *   plataforma?: string,
 *   ehExecutavel?: (filePath: string) => boolean,
 * }} [options]
 * @returns {string | null}
 */
export function findOpencode({
  pathEnv,
  ambiente = process.env,
  plataforma = process.platform,
  ehExecutavel,
} = {}) {
  const isWindows = plataforma === "win32";
  const pathValue = pathEnv ?? readPath(ambiente);
  if (!pathValue) return null;

  const verify = ehExecutavel ?? ((filePath) => isExecutableOnDisk(filePath, isWindows));
  const systemPath = isWindows ? path.win32 : path.posix;
  const separator = isWindows ? ";" : ":";

  for (const entry of pathValue.split(separator)) {
    const folder = isWindows ? entry.trim().replace(/^"+|"+$/g, "") : entry;
    if (!folder) continue;

    if (isWindows) {
      const direct = systemPath.join(folder, "opencode.exe");
      if (verify(direct)) return direct;

      const shim = systemPath.join(folder, "opencode.cmd");
      if (verify(shim)) {
        const fromNpm = systemPath.join(folder, "node_modules", "opencode-ai", "bin", "opencode.exe");
        if (verify(fromNpm)) return fromNpm;
      }
    } else {
      const executable = systemPath.join(folder, "opencode");
      if (verify(executable)) return executable;
    }
  }
  return null;
}
