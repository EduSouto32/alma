#!/usr/bin/env node
// node executor/validar.mjs <plano.json>: confere o plano e mostra as ondas. Sai com 1 se o plano não serve.

import { escolherExecutor } from "./execucao/escolherExecutor.mjs";
import { lerPlano } from "./plano/lerPlano.mjs";
import { PAPEIS } from "./plano/papeis.mjs";

const caminho = process.argv[2];
if (!caminho) {
  console.error("Uso: node executor/validar.mjs <plano.json>");
  process.exit(2);
}

const { plano, valido, erros, ondas } = await lerPlano(caminho);
if (!valido) {
  console.error(`Plano inválido (${erros.length} ${erros.length === 1 ? "erro" : "erros"}):`);
  for (const erro of erros) console.error(`- ${erro}`);
  process.exit(1);
}

// A divisão do plano, sem olhar a cota e supondo todos os executores disponíveis.
const disponiveis = Object.values(PAPEIS).flatMap(({ executor, reserva }) => (reserva ? [executor, reserva] : [executor]));
const porId = new Map(plano.partes.map((parte) => [parte.id, parte]));
console.log(`Plano válido: ${plano.partes.length} ${plano.partes.length === 1 ? "parte" : "partes"} em ${ondas.length} ${ondas.length === 1 ? "onda" : "ondas"}. Check: ${plano.check}`);
ondas.forEach((onda, indice) => {
  const partes = onda.map((id) => {
    const { executor } = escolherExecutor({ parte: porId.get(id), partes: plano.partes, decisao: null, disponiveis, gravado: null });
    return `${id} (${executor})`;
  });
  console.log(`Onda ${indice + 1}: ${partes.join(", ")}`);
});
