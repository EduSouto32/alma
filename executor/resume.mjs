#!/usr/bin/env node
// node executor/resume.mjs <execucao> [--refazer <parte>]... [--seguir-no-limite]
// Continua uma execução que parou, com o plano que ela guardou. Mesmos códigos de saída do executar.mjs:
// 0 tudo pronto, 1 falhou, bloqueou, foi interrompido ou deu erro de infraestrutura, 3 parou pela cota,
// 2 uso errado ou retomada recusada (execução concluída, sem plano, plano que não bate com o registro).
import { parseArgs } from "node:util";
import { resumeExecution } from "./execution/resumeExecution.mjs";
import { buildAdapters } from "./buildAdapters.mjs";
import { recusar, runExecutorCommand } from "./runExecutorCommand.mjs";

const USO = "Uso: node executor/resume.mjs <execucao> [--refazer <parte>]... [--seguir-no-limite]";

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

  await runExecutorCommand(({ raizDoRepo, pastaTemporaria, executionsFolder, sinal, avisar, aoTerminar }) =>
    resumeExecution({
      id,
      refazer: argumentos.values.refazer,
      seguirNoLimite: argumentos.values["seguir-no-limite"],
      raizDoRepo,
      pastaTemporaria,
      executionsFolder,
      montar: async (plano) => {
        const montagem = await buildAdapters({ plano });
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
