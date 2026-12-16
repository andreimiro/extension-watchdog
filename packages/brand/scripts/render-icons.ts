import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Renders the logo mark to PNG toolbar icons at the given sizes and
 * returns the written paths. The extension build runs this into its
 * public/icon directory.
 */
export async function renderIcons(
  outDir: string,
  sizes: readonly number[] = [16, 32, 48, 128],
): Promise<string[]> {
  const svg = await readFile(join(pkgRoot, 'assets', 'logo-mark.svg'), 'utf8');
  await mkdir(outDir, { recursive: true });

  const paths: string[] = [];
  for (const size of sizes) {
    const png = new Resvg(svg, { fitTo: { mode: 'width', value: size } })
      .render()
      .asPng();
    const outPath = join(outDir, `${size}.png`);
    await writeFile(outPath, png);
    paths.push(outPath);
  }
  return paths;
}

// CLI entry: tsx scripts/render-icons.ts <outDir>
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const outDir = process.argv[2];
  if (!outDir) {
    console.error('Usage: tsx scripts/render-icons.ts <outDir>');
    process.exitCode = 1;
  } else {
    for (const path of await renderIcons(outDir)) {
      console.log(`Wrote ${path}`);
    }
  }
}
