# Licensing Guide

## What OSSorb checks

OSSorb itself is licensed under Apache-2.0.

During search, OSSorb uses GitHub's repository-level license metadata and the selected
license policy to filter candidates. That metadata is evidence for review; it is not a
legal determination or a guarantee that every file in a repository has the same
license.

## License policies

### `permissive` (default)

The default policy recognizes these SPDX identifiers:

| License      | SPDX ID        |
| ------------ | -------------- |
| MIT          | `MIT`          |
| Apache 2.0   | `Apache-2.0`   |
| BSD 2-Clause | `BSD-2-Clause` |
| BSD 3-Clause | `BSD-3-Clause` |
| ISC          | `ISC`          |
| Unlicense    | `Unlicense`    |

### `copyleft`

This policy includes the permissive set plus the weak-copyleft identifiers currently
recognized by OSSorb:

| License                    | SPDX ID         |
| -------------------------- | --------------- |
| Mozilla Public License 2.0 | `MPL-2.0`       |
| GNU LGPL 2.1               | `LGPL-2.1-only` |
| GNU LGPL 3.0               | `LGPL-3.0-only` |

### `any`

This policy skips license filtering. It may return repositories with strong copyleft,
unknown, mixed, or otherwise unsuitable licensing. Use it only when you intend to
perform the review yourself.

## Configure the CLI

```bash
ossorb search "retry backoff" --license permissive
ossorb search "retry backoff" --license copyleft
ossorb search "retry backoff" --license any
```

## Review before reuse

Before approving an adaptation plan:

1. Read the source repository's license and any file-level notices.
2. Confirm that the selected files are covered by the expected license.
3. Preserve copyright, attribution, and `NOTICE` material when required.
4. Review compatibility with the target project's distribution model.
5. Seek legal advice when the obligations are unclear.

OSSorb does not currently parse every source file for license headers, preserve notice
files automatically, check organization-specific policy, or guarantee license
compatibility. Treat its license result as one input to the user's final decision.
