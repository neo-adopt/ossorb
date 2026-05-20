import { createInterface } from 'node:readline';

function rl() {
  return createInterface({ input: process.stdin, output: process.stderr });
}

export async function ask(question: string): Promise<string> {
  const r = rl();
  return new Promise((resolve) => {
    r.question(`  ${question} `, (answer) => {
      r.close();
      resolve(answer.trim());
    });
  });
}

export async function confirm(message: string): Promise<boolean> {
  const answer = await ask(`${message} [Y/n]`);
  return answer === '' || answer.toLowerCase().startsWith('y');
}

export async function pickMany(
  message: string,
  items: Array<{ label: string; value: string }>,
): Promise<string[]> {
  console.error(`\n  ${message}`);
  for (let i = 0; i < items.length; i++) {
    console.error(`  ${i + 1}. ${items[i].label}`);
  }

  const answer = await ask('Enter numbers (comma-separated), or "all":');

  if (answer.toLowerCase() === 'all') {
    return items.map((i) => i.value);
  }

  const indices = answer
    .split(',')
    .map((s) => parseInt(s.trim(), 10) - 1)
    .filter((i) => i >= 0 && i < items.length);

  return indices.map((i) => items[i].value);
}

export async function pickOne(
  message: string,
  items: Array<{ label: string; value: string }>,
): Promise<string | null> {
  const selected = await pickMany(message, items);
  return selected[0] ?? null;
}
