// The commit message that merges a part into the integration. It lives here because whoever merges and whoever reconciles the resume
// (which looks for this commit to know whether the merge happened) must agree on it.

/** @param {string} idDaParte */
export const partMergeMessage = (idDaParte) => `junta a parte ${idDaParte}`;
