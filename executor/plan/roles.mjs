// The roles of a plan part and who executes each one, as in the table of who does what in docs/orchestration.md.
// A change in the table changes here too.

/**
 * reviewRequired: "an error loses data": the diff goes through the reviewer, no option.
 * splitWithBackup: the role's parts alternate between the executor and the backup, even with quota to spare.
 * @typedef {{ executor: string, backup: string | null, splitWithBackup: boolean, writes: boolean, reviewRequired: boolean, description: string }} Role
 * @type {Readonly<Record<string, Role>>}
 */
export const ROLES = Object.freeze({
  explore: {
    executor: "gemini",
    backup: "opencode",
    splitWithBackup: true,
    writes: false,
    reviewRequired: false,
    description: "explore the code, read-only",
  },
  front: {
    executor: "gemini",
    backup: "implementer",
    splitWithBackup: false,
    writes: true,
    reviewRequired: false,
    description: "screen, component, screen state",
  },
  mechanical: {
    executor: "gemini",
    backup: "implementer",
    splitWithBackup: false,
    writes: true,
    reviewRequired: false,
    description: "CRUD, simple endpoint, common tests, documentation, mechanical refactoring",
  },
  rule: {
    executor: "implementer",
    backup: null,
    splitWithBackup: false,
    writes: true,
    reviewRequired: true,
    description: "back end with business rules, data, tax (fiscal), concurrency, integration or architecture",
  },
  "data-tests": {
    executor: "tester",
    backup: null,
    splitWithBackup: false,
    writes: true,
    reviewRequired: true,
    description: "code tests where an error loses data",
  },
});

/** @param {string} name */
export function roleExists(name) {
  return Object.hasOwn(ROLES, name);
}
