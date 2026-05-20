# Architecture

## Overview

OSSORB is a monorepo built with pnpm workspaces and Turborepo. It provides implementation retrieval infrastructure for AI coding agents.

## Layer Diagram

```
+---------------------------------------------------+
|               Agent Environment                   |
|  Cursor / Claude Code / Codex / OpenCode          |
+-------------------------+-------------------------+
                          |
                          v
+---------------------------------------------------+
|                    OSSORB MCP                     |
|                                                   |
|  - oss_search     (find implementations)          |
|  - oss_extract    (pull relevant code)            |
|  - oss_absorb     (adapt to codebase)             |
|  - oss_audit      (check provenance)              |
+-------------------------+-------------------------+
                          |
                          v
+---------------------------------------------------+
|                OSS Retrieval Layer                 |
|                                                   |
|  GitHub APIs / Repo indexes / AST extraction      |
|  Embeddings / License detection                   |
+---------------------------------------------------+
```

## Package Dependencies

```
@ossorb/mcp-server
  -> @ossorb/core
  -> @ossorb/github-search -> @ossorb/core
  -> @ossorb/ranking-engine -> @ossorb/core
  -> @ossorb/license-engine -> @ossorb/core
  -> @ossorb/provenance -> @ossorb/core
  -> @ossorb/ast-extraction -> @ossorb/core

@ossorb/cli
  -> (same deps as mcp-server)

@ossorb/embeddings -> @ossorb/core

@ossorb/adapter-* -> @ossorb/core
```

## Data Flow

1. **Search**: User query -> GitHub API -> Raw results
2. **Filter**: Raw results -> License engine -> Compliant results
3. **Rank**: Compliant results -> Ranking engine -> Scored candidates
4. **Extract**: Top candidate -> AST extraction -> Implementation bundle
5. **Absorb**: Bundle + context -> Adaptation plan -> Patch diff
6. **Track**: All steps -> Provenance tracker -> Attribution manifest

## MCP Protocol

The MCP server communicates over stdio using the Model Context Protocol. Each tool is registered with a JSON Schema for inputs and returns structured text content.

Agents call tools sequentially: search -> extract -> absorb. The audit tool can be called independently to check existing provenance.
