// The two OpenCode profiles: model, permissions and notice go together, so a model that logs never runs with the other's material.
// Owner's decisions (2026-12-12): the permissions are configuration only, with no system sandbox, so no profile has a terminal,
// write or content search (the search would get around the secrets list).
import { PINNED_NOTICE, PUBLIC_NOTICE } from "./pinnedNotice.mjs";
import { PRIVATE_CONFIG, PRIVATE_MODEL } from "./privateConfig.mjs";

/** @typedef {{ model: string, configuration: object, warning: string }} OpencodeProfile */

/** The provider does not store or train on the data: it serves any code. No web. */
export const PRIVATE_PROFILE = Object.freeze({ model: PRIVATE_MODEL, configuration: PRIVATE_CONFIG, warning: PINNED_NOTICE });

/** NVIDIA logs everything it receives: only material that is already public. Reads web pages. */
export const PUBLIC_PROFILE = Object.freeze({
  model: "opencode/nemotron-3.5-super-vl-free",
  warning: PUBLIC_NOTICE,
  configuration: Object.freeze({
    ...PRIVATE_CONFIG,
    permission: Object.freeze({ ...PRIVATE_CONFIG.permission, webfetch: "allow" }),
  }),
});
