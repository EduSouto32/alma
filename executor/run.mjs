#!/usr/bin/env node
// node executor/run.mjs <plano.json> [--base <ref>] [--seguir-no-limite]
// Roda o plano. Saída: 0 tudo pronto, 1 falhou, bloqueou, foi interrompido ou deu erro de infraestrutura,
// 3 parou pela cota, 2 uso errado ou plano recusado.
import { parseArgs } from "node:util";
import { runPlan } from "./execution/runPlan.mjs";
import { buildAdapters } from "./buildAdapters.mjs";
import { readPlan } from "./plan/readPlan.mjs";
import { recusar, runExecutorCommand } from "./runExecutorCommand.mjs";

const USO = "Uso: node executor/run.mjs <plano.json> [--base <ref>] [--seguir-no-limite]";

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

  const { plano, valido, erros } = await readPlan(caminhoDoPlano);
  if (!valido) return recusar(`Plano inválido:\n${erros.map((erro) => `- ${erro}`).join("\n")}`);

  await runExecutorCommand(async ({ raizDoRepo, pastaTemporaria, executionsFolder, sinal, avisar, aoTerminar }) => {
    const montagem = await buildAdapters({ plano });
    aoTerminar(montagem.limpar);
    for (const aviso of montagem.avisos) avisar(`Aviso: ${aviso}`);
    return runPlan({
      plano,
      raizDoRepo,
      pastaTemporaria,
      executionsFolder,
      adaptadores: montagem.adaptadores,
      reviewer: montagem.reviewer,
      base: argumentos.values.base,
      seguirNoLimite: argumentos.values["seguir-no-limite"],
      sinal,
      avisar,
    });
  });
}

await principal();
