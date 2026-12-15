// The identity of the executor's commits: author and committer are always soul-agents, never the machine's user.
// runGit already removes GIT_AUTHOR_* and GIT_COMMITTER_* from the environment, which would otherwise override the -c.
export const SOUL_AGENTS_EMAIL = "soul-agents@soul-agents.local";
export const SOUL_AGENTS_IDENTITY = ["-c", "user.name=soul-agents", "-c", `user.email=${SOUL_AGENTS_EMAIL}`, "-c", "commit.gpgsign=false"];
