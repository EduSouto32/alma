import { test } from "node:test";
import assert from "node:assert/strict";
import { openInWindow, findBrowser, NO_BROWSER_MESSAGE } from "./openInWindow.mjs";

test("fails with a clear message when there is no browser", () => {
  assert.throws(() => openInWindow("http://127.0.0.1:1/", { localizar: () => null }), { message: NO_BROWSER_MESSAGE });
});

test("opens in app mode without a shell", () => {
  let call;
  const child = { on() {}, unref() {} };
  openInWindow("http://127.0.0.1:1/?t=x", {
    localizar: () => "C:\\chrome\\chrome.exe",
    iniciar: (...args) => ((call = args), child),
  });
  assert.equal(call[0], "C:\\chrome\\chrome.exe");
  assert.deepEqual(call[1], ["--app=http://127.0.0.1:1/?t=x", "--new-window"]);
  assert.equal(call[2].shell, false);
});

test("without any browser, returns null", () => {
  assert.equal(findBrowser({}, () => false), null);
});

test("prefers Edge when both exist", () => {
  assert.match(findBrowser({ ProgramFiles: "C:\\PF" }, () => true), /msedge\.exe$/);
});

test("without Edge, finds Chrome, including one installed only for the user", () => {
  const found = findBrowser({ ProgramFiles: "C:\\PF", LOCALAPPDATA: "C:\\U\\L" }, (c) => c.startsWith("C:\\U\\L") && c.endsWith("chrome.exe"));
  assert.match(found, /chrome\.exe$/);
});

test("without the Windows variables, uses the default paths", () => {
  const found = findBrowser({}, (c) => c === "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe");
  assert.equal(found, "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe");
});
