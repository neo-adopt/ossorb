# OSSorb

## The Don't Code Harness

**Coding is done... because GitHub is.**

Your coding agent is ready to write another implementation. OSSorb checks whether the
open-source ecosystem already has one and intervenes before redundant code becomes
your maintenance problem.

OSSorb sits between intent and implementation. It searches for existing solutions,
extracts the relevant surface, summarizes integration points, and prepares an
adaptation plan with provenance. When the evidence supports reuse, OSSorb recommends:

> **Allow never** — for this unnecessary code-generation request.

The recommendation targets the main coding agent's proposed work, not OSSorb. You
remain the decision-maker: inspect the evidence, reuse an existing solution, or let
the agent proceed when custom code is warranted.

## The Intervention

The interaction has three distinct roles:

1. **Requester:** the main coding agent proposes new code.
2. **Intervention layer:** OSSorb checks prior art and presents evidence for reuse.
3. **Decision-maker:** you choose reuse, further inspection, or an override.

The following transcript is illustrative; candidate evidence should come from the
actual repository and selected license policy.

```text
TASK
Add retry behavior to the ingestion client

MAIN CODING AGENT REQUEST
1. Create src/network/retry.ts
2. Add exponential backoff and jitter
3. Add unit tests
4. Update the ingestion client

┌─ OSSorb intervention ───────────────────────────────────────────┐
│ Target: code-generation request from the main coding agent      │
│                                                                │
│ Existing solution found: <compatible-retry-package>             │
│ Functional fit: backoff, jitter, cancellation                   │
│ License: compatible under the selected policy                   │
│ Repository fit: target runtime matches                          │
│ Integration: 1 dependency + a small adapter                     │
│                                                                │
│ OSSorb recommends: ALLOW NEVER                                  │
│ Do not let the main agent generate this retry implementation.   │
│                                                                │
│ [Use existing solution]  [Inspect evidence]  [Allow once]       │
└────────────────────────────────────────────────────────────────┘
```

"Allow never" is a recommendation about the specific redundant generation request.
It is not a global ban on new code, and it does not remove your ability to override.

## How OSSorb Works

1. **The agent proposes work.** Capture the implementation intent before code is
   generated.
2. **OSSorb checks prior art.** Search GitHub under a selected license policy and rank
   candidates using repository metadata.
3. **OSSorb inspects the candidate.** Resolve its tree, AST-extract relevant symbols,
   and summarize dependencies and integration hooks.
4. **OSSorb prepares reuse.** Produce a reviewable adaptation plan, then apply
   deterministic transforms only after approval.
5. **You decide.** Reuse the candidate, inspect alternatives, or allow custom work.

The CLI exposes that evidence pipeline as five commands. A coding harness or human
operator decides when to invoke OSSorb before implementation begins.

```text
search → slice → summarize → plan → patch
```

## Install

```bash
npm install -g ossorb
```

Requires Node 20+ and a `GITHUB_TOKEN` environment variable.

## Quickstart

Before asking an agent to implement WebSocket reconnection from scratch, search for
prior art:

```bash
ossorb search "websocket reconnect backoff" --language typescript
```

Choose a candidate from the evidence, inspect only the relevant code, then prepare a
reviewable adaptation:

```bash
ossorb slice pladaria/reconnecting-websocket --budget normal
ossorb summarize pladaria/reconnecting-websocket
ossorb plan pladaria/reconnecting-websocket --target src/lib
ossorb patch pladaria/reconnecting-websocket --target src/lib
```

Or run the five phases interactively:

```bash
ossorb run "websocket reconnect" --target src/lib --budget normal
```

## The Evidence Pipeline

Each phase runs independently or chains into the next.

### 1. Search — find candidates, not proof

```bash
ossorb search "websocket reconnect backoff" --language typescript
```

Searches GitHub under the selected license policy, fetches README excerpts, and ranks
repository candidates using metadata such as stars, recency, and detected license.
Search results are evidence to inspect, not a guarantee of suitability. No source code
is fetched during this phase.

### 2. Slice — inspect the relevant surface

```bash
ossorb slice pladaria/reconnecting-websocket --budget normal
```

Fetches the file tree, parses source with AST extraction, and pulls the symbols that
fit the selected context budget:

| Budget   | What you get           | Approximate token cost |
| -------- | ---------------------- | ---------------------- |
| `tiny`   | Signatures only        | ~200/file              |
| `normal` | Exported symbol bodies | ~2K/file               |
| `deep`   | Full file contents     | ~10K/file              |

### 3. Summarize — map dependencies and hooks

```bash
ossorb summarize pladaria/reconnecting-websocket
```

Builds a dependency graph and identifies entry points, external dependencies, and
integration hooks. Summaries are cached by repository and commit.

### 4. Plan — review the adaptation

```bash
ossorb plan pladaria/reconnecting-websocket --target src/lib
```

Produces a structured plan covering file moves, renames, import rewrites, dependency
changes, and test expectations. You approve the plan before OSSorb changes the target
repository.

Set `ANTHROPIC_API_KEY` for LLM-assisted plans. Without it, OSSorb produces a template
for manual review.

### 5. Patch — apply deterministic transforms

```bash
ossorb patch pladaria/reconnecting-websocket --target src/lib
```

Creates a git branch, applies the approved plan, writes provenance, formats the
result, and runs compile and test checks. The transforms themselves do not consume
LLM tokens.

## What the Model Sees

OSSorb keeps model context focused on intent, minimal code slices, dependency
structure, and relevant errors. Repository search, slicing, copying, formatting, and
diffing stay in tools.

```text
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│ Model context    │     │ Tooling          │     │ Cached           │
├──────────────────┤     ├──────────────────┤     ├──────────────────┤
│ Query intent     │     │ GitHub search    │     │ File trees       │
│ Dependency graph│     │ AST slicing      │     │ Symbol indexes   │
│ Signatures       │     │ File transforms │     │ Repo summaries   │
│ Relevant errors │     │ Git operations   │     │ Plans            │
└──────────────────┘     └──────────────────┘     └──────────────────┘
```

## License Policy and Provenance

The default search policy includes recognized permissive licenses. Use the CLI flags
to widen the policy deliberately:

```bash
ossorb search "auth middleware" --license copyleft
ossorb search "auth middleware" --license any
```

License metadata is an assessment input, not legal advice. Review the source license
and your obligations before reuse. OSSorb records absorbed files in
`.ossorb-manifest.yaml` with their repository, commit, source path, license field, and
extraction time. Verify that field against the source before reuse.

See [Licensing](docs/licensing.md) and [Provenance](docs/provenance.md) for details.

## Development

```bash
git clone git@github.com:neo-adopt/ossorb.git
cd ossorb
pnpm install
pnpm typecheck
pnpm test
```

See [Contributing](docs/contributing.md) and [Architecture](docs/architecture.md).

## License

Apache-2.0
