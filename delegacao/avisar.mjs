// Gancho PostToolUse do Claude: avisa a sessão principal que está explorando ou escrevendo muito sem delegar.
// Só avisa, nunca bloqueia. Instalado em toda conta pela sincronização (padroes/ganchoDeDelegacao.mjs).
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { avisoDaChamada } from "./avisoDaChamada.mjs";

try {
  const chamada = JSON.parse(readFileSync(0, "utf8"));
  const aviso = avisoDaChamada(chamada, { pasta: join(tmpdir(), "alma-delegacao"), agora: Date.now() });
  if (aviso) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: "PostToolUse", additionalContext: aviso } }));
} catch (erro) {
  // Código 1 não bloqueia a ferramenta: o Claude Code só mostra o erro.
  console.error(`Aviso de delegação falhou: ${erro.message}`);
  process.exitCode = 1;
}
