// Default deadlines for an AI call. Reading (exploring, reviewing) is fast: a stuck agent there must not hold up delivery.
// Writing can take longer, because a part that writes a screen or a use case easily passes 10 minutes.
export const READ_TIMEOUT_MS = 300_000;
export const WRITE_TIMEOUT_MS = 900_000;
