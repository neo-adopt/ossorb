# Licensing Guide

## OSSORB License Policy

OSSORB itself is licensed under Apache-2.0.

When absorbing code from external repositories, OSSORB enforces license compatibility to protect users.

## License Tiers

### Permissive (Default - Allowed)

| License | SPDX ID | Notes |
|---------|---------|-------|
| MIT | MIT | Attribution required |
| Apache 2.0 | Apache-2.0 | Attribution + NOTICE file required |
| BSD 2-Clause | BSD-2-Clause | Attribution required |
| BSD 3-Clause | BSD-3-Clause | Attribution + no-endorsement clause |
| ISC | ISC | Attribution required |
| Unlicense | Unlicense | Public domain equivalent |

### Weak Copyleft (Optional - Configurable)

| License | SPDX ID | Notes |
|---------|---------|-------|
| MPL 2.0 | MPL-2.0 | File-level copyleft |
| LGPL 2.1 | LGPL-2.1 | Library-level copyleft |
| LGPL 3.0 | LGPL-3.0 | Library-level copyleft |

### Strong Copyleft (Blocked by Default)

| License | SPDX ID | Risk |
|---------|---------|------|
| GPL 2.0 | GPL-2.0-only | Viral - entire project must be GPL |
| GPL 3.0 | GPL-3.0-only | Viral + patent clause |
| AGPL 3.0 | AGPL-3.0-only | Viral + network use clause |

## Attribution Requirements

OSSORB automatically generates attribution records in `.ossorb-manifest.yaml`. This file should be committed to your repository.

For MIT and BSD licenses, the original copyright notice must be preserved. OSSORB includes these in the manifest.

For Apache-2.0, any NOTICE file content from the source must also be preserved.

## Configuring License Policy

In MCP tool calls:
- `licensePolicy: "permissive"` - Only MIT, Apache-2.0, BSD, ISC, Unlicense
- `licensePolicy: "copyleft"` - Includes MPL, LGPL (use with caution)
- `licensePolicy: "any"` - No filtering (not recommended)
