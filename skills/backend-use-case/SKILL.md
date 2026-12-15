---
name: backend-use-case
description: Creates or changes a backend use case (endpoint, command, query, job) following the layers and CQRS standard. Use when adding a new write or read operation to a backend, or when moving a rule out of a controller into its proper place.
---

# Backend use case

The rules are in the global `CLAUDE.md`, under "Backend: layers and CQRS". This skill is the checklist for applying them without missing anything.

## 1. Before writing

- Find the most recent use case in the same area (`git log --format=%ad --date=short -- <folder>`) and use it as the model: namespace, suffixes, handler registration, validator wiring, transaction, audit. Where the project diverges from this skill, the project wins.
- Writes are Commands, reads are Queries. An operation that writes and returns a listing is two use cases.
- Describe the use case in one sentence. If the sentence needs "and", it is two.

## 2. Where each file goes

```
<Area>/Commands/<VerbThing>/   <VerbThing>Command, <VerbThing>Handler, <VerbThing>Validator
<Area>/Queries/<VerbThing>/    <VerbThing>Query, <VerbThing>Handler, <VerbThing>Validator, the read model
```

A piece only this use case uses (a large step, a calculation) stays in the same folder, one file per piece. It moves up to the domain when a second use case needs it, not before. The endpoint goes in the area's controller. Tests mirror the folder.

## 3. Each layer's role

- **Endpoint:** receives, passes to the handler, returns. Maps business errors to HTTP status codes. No rules.
- **Validator:** input format (required, size, range, format). Database checks only for uniqueness, and only if the project already does that.
- **Handler:** loads, checks whether the user may act on *this* resource (owner, team, tenant), calls the domain, saves, audits. Calculation does not live in the handler.
- **Entity:** guards the invariants. State changes go through methods named after the business action, not public setters.
- **Repository or query:** the Query projects only the fields the screen uses, with a limit or pagination, without N+1, and without loading the write entity. Check that an index exists for the filter and the sort.
- **Return:** a Command returns the id or the minimum result. No DTO carries a hash, secret or key.
- Clock and external services come in through injection (`TimeProvider`, an interface), so the rule is testable.

## 4. Errors

An expected business error uses the type the project already has for it. An unexpected error bubbles up with context. No generic `catch` that swallows the exception, no retry that hides the cause.

## 5. Minimum tests

- **Handler:** the happy path; permission denied (another user or another tenant); a resource that does not exist; each business rule violated.
- **Validator:** each rule at its exact limit (empty, the maximum, the maximum + 1).
- **Entity:** each invariant rejects the invalid state.
- **Query:** returns only what belongs to the requester; does not return sensitive fields.
- **Endpoint**, if the project has integration tests: one success and one error, with the right status.

## 6. Done when

- The project's build and tests ran now, the way CI runs them, and the output was read.
- The migration, if there is one, was applied and reverted on a test database.
- The file tree you created passes review: one responsibility per file, right layer, names in the domain's language.
