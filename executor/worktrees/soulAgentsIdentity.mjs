// A identidade dos commits do executor: autor e committer são sempre a soulAgents, nunca o usuário da máquina.
// O runGit já tira GIT_AUTHOR_* e GIT_COMMITTER_* do ambiente, que senão passariam por cima do -c.
export const SOUL_AGENTS_EMAIL = "soul-agents@soul-agents.local";
export const SOUL_AGENTS_IDENTITY = ["-c", "user.name=soul-agents", "-c", `user.email=${SOUL_AGENTS_EMAIL}`, "-c", "commit.gpgsign=false"];
