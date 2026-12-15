#!/usr/bin/env node
// node executor/call.mjs <gemini|opencode> --modo <leitura|implementacao|publico> --tarefa <arquivo> [--pasta <pasta>]
// Faz uma chamada avulsa a uma IA, sem agente no meio. Saída: 0 PRONTO, 1 a IA falhou ou não terminou, 2 uso errado ou recusada antes de rodar.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { AdapterError } from "./adapters/shared/adapterErrors.mjs";
import { callAi } from "./call/callAi.mjs";
import { CallError } from "./call/callError.mjs";
import { responseText } from "./call/responseText.mjs";
import { linkInterruption } from "./execution/linkInterruption.mjs";

const USO = "Uso: node executor/call.mjs <gemini|opencode> --modo <leitura|implementacao|publico> --tarefa <arquivo> [--pasta <pasta>]";

function recusar(mensagem) {
  console.error(mensagem);
  process.exitCode = 2;
}

async function principal() {
  let argumentos;
  try {
    argumentos = parseArgs({ allowPositionals: true, options: { modo: { type: "string" }, pasta: { type: "string" }, tarefa: { type: "string" } } });
  } catch (erro) {
    return recusar(`${erro.message}\n${USO}`);
  }
  const [ia, ...sobra] = argumentos.positionals;
  const { modo, pasta, tarefa: arquivoDaTarefa } = argumentos.values;
  if (!ia || sobra.length > 0 || !arquivoDaTarefa) return recusar(USO);

  let tarefa;
  try {
    tarefa = await readFile(arquivoDaTarefa, "utf8");
  } catch (erro) {
    return recusar(`não deu para ler a tarefa: ${erro.message}`);
  }

  const controle = new AbortController();
  const desligar = linkInterruption(controle);
  try {
    const resposta = await callAi({ ia, modo, pasta: pasta && path.resolve(pasta), tarefa, sinal: controle.signal });
    console.log(responseText({ ...resposta, ia, modo }));
    process.exitCode = resposta.status === "PRONTO" ? 0 : 1;
  } catch (erro) {
    if (erro instanceof CallError) return recusar(erro.message);
    if (!(erro instanceof AdapterError)) {
      console.error(`${erro.name}: ${erro.message}`);
      process.exitCode = 1;
      return;
    }
    const { message: pendente, registro = "sem registro", unrequestedFiles } = erro;
    console.log(responseText({ ia, modo, status: "BLOQUEADO", resumo: "", pendente, registro, arquivos: unrequestedFiles.join(", ") }));
    process.exitCode = 1;
  } finally {
    desligar();
  }
}

await principal();
