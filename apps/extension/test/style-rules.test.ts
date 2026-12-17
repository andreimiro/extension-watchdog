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

  it('the card lays out its sections with the space scale', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).toMatch(/\.ew-app \.ew-card\s*\{[^}]*gap:\s*var\(--ew-space-4\)/s);
  });

  it('the dashboard page isolates the stacking and sinks the blobs behind content', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).toMatch(/\.ew-app--dashboard\s*\{[^}]*isolation:\s*isolate/s);
    expect(css).toMatch(/\.ew-app__backdrop\s*\{[^}]*z-index:\s*-1/s);
  });

  it('the risk footer stacks below 420px, not 360px (human correction)', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).toMatch(/@media\s*\(max-width:\s*419px\)/);
  });

  it('quiet and settings summaries rotate their chevron when open', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).toMatch(/\.ew-app__quiet\[open\][^{]*\{[^}]*rotate\(180deg\)/s);
    expect(css).toMatch(/\.ew-app__settings\[open\][^{]*\{[^}]*rotate\(180deg\)/s);
  });

  it('the settings body keeps its controls at their natural width', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).toMatch(/\.ew-app__settings-body\s*\{[^}]*align-items:\s*flex-start/s);
    expect(css).toMatch(/\.ew-app__team-form\s*\{[^}]*align-items:\s*flex-start/s);
  });

  it('the pill never drops to its own line: rows do not wrap', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).not.toMatch(/ew-row[^{]*\{[^}]*flex-wrap/s);
    expect(css).not.toMatch(/min-width:\s*150px/);
  });

  it('action labels never wrap; the card header wraps under the pill instead of the title', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).toMatch(/\.ew-app \.ew-btn\s*\{[^}]*white-space:\s*nowrap/s);
    expect(css).toMatch(/\.ew-app \.ew-card__header\s*\{[^}]*flex-wrap:\s*wrap/s);
    expect(css).toMatch(/\.ew-app \.ew-card__header > :nth-child\(2\)\s*\{[^}]*min-width/s);
  });

  it('findings keep their right padding inside the tinted block', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).toMatch(
      /\.ew-app__findings,\s*\.ew-app__actions\s*\{[^}]*padding-right:\s*var\(--ew-space-3\)/s,
    );
  });

  it('the rating link uses the brand link treatment', async () => {
    const css = await readFile(join(extRoot, 'src/ui/styles.css'), 'utf8');
    expect(css).toMatch(/\.ew-app__rating a\s*\{[^}]*text-decoration:\s*none/s);
    expect(css).toMatch(/\.ew-app__rating a\s*\{[^}]*font-weight:\s*600/s);
  });
});
