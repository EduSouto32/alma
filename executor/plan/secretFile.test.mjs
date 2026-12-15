import assert from "node:assert/strict";
import { test } from "node:test";
import { looksLikeSecretFile } from "./secretFile.mjs";

test("recognizes .env, keys and certificates, in any folder and case", () => {
  const secrets = [
    ".env", "api/.env.local", ".env/", ".envrc", "home/.npmrc", ".pypirc", ".netrc",
    "ssh/id_rsa", "id_ed25519", "certs/servidor.PEM", "a/b.key", "c.pfx", "d.p12", "e.p8", "f.jks", "g.keystore",
  ];
  for (const filePath of secrets) assert.equal(looksLikeSecretFile(filePath), true, filePath);
});

test("lets the versioned .env templates and names that only look similar pass", () => {
  const ordinary = [".env.example", "api/.env.sample", ".env.template", "src/environment.ts", "docs/.envrc.md", "id_rsa.pub", "chave.ts"];
  for (const filePath of ordinary) assert.equal(looksLikeSecretFile(filePath), false, filePath);
});
