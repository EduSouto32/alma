// Quais partes já foram juntadas na integração, lendo o histórico do git: o commit de junção (autor da soulAgents, primeiro pai
// na linha da integração) é a prova da junção; o registro pode não ter chegado a gravá-la.
import { SOUL_AGENTS_EMAIL } from "../worktrees/soulAgentsIdentity.mjs";
import { runGit } from "../worktrees/runGit.mjs";
import { partMergeMessage } from "./mergeMessage.mjs";

/**
 * @param {{ raizDoRepo: string, base: string, branchDaIntegracao: string, idsDasPartes: string[], git?: typeof runGit }} dados
 * @returns {Promise<Set<string>>} os ids das partes com commit de junção em base..integração
 */
export async function readMergesInIntegration({ raizDoRepo, base, branchDaIntegracao, idsDasPartes, git = runGit }) {
  const saida = await git(
    ["log", "--first-parent", "--merges", "--format=%ae%x09%s", `${base}..refs/heads/${branchDaIntegracao}`, "--"],
    { cwd: raizDoRepo },
  );
  const assuntos = new Set();
  for (const linha of saida.split("\n")) {
    const [email, ...assunto] = linha.split("\t");
    if (email === SOUL_AGENTS_EMAIL) assuntos.add(assunto.join("\t"));
  }
  return new Set(idsDasPartes.filter((id) => assuntos.has(partMergeMessage(id))));
}
