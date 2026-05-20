import { readFile, writeFile, mkdir, readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';

const CACHE_ROOT = join(homedir(), '.ossorb');

interface CacheMeta {
  cachedAt: string;
  ttlMs?: number;
}

export function cacheDir(...segments: string[]): string {
  return join(CACHE_ROOT, ...segments);
}

export async function readCache<T>(key: string): Promise<T | null> {
  try {
    const path = cacheDir(key);
    const raw = await readFile(path, 'utf-8');
    const { meta, data } = JSON.parse(raw) as { meta: CacheMeta; data: T };

    if (meta.ttlMs) {
      const age = Date.now() - new Date(meta.cachedAt).getTime();
      if (age > meta.ttlMs) return null;
    }

    return data;
  } catch {
    return null;
  }
}

export async function writeCache<T>(
  key: string,
  data: T,
  ttlMs?: number,
): Promise<void> {
  const path = cacheDir(key);
  const dir = path.slice(0, path.lastIndexOf('/'));
  await mkdir(dir, { recursive: true });

  const payload = {
    meta: { cachedAt: new Date().toISOString(), ttlMs } satisfies CacheMeta,
    data,
  };

  await writeFile(path, JSON.stringify(payload, null, 2), 'utf-8');
}

export async function invalidate(pattern: string): Promise<void> {
  const dir = cacheDir();
  try {
    await removeMatching(dir, pattern);
  } catch {
    // Cache dir may not exist yet
  }
}

async function removeMatching(dir: string, pattern: string): Promise<void> {
  const { rm } = await import('node:fs/promises');
  const entries = await readdir(dir, { withFileTypes: true });

  for (const entry of entries) {
    const fullPath = join(dir, entry.name);
    if (entry.name.includes(pattern)) {
      await rm(fullPath, { recursive: true });
    } else if (entry.isDirectory()) {
      await removeMatching(fullPath, pattern);
    }
  }
}

export async function ensureCacheDir(): Promise<void> {
  await mkdir(CACHE_ROOT, { recursive: true });
}
