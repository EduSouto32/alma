// Opens a url in its own window of a Chromium browser (Edge, Chrome or Brave) in app mode, without a shell.
import { existsSync } from "node:fs";
import { win32 } from "node:path";
import { spawn } from "node:child_process";

export const NO_BROWSER_MESSAGE =
  "Could not find Edge, Chrome or Brave on this computer. Install one of them to open the agent tree in a window.";

// All of them accept --app: the page opens as a standalone window, without tabs or an address bar.
const BROWSERS = [
  ["Microsoft", "Edge", "Application", "msedge.exe"],
  ["Google", "Chrome", "Application", "chrome.exe"],
  ["BraveSoftware", "Brave-Browser", "Application", "brave.exe"],
];

export function findBrowser(ambiente = process.env, existe = existsSync) {
  // The Orca worker may run without the Windows variables; the default paths serve as fallback.
  const folders = [
    ambiente["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)",
    ambiente.ProgramFiles ?? "C:\\Program Files",
    ambiente.LOCALAPPDATA ?? (ambiente.USERPROFILE ? win32.join(ambiente.USERPROFILE, "AppData", "Local") : null),
  ].filter(Boolean);
  for (const parts of BROWSERS) {
    const found = folders.map((folder) => win32.join(folder, ...parts)).find((candidate) => existe(candidate));
    if (found) return found;
  }
  return null;
}

export function openInWindow(url, { localizar = findBrowser, iniciar = spawn } = {}) {
  const browser = localizar();
  if (!browser) throw new Error(NO_BROWSER_MESSAGE);
  const child = iniciar(browser, [`--app=${url}`, "--new-window"], {
    detached: true,
    stdio: "ignore",
    shell: false,
  });
  child.on?.("error", (error) => console.error("[agent-tree] failed to open the browser:", error));
  child.unref?.();
}
