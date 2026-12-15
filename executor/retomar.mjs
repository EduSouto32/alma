#!/usr/bin/env node
// node executor/retomar.mjs <execucao> [--refazer <parte>]... [--seguir-no-limite]
// Continua uma execução que parou, com o plano que ela guardou. Mesmos códigos de saída do executar.mjs:
// 0 tudo pronto, 1 falhou, bloqueou, foi interrompido ou deu erro de infraestrutura, 3 parou pela cota,
// 2 uso errado ou retomada recusada (execução concluída, sem plano, plano que não bate com o registro).
import { parseArgs } from "node:util";
import { retomarExecucao } from "./execution/retomarExecucao.mjs";
import { montarAdaptadores } from "./montarAdaptadores.mjs";
import { recusar, rodarComandoDoExecutor } from "./rodarComandoDoExecutor.mjs";

const USO = "Uso: node executor/retomar.mjs <execucao> [--refazer <parte>]... [--seguir-no-limite]";

async function principal() {
  let argumentos;
  try {
    argumentos = parseArgs({
      allowPositionals: true,
      options: { refazer: { type: "string", multiple: true, default: [] }, "seguir-no-limite": { type: "boolean", default: false } },
    });
  } catch (erro) {
    return recusar(`${erro.message}\n${USO}`);
  }
  const [id, ...sobra] = argumentos.positionals;
  if (!id || sobra.length > 0) return recusar(USO);

  await rodarComandoDoExecutor(({ raizDoRepo, pastaTemporaria, pastaDasExecucoes, sinal, avisar, aoTerminar }) =>
    retomarExecucao({
      id,
      refazer: argumentos.values.refazer,
      seguirNoLimite: argumentos.values["seguir-no-limite"],
      raizDoRepo,
      pastaTemporaria,
      pastaDasExecucoes,
      montar: async (plano) => {
        const montagem = await montarAdaptadores({ plano });
        aoTerminar(montagem.limpar);
        for (const aviso of montagem.avisos) avisar(`Aviso: ${aviso}`);
        return montagem;
      },
      sinal,
      avisar,
    }),
  );
}

await principal();
