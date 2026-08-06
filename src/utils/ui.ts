const isColor = process.env.NO_COLOR === undefined && process.stdout.isTTY;

const esc = (code: string) => (isColor ? `\x1b[${code}m` : '');

export const bold = (s: string) => `${esc('1')}${s}${esc('22')}`;
export const dim = (s: string) => `${esc('2')}${s}${esc('22')}`;
export const green = (s: string) => `${esc('32')}${s}${esc('39')}`;
export const yellow = (s: string) => `${esc('33')}${s}${esc('39')}`;
export const cyan = (s: string) => `${esc('36')}${s}${esc('39')}`;
export const red = (s: string) => `${esc('31')}${s}${esc('39')}`;
export const magenta = (s: string) => `${esc('35')}${s}${esc('39')}`;

export function banner() {
  console.log('');
  console.log(bold('  OSSorb') + dim(" — The Don't Code Harness"));
  console.log(dim('  Coding is done... because GitHub is.'));
  console.log('');
}

export function spinner(message: string): { stop: (finalMsg?: string) => void } {
  const frames = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
  let i = 0;

  if (!isColor) {
    process.stderr.write(`  ${message}\n`);
    return { stop: () => {} };
  }

  const interval = setInterval(() => {
    process.stderr.write(`\r  ${cyan(frames[i % frames.length])} ${message}`);
    i++;
  }, 80);

  return {
    stop(finalMsg?: string) {
      clearInterval(interval);
      process.stderr.write(`\r  ${green('✓')} ${finalMsg ?? message}\n`);
    },
  };
}

export function table(headers: string[], rows: string[][]): string {
  const widths = headers.map((h, i) =>
    Math.max(h.length, ...rows.map((r) => (r[i] ?? '').length)),
  );

  const sep = widths.map((w) => '─'.repeat(w + 2)).join('┼');
  const header = headers.map((h, i) => ` ${bold(h.padEnd(widths[i]))} `).join('│');
  const body = rows
    .map((row) => row.map((cell, i) => ` ${cell.padEnd(widths[i])} `).join('│'))
    .join('\n');

  return `${header}\n${sep}\n${body}`;
}

export function resultCard(
  index: number,
  name: string,
  description: string,
  stars: number,
  license: string,
  score: number,
): string {
  return [
    `  ${bold(`${index}.`)} ${cyan(name)} ${dim(`(${license})`)}`,
    `     ${description.slice(0, 80)}${description.length > 80 ? '…' : ''}`,
    `     ${yellow(`★ ${stars}`)} ${dim('|')} score: ${score.toFixed(2)}`,
  ].join('\n');
}
