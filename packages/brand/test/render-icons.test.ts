import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { renderIcons } from '../scripts/render-icons';

const outDir = mkdtempSync(join(tmpdir(), 'ew-brand-icons-'));

afterAll(() => {
  rmSync(outDir, { recursive: true, force: true });
});

describe('renderIcons', () => {
  const sizes = [16, 32, 48, 128];

  it('writes a PNG per size named {size}.png', async () => {
    const paths = await renderIcons(outDir);
    expect(paths.length).toBe(4);
    for (const size of sizes) {
      expect(paths).toContain(join(outDir, `${size}.png`));
      expect(existsSync(join(outDir, `${size}.png`))).toBe(true);
    }
  });

  it.each(sizes)('%s.png is a valid PNG of the right size', async (size) => {
    const png = readFileSync(join(outDir, `${size}.png`));
    // PNG signature.
    expect([...png.slice(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    // IHDR width and height, big-endian uint32 at byte offsets 16 and 20.
    const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
    expect(view.getUint32(16)).toBe(size);
    expect(view.getUint32(20)).toBe(size);
  });

  it('larger sizes produce larger files', async () => {
    await renderIcons(outDir);
    const small = statSync(join(outDir, '16.png')).size;
    const large = statSync(join(outDir, '128.png')).size;
    expect(large).toBeGreaterThan(small);
  });
});
