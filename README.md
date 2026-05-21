# ossorb

> Your AI agent just generated 2000 lines of WebSocket reconnection logic from scratch.
> `reconnecting-websocket` has been MIT-licensed, battle-tested, and production-hardened for 8 years.

**ossorb** finds proven OSS implementations, slices out exactly what you need, and absorbs it into your codebase — with full provenance tracking and minimal token waste.

Stop generating. Start absorbing.

## Install

```bash
npm install -g ossorb
```

Requires Node 20+ and a `GITHUB_TOKEN` environment variable.

## The Pipeline

Five phases. Each runs independently or chains together.

```
search → slice → summarize → plan → patch
```

### 1. Search — find repos, not code

```bash
ossorb search "websocket reconnect backoff" --language typescript
```

Searches GitHub for permissively licensed repos. Fetches README excerpts. You pick which repos to investigate. **No source code fetched yet.**

### 2. Slice — AST extraction, not full files

```bash
ossorb slice pladaria/reconnecting-websocket --budget normal
```

Fetches the file tree, parses source with AST extraction, and pulls only the symbols you need. Three budget modes control how much context you use:

| Budget | What you get | Token cost |
|--------|-------------|------------|
| `tiny` | Signatures only (function names + types) | ~200/file |
| `normal` | Exported symbol bodies | ~2K/file |
| `deep` | Full file contents | ~10K/file |

### 3. Summarize — dependency graph, cached

```bash
ossorb summarize pladaria/reconnecting-websocket
```

Builds a dependency graph. Identifies entry points, external deps, and integration hooks. **Cached per repo/commit** — run it twice, the second time is instant.

### 4. Plan — LLM writes the adaptation plan, you approve

```bash
ossorb plan pladaria/reconnecting-websocket --target src/lib
```

Sends summaries (not code) to an LLM. Gets back a structured plan: file moves, renames, import rewrites, dependency changes. You review and approve before anything touches your code.

Set `ANTHROPIC_API_KEY` for LLM-powered plans. Without it, you get a template to fill in manually.

### 5. Patch — deterministic transforms, not LLM tokens

```bash
ossorb patch pladaria/reconnecting-websocket --target src/lib
```

Creates a git branch. Applies the plan using **zero-LLM deterministic transforms**:
- Copy slices to target paths
- Rewrite imports
- Rename symbols
- Update package.json
- Run your formatter

Then runs compile and test checks. If they fail, **only the errors** go to the LLM — not the full codebase.

### Or run all 5 phases at once

```bash
ossorb run "websocket reconnect" --target src/lib --budget normal
```

## Token Philosophy

LLM sees: **intent + minimal code slices + errors**.

Tools handle: **search, slicing, copying, formatting, diffing**.

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   LLM sees   │     │ Tools handle │     │   Cached     │
├──────────────┤     ├──────────────┤     ├──────────────┤
│ Query intent │     │ GitHub search│     │ File trees   │
│ Dep graph    │     │ AST slicing  │     │ Symbol index │
│ Signatures   │     │ File copying │     │ Repo summary │
│ Compile errs │     │ Import rewrite│    │ Plans        │
│              │     │ Formatting   │     │              │
│              │     │ Git branching│     │              │
└──────────────┘     └──────────────┘     └──────────────┘
```

## License Safety

Permissive only by default. GPL and AGPL are blocked.

```bash
ossorb search "auth middleware" --license copyleft    # include MPL, LGPL
ossorb search "auth middleware" --license any          # no filter (careful)
```

Every absorbed file gets tracked in `.ossorb-manifest.yaml` with full provenance.

## Caching

Repo metadata, file trees, symbol indexes, and summaries are cached in `~/.ossorb/`. Commit-keyed entries never expire.

```bash
ossorb summarize owner/repo              # builds + caches
ossorb summarize owner/repo              # instant cache hit
ossorb summarize owner/repo --refresh    # force rebuild
```

## Development

```bash
git clone https://github.com/AnirudhPal/ossorb.git
cd ossorb
pnpm install
pnpm run build
node dist/cli.mjs search "your query"
```

## License

Apache-2.0
