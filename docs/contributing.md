# Contributing to OSSorb

## Getting started

```bash
git clone git@github.com:neo-adopt/ossorb.git
cd ossorb
pnpm install
pnpm typecheck
pnpm build
pnpm test
```

## Project structure

- `src/cli.ts` — command definitions and phase orchestration
- `src/phases/` — search, slice, summarize, plan, and patch workflows
- `src/core/` — GitHub access, ranking, licensing, cache, types, and provenance
- `src/ast/` — source parsing, symbol discovery, dependency analysis, and slicing
- `src/transforms/` — deterministic file, import, symbol, and package transforms
- `src/utils/` — filesystem, git, prompt, and terminal helpers
- `docs/` — architecture, licensing, provenance, roadmap, and contribution guidance

## Positioning and copy

OSSorb is the product name; do not rename the repository, package, executable,
configuration namespace, or public interfaces. **The Don't Code Harness** is the
category tagline.

When documenting an intervention, keep the roles explicit:

1. The main coding agent requests permission to generate code.
2. OSSorb evaluates prior art and recommends a reuse path when the evidence supports
   it.
3. The user decides whether to reuse, inspect further, or override.

Use **Allow never** only for the main agent's specific redundant generation request.
Do not present it as a permission setting applied to OSSorb or as a universal ban on
new code. Qualify repository health, license, security, and compatibility claims with
the evidence actually available.

## Pull requests

- Keep one feature or fix per PR.
- Include tests for behavioral changes.
- Update copy-oriented examples when user-facing language changes.
- Update provenance documentation when attribution behavior changes.
- Run `pnpm typecheck`, `pnpm build`, and `pnpm test` before submitting.
