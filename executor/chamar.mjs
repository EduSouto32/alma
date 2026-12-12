#!/usr/bin/env node
// node executor/chamar.mjs <gemini|opencode> --modo <leitura|implementacao|publico> --tarefa <arquivo> [--pasta <pasta>]
// Faz uma chamada avulsa a uma IA, sem agente no meio. Saída: 0 PRONTO, 1 a IA falhou ou não terminou, 2 uso errado ou recusada antes de rodar.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { ErroDoAdaptador } from "./adaptadores/comum/errosDoAdaptador.mjs";
import { chamarIa } from "./chamada/chamarIa.mjs";
import { ErroDeChamada } from "./chamada/erroDeChamada.mjs";
import { textoDaResposta } from "./chamada/textoDaResposta.mjs";
import { ligarInterrupcao } from "./execucao/ligarInterrupcao.mjs";

const USO = "Uso: node executor/chamar.mjs <gemini|opencode> --modo <leitura|implementacao|publico> --tarefa <arquivo> [--pasta <pasta>]";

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
  const desligar = ligarInterrupcao(controle);
  try {
    const resposta = await chamarIa({ ia, modo, pasta: pasta && path.resolve(pasta), tarefa, sinal: controle.signal });
    console.log(textoDaResposta({ ...resposta, ia, modo }));
    process.exitCode = resposta.status === "PRONTO" ? 0 : 1;
  } catch (erro) {
    if (erro instanceof ErroDeChamada) return recusar(erro.message);
    if (!(erro instanceof ErroDoAdaptador)) {
      console.error(`${erro.name}: ${erro.message}`);
      process.exitCode = 1;
      return;
    }
    const { message: pendente, registro = "sem registro", arquivosSemPedido } = erro;
    console.log(textoDaResposta({ ia, modo, status: "BLOQUEADO", resumo: "", pendente, registro, arquivos: arquivosSemPedido.join(", ") }));
    process.exitCode = 1;
  } finally {
    desligar();
  }
}

await principal();
