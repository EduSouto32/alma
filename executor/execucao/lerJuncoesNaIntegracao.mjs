// Quais partes já foram juntadas na integração, lendo o histórico do git: o commit de junção (autor da alma, primeiro pai
// na linha da integração) é a prova da junção; o registro pode não ter chegado a gravá-la.
import { EMAIL_DA_ALMA } from "../worktrees/identidadeDaAlma.mjs";
import { executarGit } from "../worktrees/executarGit.mjs";
import { mensagemDaJuncaoDaParte } from "./mensagemDaJuncao.mjs";

/**
 * @param {{ raizDoRepo: string, base: string, branchDaIntegracao: string, idsDasPartes: string[], git?: typeof executarGit }} dados
 * @returns {Promise<Set<string>>} os ids das partes com commit de junção em base..integração
 */
export async function lerJuncoesNaIntegracao({ raizDoRepo, base, branchDaIntegracao, idsDasPartes, git = executarGit }) {
  const saida = await git(
    ["log", "--first-parent", "--merges", "--format=%ae%x09%s", `${base}..refs/heads/${branchDaIntegracao}`, "--"],
    { cwd: raizDoRepo },
  );
  const assuntos = new Set();
  for (const linha of saida.split("\n")) {
    const [email, ...assunto] = linha.split("\t");
    if (email === EMAIL_DA_ALMA) assuntos.add(assunto.join("\t"));
  }
  return new Set(idsDasPartes.filter((id) => assuntos.has(mensagemDaJuncaoDaParte(id))));
}
