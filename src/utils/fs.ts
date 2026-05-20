import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

export async function safeWrite(path: string, content: string): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content, 'utf-8');
}

export async function safeRead(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf-8');
  } catch {
    return null;
  }
}

export async function fileTree(
  dir: string,
  opts: { extensions?: string[]; ignore?: string[] } = {},
): Promise<string[]> {
  const results: string[] = [];
  const ignored = new Set(opts.ignore ?? ['node_modules', '.git', 'dist', '.turbo', 'coverage']);

  async function walk(current: string): Promise<void> {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (ignored.has(entry.name)) continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else {
        const rel = relative(dir, full);
        if (opts.extensions) {
          const ext = entry.name.split('.').pop() ?? '';
          if (opts.extensions.includes(ext)) results.push(rel);
        } else {
          results.push(rel);
        }
      }
    }
  }

  await walk(dir);
  return results.sort();
}

export async function readJson<T>(path: string): Promise<T | null> {
  const content = await safeRead(path);
  if (!content) return null;
  try {
    return JSON.parse(content) as T;
  } catch {
    return null;
  }
}

export async function writeJson(path: string, data: unknown): Promise<void> {
  await safeWrite(path, JSON.stringify(data, null, 2) + '\n');
}
