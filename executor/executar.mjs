#!/usr/bin/env node
// node executor/executar.mjs <plano.json> [--base <ref>] [--seguir-no-limite]
// Roda o plano. Saída: 0 tudo pronto, 1 falhou, bloqueou, foi interrompido ou deu erro de infraestrutura,
// 3 parou pela cota, 2 uso errado ou plano recusado.
import { parseArgs } from "node:util";
import { executarPlano } from "./execucao/executarPlano.mjs";
import { montarAdaptadores } from "./montarAdaptadores.mjs";
import { lerPlano } from "./plano/lerPlano.mjs";
import { recusar, rodarComandoDoExecutor } from "./rodarComandoDoExecutor.mjs";

const USO = "Uso: node executor/executar.mjs <plano.json> [--base <ref>] [--seguir-no-limite]";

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

  await rodarComandoDoExecutor(async ({ raizDoRepo, pastaTemporaria, pastaDasExecucoes, sinal, avisar, aoTerminar }) => {
    const montagem = await montarAdaptadores({ plano });
    aoTerminar(montagem.limpar);
    for (const aviso of montagem.avisos) avisar(`Aviso: ${aviso}`);
    return executarPlano({
      plano,
      raizDoRepo,
      pastaTemporaria,
      pastaDasExecucoes,
      adaptadores: montagem.adaptadores,
      revisor: montagem.revisor,
      base: argumentos.values.base,
      seguirNoLimite: argumentos.values["seguir-no-limite"],
      sinal,
      avisar,
    });
  });
}

await principal();
