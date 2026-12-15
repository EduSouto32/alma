// Plan builders for the validator tests.

export function partForTest(id, changes = {}) {
  return {
    id,
    papel: "regra",
    tarefa: `Do ${id}.`,
    pronto: "Tests green.",
    arquivos: [`src/${id}/`],
    revisar: true,
    ...changes,
  };
}

export function planForTest(partes = [partForTest("a")], changes = {}) {
  return { formato: 1, objetivo: "Deliver something.", check: "npm test", partes, ...changes };
}
