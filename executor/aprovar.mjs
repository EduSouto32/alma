#!/usr/bin/env node
// node executor/aprovar.mjs <execucao> <parte>
// Aprova à mão uma parte em aguardando-revisao e junta o commit registrado dela na integração.
// Saída: 0 aprovada, 1 não deu para juntar ou erro de infraestrutura, 2 uso errado ou recusa.
import { abrirRepositorio } from "./abrirRepositorio.mjs";
import { ErroDeRepositorio } from "./erroDeRepositorio.mjs";
import { aprovarParte } from "./execution/aprovarParte.mjs";
import { ErroDeExecucao } from "./execution/erroDeExecucao.mjs";
import { pastaDasExecucoes } from "./execution/pastaDasExecucoes.mjs";

const CODIGO_DE_USO_ERRADO = 2;
const CODIGO_DE_FALHA = 1;
const USO = "Uso: node executor/aprovar.mjs <execucao> <parte>";

function recusar(mensagem) {
  console.error(mensagem);
  process.exitCode = CODIGO_DE_USO_ERRADO;
}

async function principal() {
  const [execucao, parte, ...sobra] = process.argv.slice(2);
  if (!execucao || !parte || sobra.length > 0) return recusar(USO);

  try {
    const { raizDoRepo, pastaTemporaria } = await abrirRepositorio();
    const resultado = await aprovarParte({ raizDoRepo, pastaTemporaria, pastaDasExecucoes: pastaDasExecucoes(raizDoRepo), execucao, parte, avisar: (linha) => console.log(linha) });
    if (!resultado.aprovada) {
      console.error(resultado.motivo);
      process.exitCode = CODIGO_DE_FALHA;
      return;
    }
    if (resultado.nota) console.log(`Atenção, ${resultado.nota}`);
    console.log(`Parte ${parte} aprovada e juntada na integração. Para seguir com o resto da execução: node executor/retomar.mjs ${execucao}`);
  } catch (erro) {
    if (erro instanceof ErroDeRepositorio || erro instanceof ErroDeExecucao) return recusar(`${erro.name}: ${erro.message}`);
    console.error(`${erro.name}: ${erro.message}`);
    process.exitCode = CODIGO_DE_FALHA;
  }
}

await principal();
