# Roadmap

## v0.1 — Evidence pipeline (current)

- [x] CLI workflow: search, slice, summarize, plan, patch, and audit
- [x] GitHub repository search with language and license-policy filters
- [x] Candidate ranking from repository metadata
- [x] Context-budgeted symbol extraction for common source languages
- [x] Dependency graph and integration-hook summaries
- [x] Reviewable adaptation plans with explicit user approval
- [x] Deterministic file, import, symbol, and dependency transforms
- [x] Git branch creation, compile/test checks, and provenance manifests

## v0.2 — Intervention evidence

- [ ] Compare multiple candidates against a normalized capability checklist
- [ ] Explain candidate rejections and integration tradeoffs
- [ ] Carry license evidence through the full plan and provenance workflow
- [ ] Emit a structured recommendation that agent hosts can present before coding
- [ ] Add fixtures and snapshots for intervention-oriented CLI output

## v0.3 — Harness integrations

- [ ] Define an integration contract for coding-agent hosts
- [ ] Add opt-in adapters for supported agent environments
- [ ] Preserve inspect, reuse, and deliberate override controls in every adapter
- [ ] Support package registries in addition to GitHub repositories
- [ ] Add stronger repository-quality and dependency-impact evidence

## Later investigations

- Organization-specific reuse policies
- License and security policy enforcement
- Automated dependency adoption and adapter generation
- Telemetry for avoided code and maintenance, with explicit user consent
- IDE integrations and team-shared provenance

These are separate product changes, not promises made by the current positioning.
Until a capability ships, OSSorb should describe its output as evidence and a
recommendation rather than a guarantee.
