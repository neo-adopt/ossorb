import { readJson, writeJson } from '../utils/fs.js';

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  [key: string]: unknown;
}

/**
 * Add dependencies to package.json with `"*"` as the version
 * (user will pin later).
 */
export async function addDependencies(
  packageJsonPath: string,
  deps: string[],
): Promise<void> {
  const pkg = (await readJson<PackageJson>(packageJsonPath)) ?? {};

  if (!pkg.dependencies) {
    pkg.dependencies = {};
  }

  for (const dep of deps) {
    pkg.dependencies[dep] = '*';
  }

  // Sort dependencies alphabetically for consistency
  pkg.dependencies = sortKeys(pkg.dependencies);

  await writeJson(packageJsonPath, pkg);
}

/**
 * Remove dependencies from both `dependencies` and `devDependencies`.
 */
export async function removeDependencies(
  packageJsonPath: string,
  deps: string[],
): Promise<void> {
  const pkg = (await readJson<PackageJson>(packageJsonPath)) ?? {};
  const toRemove = new Set(deps);

  if (pkg.dependencies) {
    for (const dep of toRemove) {
      delete pkg.dependencies[dep];
    }
  }

  if (pkg.devDependencies) {
    for (const dep of toRemove) {
      delete pkg.devDependencies[dep];
    }
  }

  await writeJson(packageJsonPath, pkg);
}

/**
 * Combine add + remove in one operation.
 * Returns what was actually changed.
 */
export async function mergeDependencies(
  packageJsonPath: string,
  toAdd: string[],
  toRemove: string[],
): Promise<{ added: string[]; removed: string[] }> {
  const pkg = (await readJson<PackageJson>(packageJsonPath)) ?? {};

  if (!pkg.dependencies) {
    pkg.dependencies = {};
  }

  // Track actual changes
  const added: string[] = [];
  const removed: string[] = [];

  // Remove first so we don't immediately add something we're removing
  const removeSet = new Set(toRemove);
  if (pkg.dependencies) {
    for (const dep of removeSet) {
      if (dep in pkg.dependencies) {
        delete pkg.dependencies[dep];
        removed.push(dep);
      }
    }
  }
  if (pkg.devDependencies) {
    for (const dep of removeSet) {
      if (dep in pkg.devDependencies) {
        delete pkg.devDependencies[dep];
        if (!removed.includes(dep)) removed.push(dep);
      }
    }
  }

  // Add new dependencies
  for (const dep of toAdd) {
    if (!(dep in pkg.dependencies)) {
      pkg.dependencies[dep] = '*';
      added.push(dep);
    }
  }

  // Sort for consistency
  pkg.dependencies = sortKeys(pkg.dependencies);

  await writeJson(packageJsonPath, pkg);

  return { added: added.sort(), removed: removed.sort() };
}

// ── Helpers ──

function sortKeys(obj: Record<string, string>): Record<string, string> {
  const sorted: Record<string, string> = {};
  for (const key of Object.keys(obj).sort()) {
    sorted[key] = obj[key];
  }
  return sorted;
}
