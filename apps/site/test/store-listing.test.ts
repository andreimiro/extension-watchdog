import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';

const doc = await readFile(
  new URL('../../../docs/store-listing.md', import.meta.url),
  'utf8',
);

const nameLine = doc.match(/^- Name \(max 75\): (.+)$/m)?.[1];
const summaryLine = doc.match(/^- Summary \(max 132\): (.+)$/m)?.[1];

describe('store listing copy', () => {
  it('has a name within the store limit that names the product category', () => {
    expect(nameLine).toBeDefined();
    expect(nameLine!.length).toBeLessThanOrEqual(75);
    expect(nameLine!.toLowerCase()).toContain('extension security checker');
  });

  it('has a summary within the 132-character store limit', () => {
    expect(summaryLine).toBeDefined();
    expect(summaryLine!.length).toBeLessThanOrEqual(132);
  });

  it('keeps our own words factual outside quoted source text', () => {
    const outsideQuotes = doc.replace(/<span data-quote>[\s\S]*?<\/span>/g, '');
    expect(outsideQuotes).not.toMatch(
      /\b(malware|malicious|scam|unsafe|dangerous)\b/i,
    );
  });

  it('justifies the management permission before install', () => {
    const justification = doc.match(
      /^- management: (.+)$/m,
    )?.[1];
    expect(justification).toBeDefined();
    expect(justification!.toLowerCase()).toContain('never');
  });

  it('states the privacy promise in the description', () => {
    expect(doc).toContain('never leaves this device');
  });

  it('sources every dated claim in the description', () => {
    const description = doc.match(/## Description\n\n```\n([\s\S]*?)\n```/)?.[1];
    expect(description).toBeDefined();
    const datedSentences = description!
      .split('\n')
      .filter((line) => /\b(19|20)\d{2}\b/.test(line));
    expect(datedSentences.length).toBeGreaterThan(0);
    for (const sentence of datedSentences) {
      expect(sentence).toMatch(/Source: https:\/\//);
    }
  });
});
