// Os papéis de uma parte do plano e quem executa cada um, como na tabela "Quem faz o quê" do CLAUDE.md.
// Uma mudança na tabela muda aqui junto.

/**
 * revisaoObrigatoria: "um erro perde dados": o diff passa pelo revisor, sem opção.
 * divideComReserva: as partes do papel se alternam entre o executor e a reserva, mesmo com folga na cota.
 * @typedef {{ executor: string, reserva: string | null, divideComReserva: boolean, escreve: boolean, revisaoObrigatoria: boolean, descricao: string }} Papel
 * @type {Readonly<Record<string, Papel>>}
 */
export const PAPEIS = Object.freeze({
  explorar: {
    executor: "gemini",
    reserva: "opencode",
    divideComReserva: true,
    escreve: false,
    revisaoObrigatoria: false,
    descricao: "explorar o código, só leitura",
  },
  front: {
    executor: "gemini",
    reserva: "implementador",
    divideComReserva: false,
    escreve: true,
    revisaoObrigatoria: false,
    descricao: "tela, componente, estado de tela",
  },
  mecanico: {
    executor: "gemini",
    reserva: "implementador",
    divideComReserva: false,
    escreve: true,
    revisaoObrigatoria: false,
    descricao: "CRUD, endpoint simples, testes comuns, documentação, refatoração mecânica",
  },
  regra: {
    executor: "implementador",
    reserva: null,
    divideComReserva: false,
    escreve: true,
    revisaoObrigatoria: true,
    descricao: "back com regra de negócio, dados, fiscal, concorrência, integração ou arquitetura",
  },
  "testes-de-dados": {
    executor: "testador",
    reserva: null,
    divideComReserva: false,
    escreve: true,
    revisaoObrigatoria: true,
    descricao: "testes de código em que um erro perde dados",
  },
});

/** @param {string} nome */
export function papelExiste(nome) {
  return Object.hasOwn(PAPEIS, nome);
}
