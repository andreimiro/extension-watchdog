import { describe, it, expect } from 'vitest';
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const extRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SCANNED_DIRS = ['src/ui', 'entrypoints/sidepanel', 'entrypoints/dashboard'];
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;

async function collectFiles(dir: string): Promise<string[]> {
  const names = await readdir(join(extRoot, dir), { recursive: true, withFileTypes: true });
  return names
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));
}

describe('style rules (design-system section 8)', () => {
  it('the extension UI defines no hex, rgb or hsl color literals', async () => {
    const files = (await Promise.all(SCANNED_DIRS.map(collectFiles))).flat();
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const text = await readFile(file, 'utf8');
      const match = text.match(COLOR_LITERAL);
      expect(match, `${file} contains a color literal (${match?.[0]})`).toBeNull();
    }
  });

  it('the extension styles import the brand package styles', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).toContain("@import '@watchdog/brand/styles.css'");
  });

  it('hides the default disclosure markers on summaries (info bar chevron only)', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).toMatch(/summary\s*\{[^}]*list-style:\s*none/s);
    expect(css).toMatch(/summary::-webkit-details-marker\s*\{[^}]*display:\s*none/s);
  });
});
