import assert from "node:assert/strict";
import { test } from "node:test";
import { lerCotaDoAgy } from "./cotaDoAgy.mjs";

function agyJson(groups) {
  return JSON.stringify({ command: { data: { groups } } });
}

test("converte remaining_fraction em porcentagem usada arredondada para 5h e semana", () => {
  const texto = agyJson([
    {
      name: "Claude Models",
      buckets: [{ id: "claude-5h", remaining_fraction: 0.5 }],
    },
    {
      name: "Gemini Models",
      buckets: [
        { id: "gemini-5h", remaining_fraction: 0.2 },
        { id: "gemini-weekly", remaining_fraction: 0.21 },
      ],
    },
  ]);

  assert.deepEqual(lerCotaDoAgy(texto), { sessao: 80, semana: 79 });
});

test("trata os extremos 1 (0% usado) e 0 (100% usado)", () => {
  const texto = agyJson([
    {
      name: "Gemini Models",
      buckets: [
        { id: "gemini-5h", remaining_fraction: 1 },
        { id: "gemini-weekly", remaining_fraction: 0 },
      ],
    },
  ]);

  const resultado = lerCotaDoAgy(texto);
  assert.deepEqual(resultado, { sessao: 0, semana: 100 });
  assert.equal(Object.is(resultado.sessao, -0), false);
});

test("arredonda frações intermediárias com Math.round((1 - fração) * 100)", () => {
  const texto = agyJson([
    {
      name: "Gemini Models",
      buckets: [
        { id: "gemini-5h", remaining_fraction: 0.204 },
        { id: "gemini-weekly", remaining_fraction: 0.206 },
      ],
    },
  ]);

  assert.deepEqual(lerCotaDoAgy(texto), { sessao: 80, semana: 79 });
});

test("grupo Gemini Models ausente ou sem buckets esperados devolve null", () => {
  assert.equal(
    lerCotaDoAgy(agyJson([{ name: "Outros", buckets: [{ id: "gemini-5h", remaining_fraction: 0.5 }] }])),
    null,
  );
  assert.equal(lerCotaDoAgy(agyJson([{ name: "Gemini Models", buckets: [] }])), null);
  assert.equal(lerCotaDoAgy(agyJson([{ name: "Gemini Models" }])), null);
});

test("se apenas um dos buckets existir, o ausente vira null", () => {
  const texto = agyJson([
    {
      name: "Gemini Models",
      buckets: [{ id: "gemini-5h", remaining_fraction: 0.35 }],
    },
  ]);

  assert.deepEqual(lerCotaDoAgy(texto), { sessao: 65, semana: null });
});

test("JSON inválido, vazio ou estrutura incompleta devolve null sem lançar exceção", () => {
  for (const texto of ["{invalido", "", "   ", null, undefined, "null", "{}", '{"command":{}}']) {
    assert.equal(lerCotaDoAgy(texto), null);
  }
});
