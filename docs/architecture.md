# Architecture

## Product role

OSSorb is **The Don't Code Harness**: an intervention and reuse layer between a
coding agent's intent and a new implementation. The main coding agent proposes work;
OSSorb gathers evidence from open source and prepares a reuse path; the user makes the
final decision.

"Allow never" refers to the main agent's specific, unnecessary code-generation
request. It is a recommendation expressed by the surrounding harness or user
workflow, not a permission applied to OSSorb itself. The current CLI preserves user
control through candidate selection and explicit plan approval.

## Intervention boundary

```text
+------------------------------------------------------------+
| Main coding agent                                          |
| Proposes an implementation before writing it               |
+------------------------------+-----------------------------+
                               |
                               v
+------------------------------------------------------------+
| OSSorb — The Don't Code Harness                            |
| Search -> slice -> summarize -> plan                       |
| Presents candidates, repository metadata, code structure,  |
| dependencies, license assessment, and integration details  |
+------------------------------+-----------------------------+
                               |
                               v
+------------------------------------------------------------+
| User decision                                              |
| Reuse a candidate | inspect alternatives | allow custom code|
+------------------------------+-----------------------------+
                               |
                    approved reuse only
                               v
+------------------------------------------------------------+
| Patch + provenance                                         |
| Apply reviewed transforms on a git branch and record origin|
+------------------------------------------------------------+
```

OSSorb does not currently introduce a new global permission primitive. Agent hosts
can use its evidence to implement an intervention, while the CLI exposes the same
decision as a reviewable sequence.

## Runtime components

```text
src/cli.ts
  -> phases/search.ts       -> core/github.ts + core/rank.ts + core/license.ts
  -> phases/slice.ts        -> ast/* + core/github.ts + core/budget.ts
  -> phases/summarize.ts    -> dependency and integration summaries
  -> phases/plan.ts         -> target context + reviewable adaptation plan
  -> phases/patch.ts        -> transforms/* + git checks + provenance
  -> audit                  -> core/provenance.ts + core/license.ts
```

The CLI commands and their flags are the public interaction surface. Phase results and
plans use the types in `src/core/types.ts`; this positioning does not change those
contracts.

## Evidence flow

1. **Search:** query GitHub and filter by the selected license policy.
2. **Rank:** score candidate repository metadata using popularity, recency, and the
   detected license category.
3. **Slice:** resolve a commit, select relevant files, and AST-extract code within the
   requested context budget.
4. **Summarize:** build a dependency graph and identify entry points, external
   dependencies, and integration hooks.
5. **Plan:** compare the source summary with target-project context and produce a
   reviewable adaptation plan.
6. **Approve:** ask the user before modifying the target repository.
7. **Patch:** create a branch, apply deterministic transforms, record provenance, and
   run the configured compile and test checks.

Repository metadata and automated analysis are evidence, not guarantees of fit,
security, maintenance, or legal compatibility. The user reviews the candidate and its
source material before approving reuse.
