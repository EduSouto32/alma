// Quais partes da onda não podem rodar porque alguma parte de que dependem falhou ou ficou bloqueada (não pronta e não pendente).
// Dependência que só está pendente (parou pela cota) não bloqueia: a parte espera, ver partesAdiadasPorDependencia. Função pura.

/**
 * @param {string[]} onda ids das partes da onda
 * @param {{ id: string, dependeDe?: string[] }[]} partesDoPlano
 * @param {Map<string, string>} estados estado atual de cada parte
 * @returns {{ id: string, motivo: string }[]}
 */
export function partesBloqueadasPorDependencia(onda, partesDoPlano, estados) {
  const porId = new Map(partesDoPlano.map((parte) => [parte.id, parte]));
  const bloqueadas = [];
  for (const id of onda) {
    const naoProntas = (porId.get(id).dependeDe ?? []).filter((dependencia) => !["pronta", "pendente"].includes(estados.get(dependencia)));
    if (naoProntas.length > 0) {
      const lista = naoProntas.map((dependencia) => `"${dependencia}" (${estados.get(dependencia)})`).join(", ");
      bloqueadas.push({ id, motivo: `depende de ${lista}, que não ficou pronta` });
    }
  }
  return bloqueadas;
}
