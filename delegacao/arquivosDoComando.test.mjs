import assert from "node:assert/strict";
import { test } from "node:test";
import { arquivosDoComando } from "./arquivosDoComando.mjs";

const lidos = (comando) => arquivosDoComando(comando).lidos;
const escritos = (comando) => arquivosDoComando(comando).escritos;

test("conta cada arquivo de um cat, inclusive com variável no caminho e entre aspas", () => {
  assert.deepEqual(lidos('cat src/Nota.cs $A/DTOs/Saida.cs "C:/meu/Local.cs"'), ["src/Nota.cs", "$A/DTOs/Saida.cs", "C:/meu/Local.cs"]);
});

test("acha os leitores em comandos encadeados e dentro de laços", () => {
  assert.deepEqual(lidos("cd /c/Projeto; sed -n 1,50p a.cs && head -20 b.cs | cut -c1-9\nfor f in x; do cat c.cs; done"), ["a.cs", "b.cs", "c.cs"]);
});

test("o padrão do grep e o programa do sed não são arquivos, nem as opções", () => {
  assert.deepEqual(lidos('grep -rn "Nota.Local" src/Mapa.cs --include=*.cs'), ["src/Mapa.cs"]);
  assert.deepEqual(lidos("grep -rn Nota.Local src"), []);
  assert.deepEqual(lidos('grep -A 3 "Nota.Local" src/x.cs'), ["src/x.cs"]);
});

test("lê também os comandos do PowerShell", () => {
  assert.deepEqual(lidos("Get-Content src\\Nota.cs -TotalCount 20"), ["src\\Nota.cs"]);
});

test("comandos que não leem arquivo não contam", () => {
  assert.deepEqual(arquivosDoComando("dotnet test Solucao.sln; git diff -- a.cs; node padroes/cota.mjs"), { lidos: [], escritos: [] });
});

test("o corpo do heredoc não conta, só o arquivo escrito", () => {
  assert.deepEqual(arquivosDoComando("cat > novo.ts <<'E'\ncat outro.ts\nE\ncat lido.ts"), { lidos: ["lido.ts"], escritos: ["novo.ts"] });
});

test("sed -i escreve; redirecionar a saída de erro para outra saída não", () => {
  assert.deepEqual(arquivosDoComando("sed -i 's/a/b/' a.ts"), { lidos: [], escritos: ["a.ts"] });
  assert.deepEqual(escritos("npm test > /dev/null 2>&1"), []);
  assert.deepEqual(escritos('node -e "xs.map(a=>a.name)"'), []);
});

test("comando ausente ou vazio não conta nada", () => {
  for (const comando of [undefined, null, "", "\n;;|"]) assert.deepEqual(arquivosDoComando(comando), { lidos: [], escritos: [] });
});
