// Quais partes da onda esperam porque alguma parte de que dependem ficou pendente (parou pela cota), e por qual. Função pura.

/**
 * @param {string[]} ids partes candidatas, já sem as bloqueadas
 * @param {{ id: string, dependeDe?: string[] }[]} partesDoPlano
 * @param {Map<string, string>} estados estado atual de cada parte
 * @returns {{ id: string, motivo: string }[]}
 */
export function partesAdiadasPorDependencia(ids, partesDoPlano, estados) {
  const porId = new Map(partesDoPlano.map((parte) => [parte.id, parte]));
  const adiadas = [];
  for (const id of ids) {
    const pendentes = (porId.get(id).dependeDe ?? []).filter((dependencia) => estados.get(dependencia) === "pendente");
    if (pendentes.length > 0) {
      adiadas.push({ id, motivo: `espera ${pendentes.map((dependencia) => `"${dependencia}"`).join(", ")}, pendente pela cota` });
    }
  }
  return adiadas;
}
