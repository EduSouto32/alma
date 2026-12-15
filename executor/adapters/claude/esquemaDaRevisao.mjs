// O esquema JSON que o revisor é obrigado a seguir na resposta (--json-schema), e os vereditos e modos que existem.

export const VEREDITOS = Object.freeze(["PASSOU", "FALHOU", "NAO_PROVADO"]);
export const MODOS_DE_REVISAO = Object.freeze(["normal", "adversarial", "re-revisao"]);

export const ESQUEMA_DA_REVISAO = Object.freeze({
  type: "object",
  properties: {
    veredito: { type: "string", enum: [...VEREDITOS] },
    achados: {
      type: "array",
      items: {
        type: "object",
        properties: {
          arquivo: { type: "string" },
          linha: { type: ["integer", "null"], minimum: 1, description: "a linha (1 ou mais), ou null se não há uma" },
          defeito: { type: "string", description: "o defeito e o cenário que quebra" },
          correcao: { type: "string", description: "a correção sugerida, em uma linha" },
          bloqueia: { type: "boolean", description: "true só se o defeito impede a parte de ser aceita (ver o critério no prompt)" },
        },
        required: ["arquivo", "linha", "defeito", "correcao", "bloqueia"],
        additionalProperties: false,
      },
    },
    naoConferido: { type: "string", description: "o que não deu para conferir, ou vazio" },
  },
  required: ["veredito", "achados", "naoConferido"],
  additionalProperties: false,
});

/** Os tetos dos textos da resposta: passou deles, o texto é cortado (ver normalizarRevisao). */
export const LIMITES_DE_TEXTO = Object.freeze({ arquivo: 300, defeito: 1_000, correcao: 1_000, naoConferido: 2_000 });
