// The roles of a plan part and who executes each one, as in the "Quem faz o quê" (who does what) table of CLAUDE.md.
// A change in the table changes here too.

/**
 * revisaoObrigatoria: "an error loses data": the diff goes through the reviewer, no option.
 * divideComReserva: the role's parts alternate between the executor and the backup, even with quota to spare.
 * @typedef {{ executor: string, reserva: string | null, divideComReserva: boolean, escreve: boolean, revisaoObrigatoria: boolean, descricao: string }} Papel
 * @type {Readonly<Record<string, Papel>>}
 */
export const ROLES = Object.freeze({
  explorar: {
    executor: "gemini",
    reserva: "opencode",
    divideComReserva: true,
    escreve: false,
    revisaoObrigatoria: false,
    descricao: "explore the code, read-only",
  },
  front: {
    executor: "gemini",
    reserva: "implementer",
    divideComReserva: false,
    escreve: true,
    revisaoObrigatoria: false,
    descricao: "screen, component, screen state",
  },
  mecanico: {
    executor: "gemini",
    reserva: "implementer",
    divideComReserva: false,
    escreve: true,
    revisaoObrigatoria: false,
    descricao: "CRUD, simple endpoint, common tests, documentation, mechanical refactoring",
  },
  regra: {
    executor: "implementer",
    reserva: null,
    divideComReserva: false,
    escreve: true,
    revisaoObrigatoria: true,
    descricao: "back end with business rules, data, tax (fiscal), concurrency, integration or architecture",
  },
  "testes-de-dados": {
    executor: "tester",
    reserva: null,
    divideComReserva: false,
    escreve: true,
    revisaoObrigatoria: true,
    descricao: "code tests where an error loses data",
  },
});

/** @param {string} name */
export function roleExists(name) {
  return Object.hasOwn(ROLES, name);
}
