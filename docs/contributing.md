# Contributing to OSSORB

## Getting Started

```bash
# Clone the repo
git clone https://github.com/AnirudhPal/ossorb.git
cd ossorb

# Install dependencies
pnpm install

# Build all packages
pnpm build

# Run the MCP server locally
cd apps/mcp-server && pnpm start
```

## Project Structure

- `packages/core` - Shared types, interfaces, errors
- `packages/github-search` - GitHub API search provider
- `packages/ranking-engine` - Result ranking algorithms
- `packages/license-engine` - License detection and compatibility
- `packages/provenance` - Attribution tracking
- `packages/ast-extraction` - Code symbol extraction
- `packages/embeddings` - Semantic search (vector similarity)
- `packages/adapters/*` - Agent-specific formatters
- `apps/mcp-server` - MCP server (main integration point)
- `apps/cli` - Command-line interface
- `apps/vscode-extension` - VSCode extension

## Adding a Search Provider

1. Create a new package in `packages/` (e.g., `packages/gitlab-search`)
2. Implement the search interface from `@ossorb/core`
3. Add it as a dependency to `apps/mcp-server` and `apps/cli`
4. Register it in the search tool handler

## Adding an Agent Adapter

1. Create a new directory in `packages/adapters/` (e.g., `packages/adapters/gemini`)
2. Implement the `AgentAdapter` interface from `@ossorb/adapter-cursor`
3. Export the adapter class

## Development

```bash
# Type check everything
pnpm typecheck

# Run tests
pnpm test

# Build a specific package
pnpm --filter @ossorb/core build
```

## Pull Requests

- One feature per PR
- Include tests for new functionality
- Update provenance docs if changing attribution logic
- Run `pnpm typecheck` before submitting
