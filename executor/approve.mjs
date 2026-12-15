#!/usr/bin/env node
// node executor/approve.mjs <execucao> <parte>
// Aprova à mão uma parte em aguardando-revisao e junta o commit registrado dela na integração.
// Saída: 0 aprovada, 1 não deu para juntar ou erro de infraestrutura, 2 uso errado ou recusa.
import { openRepository } from "./openRepository.mjs";
import { RepositoryError } from "./repositoryError.mjs";
import { approvePart } from "./execution/approvePart.mjs";
import { ExecutionError } from "./execution/executionError.mjs";
import { executionsFolder } from "./execution/executionsFolder.mjs";

const CODE_MISUSE = 2;
const CODIGO_DE_FALHA = 1;
const USO = "Uso: node executor/approve.mjs <execucao> <parte>";

function recusar(mensagem) {
  console.error(mensagem);
  process.exitCode = CODE_MISUSE;
}

async function principal() {
  const [execucao, parte, ...sobra] = process.argv.slice(2);
  if (!execucao || !parte || sobra.length > 0) return recusar(USO);

  try {
    const { raizDoRepo, pastaTemporaria } = await openRepository();
    const resultado = await approvePart({ raizDoRepo, pastaTemporaria, executionsFolder: executionsFolder(raizDoRepo), execucao, parte, avisar: (linha) => console.log(linha) });
    if (!resultado.aprovada) {
      console.error(resultado.motivo);
      process.exitCode = CODIGO_DE_FALHA;
      return;
    }
    if (resultado.nota) console.log(`Atenção, ${resultado.nota}`);
    console.log(`Parte ${parte} aprovada e juntada na integração. Para seguir com o resto da execução: node executor/resume.mjs ${execucao}`);
  } catch (erro) {
    if (erro instanceof RepositoryError || erro instanceof ExecutionError) return recusar(`${erro.name}: ${erro.message}`);
    console.error(`${erro.name}: ${erro.message}`);
    process.exitCode = CODIGO_DE_FALHA;
  }
}

await principal();
