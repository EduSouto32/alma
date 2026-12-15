import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startWindowServer } from "./windowServer.mjs";

let folder, server, base, token;
const data = { sessoes: [], geradoEm: 1 };

function request(path, { host } = {}) {
  const u = new URL(base);
  return new Promise((resolve, reject) => {
    http
      .get({ host: "127.0.0.1", port: u.port, path, headers: { Host: host ?? u.host } }, (res) => {
        let body = "";
        res.on("data", (c) => (body += c));
        res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
      })
      .on("error", reject);
  });
}

before(async () => {
  folder = mkdtempSync(join(tmpdir(), "janela-"));
  writeFileSync(join(folder, "index.html"), "<h1>ok</h1>");
  writeFileSync(join(folder, "window.js"), "export {};");
  writeFileSync(join(folder, "segredo.txt"), "nao");
  server = await startWindowServer({ pastaDaJanela: folder, obterDados: () => data });
  const u = new URL(server.url);
  token = u.pathname.split("/")[1];
  base = `http://${u.host}`;
});

after(async () => {
  await server.fechar();
  rmSync(folder, { recursive: true, force: true });
});

test("listens on 127.0.0.1 and the url carries a 32-byte token", () => {
  assert.match(server.url, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{64}\/$/);
});

test("rejects a request without a token", async () => {
  assert.equal((await request("/")).status, 403);
});

test("rejects a request with the wrong token", async () => {
  assert.equal((await request("/errado/dados")).status, 403);
});

test("rejects a Host other than the expected one", async () => {
  assert.equal((await request(`/${token}/dados`, { host: "exemplo.com" })).status, 403);
});

test("returns 404 for an attempt to leave the folder with ..", async () => {
  assert.equal((await request(`/${token}/..%2Fpackage.json`)).status, 404);
  // Normalized to /package.json: it leaves the token prefix and is rejected before looking for a file.
  assert.equal((await request(`/${token}/../package.json`)).status, 403);
});

test("returns 404 for a file outside the list", async () => {
  assert.equal((await request(`/${token}/segredo.txt`)).status, 404);
  assert.equal((await request(`/${token}/inexistente.js`)).status, 404);
});

test("serves index.html at the root and the static files in the list", async () => {
  const root = await request(`/${token}/`);
  assert.equal(root.status, 200);
  assert.equal(root.body, "<h1>ok</h1>");
  assert.match(root.headers["content-type"], /text\/html/);
  const js = await request(`/${token}/window.js`);
  assert.equal(js.status, 200);
  assert.match(js.headers["content-type"], /text\/javascript/);
});

test("/dados with the right token returns the JSON and the security headers", async () => {
  const r = await request(`/${token}/dados`);
  assert.equal(r.status, 200);
  assert.deepEqual(JSON.parse(r.body), data);
  assert.equal(r.headers["cache-control"], "no-store");
  assert.equal(r.headers["x-content-type-options"], "nosniff");
  assert.match(r.headers["content-security-policy"], /default-src 'self'/);
});

test("calling again reuses the same instance", async () => {
  const other = await startWindowServer({ pastaDaJanela: folder, obterDados: () => ({}) });
  assert.equal(other.url, server.url);
});
