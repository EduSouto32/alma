import assert from "node:assert/strict";
import { test } from "node:test";
import { pareceArquivoDeSegredo } from "./arquivoDeSegredo.mjs";

test("reconhece .env, chaves e certificados, em qualquer pasta e caixa", () => {
  const segredos = [
    ".env", "api/.env.local", ".env/", ".envrc", "home/.npmrc", ".pypirc", ".netrc",
    "ssh/id_rsa", "id_ed25519", "certs/servidor.PEM", "a/b.key", "c.pfx", "d.p12", "e.p8", "f.jks", "g.keystore",
  ];
  for (const caminho of segredos) assert.equal(pareceArquivoDeSegredo(caminho), true, caminho);
});

test("deixa passar os modelos versionados de .env e nomes que só se parecem", () => {
  const comuns = [".env.example", "api/.env.sample", ".env.template", "src/environment.ts", "docs/.envrc.md", "id_rsa.pub", "chave.ts"];
  for (const caminho of comuns) assert.equal(pareceArquivoDeSegredo(caminho), false, caminho);
});
