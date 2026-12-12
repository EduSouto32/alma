#!/usr/bin/env node
// node executor/executar.mjs <plano.json> [--base <ref>] [--seguir-no-limite]
// Roda o plano. Saída: 0 tudo pronto, 1 falhou, bloqueou, foi interrompido ou deu erro de infraestrutura,
// 3 parou pela cota, 2 uso errado ou plano recusado.
import { realpath } from "node:fs/promises";
import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { ErroDeMontagemDosAdaptadores } from "./erroDeMontagemDosAdaptadores.mjs";
import { ErroDeExecucao } from "./execucao/erroDeExecucao.mjs";
import { executarPlano } from "./execucao/executarPlano.mjs";
import { ligarInterrupcao } from "./execucao/ligarInterrupcao.mjs";
import { pastaDasExecucoes } from "./execucao/pastaDasExecucoes.mjs";
import { limparComAviso } from "./limparComAviso.mjs";
import { montarAdaptadores } from "./montarAdaptadores.mjs";
import { lerPlano } from "./plano/lerPlano.mjs";
import { executarGit } from "./worktrees/executarGit.mjs";

const CODIGO_DE_USO_ERRADO = 2;
const CODIGO_DE_FALHA = 1;
const USO = "Uso: node executor/executar.mjs <plano.json> [--base <ref>] [--seguir-no-limite]";

function recusar(mensagem) {
  console.error(mensagem);
  process.exitCode = CODIGO_DE_USO_ERRADO;
}

async function principal() {
  let argumentos;
  try {
    argumentos = parseArgs({
      allowPositionals: true,
      options: { base: { type: "string" }, "seguir-no-limite": { type: "boolean", default: false } },
    });
  } catch (erro) {
    return recusar(`${erro.message}\n${USO}`);
  }
  const [caminhoDoPlano, ...sobra] = argumentos.positionals;
  if (!caminhoDoPlano || sobra.length > 0) return recusar(USO);

  const { plano, valido, erros } = await lerPlano(caminhoDoPlano);
  if (!valido) return recusar(`Plano inválido:\n${erros.map((erro) => `- ${erro}`).join("\n")}`);

  let raizDoRepo;
  let pastaTemporaria;
  try {
    raizDoRepo = await realpath((await executarGit(["rev-parse", "--show-toplevel"], { cwd: process.cwd() })).trim());
    pastaTemporaria = await realpath(tmpdir());
  } catch (erro) {
    return recusar(`Não é um repositório git utilizável aqui (${process.cwd()}): ${erro.message}`);
  }

  const controle = new AbortController();
  const desligar = ligarInterrupcao(controle); // antes de montar: interromper durante a montagem também apaga a pasta temporária
  let montagem;
  try {
    try {
      montagem = await montarAdaptadores({ plano });
    } catch (erro) {
      if (erro instanceof ErroDeMontagemDosAdaptadores) return recusar(erro.message);
      throw erro;
    }
    const resultado = await executarPlano({
      plano,
      raizDoRepo,
      pastaTemporaria,
      pastaDasExecucoes: pastaDasExecucoes(raizDoRepo),
      adaptadores: montagem.adaptadores,
      revisor: montagem.revisor,
      base: argumentos.values.base,
      seguirNoLimite: argumentos.values["seguir-no-limite"],
      sinal: controle.signal,
      avisar: (linha) => console.log(linha),
    });
    for (const nota of resultado.notas) console.log(`Atenção, ${nota}`);
    if (resultado.motivo) console.log(`Motivo: ${resultado.motivo}`);
    console.log(`Situação: ${resultado.situacao}. Integração: ${resultado.branchDaIntegracao ?? "(não criada)"}. Registro: ${resultado.pastaDaExecucao}`);
    process.exitCode = resultado.codigo;
  } catch (erro) {
    if (erro instanceof ErroDeExecucao) return recusar(`${erro.name}: ${erro.message}`);
    console.error(`${erro.name}: ${erro.message}`);
    process.exitCode = CODIGO_DE_FALHA;
  } finally {
    desligar();
    if (montagem) await limparComAviso(montagem.limpar, (linha) => console.error(linha));
  }
}

await principal();
