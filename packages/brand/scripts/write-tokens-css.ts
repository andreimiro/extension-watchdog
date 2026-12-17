import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokensToCss } from '../src/tokens';

const outPath = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'tokens.css');

await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, tokensToCss(), 'utf8');
console.log(`Wrote ${outPath}`);
