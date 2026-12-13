#!/usr/bin/env node
// node executor/promover.mjs <execucao> <branch> [--mensagem <arquivo>]
// Leva a integração de uma execução concluída para a <branch> (a que está em checkout), num commit só, com os hooks do dono.
// Não faz push. Saída: 0 promovida ou nada a promover, 1 check, hook ou infraestrutura, 2 uso errado ou recusa.
import { readFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { abrirRepositorio } from "./abrirRepositorio.mjs";
import { ErroDeRepositorio } from "./erroDeRepositorio.mjs";
import { ErroDeExecucao } from "./execucao/erroDeExecucao.mjs";
import { ligarInterrupcao } from "./execucao/ligarInterrupcao.mjs";
import { pastaDasExecucoes } from "./execucao/pastaDasExecucoes.mjs";
import { FalhaDaPromocao } from "./promocao/falhaDaPromocao.mjs";
import { promoverExecucao } from "./promocao/promoverExecucao.mjs";
import { RecusaDaPromocao } from "./promocao/recusaDaPromocao.mjs";

const CODIGO_DE_FALHA = 1;
const CODIGO_DE_RECUSA = 2;
const USO = "Uso: node executor/promover.mjs <execucao> <branch> [--mensagem <arquivo>]";

function recusar(mensagem) {
  console.error(mensagem);
  process.exitCode = CODIGO_DE_RECUSA;
}

async function lerMensagem(caminho) {
  if (caminho === undefined) return undefined;
  try {
    return await readFile(caminho, "utf8");
  } catch (erro) {
    throw new RecusaDaPromocao(`${caminho}: não deu para ler a mensagem (${erro.code ?? erro.message})`, { cause: erro });
  }
}

async function principal() {
  let argumentos;
  try {
    argumentos = parseArgs({ allowPositionals: true, options: { mensagem: { type: "string" } } });
  } catch (erro) {
    return recusar(`${erro.message}\n${USO}`);
  }
  const [execucao, branch, ...sobra] = argumentos.positionals;
  if (!execucao || !branch || sobra.length > 0) return recusar(USO);

  const controle = new AbortController();
  const desligar = ligarInterrupcao(controle);
  try {
    const { raizDoRepo, pastaTemporaria } = await abrirRepositorio();
    const resultado = await promoverExecucao({
      raizDoRepo, pastaTemporaria, pastaDasExecucoes: pastaDasExecucoes(raizDoRepo), execucao, branch,
      mensagem: await lerMensagem(argumentos.values.mensagem),
      avisar: (linha) => console.log(linha),
      sinal: controle.signal,
    });
    for (const sobra of resultado.sobras) console.log(`Ficou sem limpar, ${sobra}`);
    if (resultado.resultado === "nada-a-promover") {
      console.log(`Nada a promover: ${branch} já tem tudo o que a execução ${execucao} entregou.`);
      return;
    }
    if (resultado.nota) console.log(`Atenção, ${resultado.nota}`);
    console.log(`Promovida: ${branch} foi de ${resultado.de} para ${resultado.sha}. Sem push.`);
  } catch (erro) {
    if (erro instanceof RecusaDaPromocao || erro instanceof ErroDeExecucao || erro instanceof ErroDeRepositorio) {
      return recusar(`${erro.name}: ${erro.message}`);
    }
    console.error(`${erro.name}: ${erro.message}`);
    if (erro instanceof FalhaDaPromocao && erro.stash) console.error(`Estado guardado no stash ${erro.stash}.`);
    process.exitCode = CODIGO_DE_FALHA;
  } finally {
    desligar();
  }
}

await principal();
