// Plan builders for the validator tests.

export function partForTest(id, changes = {}) {
  return {
    id,
    role: "rule",
    task: `Do ${id}.`,
    done: "Tests green.",
    files: [`src/${id}/`],
    review: true,
    ...changes,
  };
}

export function planForTest(parts = [partForTest("a")], changes = {}) {
  return { format: 1, objective: "Deliver something.", check: "npm test", parts, ...changes };
}
