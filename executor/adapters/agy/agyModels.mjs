// O modelo do Gemini de cada modo, sempre dito ao agy: sem --model ele usa o padrão dele, que muda sem a soulAgents saber.
// Leitura é volume e vai no Hydrogen, leve e rápido; escrever código vai no Neon, o forte dele em programação com agentes.

export const AGY_MODEL = Object.freeze({ leitura: "gemini-4-hydrogen-high", implementacao: "gemini-4-neon-high" });
