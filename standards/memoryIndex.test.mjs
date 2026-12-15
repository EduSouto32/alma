import assert from "node:assert/strict";
import { test } from "node:test";
import { withConflictLine, mergeIndex } from "./memoryIndex.mjs";

test("appends the missing lines at the end, in order, without duplicating", () => {
  const current = "# Memory\n- [A](a.md) — one\n";
  const arrived = "# Memory\n- [B](b.md) — two\n- [A](a.md) — one\n- [C](c.md) — three\n";
  assert.equal(mergeIndex(current, arrived), "# Memory\n- [A](a.md) — one\n- [B](b.md) — two\n- [C](c.md) — three\n");
});

test("equal indexes change nothing", () => {
  const text = "- [A](a.md)\n";
  assert.equal(mergeIndex(text, text), text);
});

test("what arrives in an empty folder becomes the index", () => {
  assert.equal(mergeIndex("", "- [A](a.md)\n"), "- [A](a.md)\n");
});

test("ignores blank lines and differences in line endings or spaces", () => {
  assert.equal(mergeIndex("- [A](a.md)\n", "\n  - [A](a.md)  \r\n\n"), "- [A](a.md)\n");
});

test("adds the line break when the current index ends without one", () => {
  assert.equal(mergeIndex("- [A](a.md)", "- [B](b.md)"), "- [A](a.md)\n- [B](b.md)\n");
});

test("conflict: reuses the description of the original's line, with the link replaced and (conflict) at the end", () => {
  const index = "- [Fact](fact.md) — what it says\n";
  assert.equal(
    withConflictLine(index, "fact.md", "fact.conflict-1.md"),
    "- [Fact](fact.md) — what it says\n- [Fact](fact.conflict-1.md) — what it says (conflict)\n",
  );
});

test("conflict without the original's line in the index: a simple line; repeating does not duplicate", () => {
  const once = withConflictLine("", "fact.md", "fact.conflict-1.md");
  assert.equal(once, "- [fact.conflict-1.md](fact.conflict-1.md) (conflict)\n");
  assert.equal(withConflictLine(once, "fact.md", "fact.conflict-1.md"), once);
});
