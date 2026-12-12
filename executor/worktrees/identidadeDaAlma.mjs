// A identidade dos commits do executor: autor e committer são sempre a alma, nunca o usuário da máquina.
// O executarGit já tira GIT_AUTHOR_* e GIT_COMMITTER_* do ambiente, que senão passariam por cima do -c.
export const EMAIL_DA_ALMA = "alma@alma.local";
export const IDENTIDADE_DA_ALMA = ["-c", "user.name=alma", "-c", `user.email=${EMAIL_DA_ALMA}`, "-c", "commit.gpgsign=false"];
