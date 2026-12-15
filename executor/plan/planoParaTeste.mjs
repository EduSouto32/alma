// Montadores de plano para os testes do validador.

export function parteParaTeste(id, mudancas = {}) {
  return {
    id,
    papel: "regra",
    tarefa: `Faça ${id}.`,
    pronto: "Testes verdes.",
    arquivos: [`src/${id}/`],
    revisar: true,
    ...mudancas,
  };
}

export function planoParaTeste(partes = [parteParaTeste("a")], mudancas = {}) {
  return { formato: 1, objetivo: "Entregar algo.", check: "npm test", partes, ...mudancas };
}
