// Listing parser.
//
// Extraction strategy (chosen 2026-12-16 by inspecting live store HTML):
// the Chrome Web Store embeds listing data as JSON in
// `AF_initDataCallback({key: 'ds:...', data: ...})` script chunks, so we parse
// those chunks instead of scraping rendered markup whose CSS classes change
// often. A live detail page always contains one chunk shaped as a long array
// whose first element is the item array; a page for a removed or nonexistent
// id answers HTTP 200 with a generic page whose chunks are error markers
// (for example `data:[7]`) or recommendation lists, never a detail chunk.
// Markers not present in the structured data are read from stable page copy:
// the verified-publisher badge renders as
// "The publisher has a good record with no history of violations".
// The old "Featured" badge no longer renders anywhere in the current store
// (checked detail pages and the store home page), so `featured` is false and
// kept in the interface for forward compatibility.

import type { PublisherInfo } from '@watchdog/core';

export type ParsedListing = {
  notAvailable: boolean;
  name: string | null;
  publisher: PublisherInfo | null;
  users: number | null;
  rating: number | null;
  ratingCount: number | null;
  featured: boolean;
  version: string | null;
};

const VERIFIED_BADGE_MARKER = 'The publisher has a good record';
const CHUNK_START = 'AF_initDataCallback({key:';
// The store displays ratings rounded to one decimal (core RATING_PRECISION).
const RATING_DECIMALS = 1;

function findValueEnd(html: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < html.length; i++) {
    const c = html[i]!;
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      if (depth === 0) return -1;
      inString = true;
    } else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') {
      depth--;
      if (depth === 0) return i + 1;
    }
  }
  return -1;
}

/** All `AF_initDataCallback` chunks of a page, parsed as JSON. */
function extractChunks(html: string): unknown[] {
  const chunks: unknown[] = [];
  let pos = 0;
  for (;;) {
    const start = html.indexOf(CHUNK_START, pos);
    if (start < 0) break;
    const dataAt = html.indexOf('data:', start);
    if (dataAt < 0) break;
    const valueStart = dataAt + 'data:'.length;
    const end = findValueEnd(html, valueStart);
    if (end < 0) break;
    try {
      chunks.push(JSON.parse(html.slice(valueStart, end)));
    } catch {
      // A malformed chunk must not break the parse; skip it.
    }
    pos = end;
  }
  return chunks;
}

function isItemArray(value: unknown): value is unknown[] {
  return (
    Array.isArray(value) &&
    value.length >= 15 &&
    typeof value[0] === 'string' &&
    typeof value[2] === 'string'
  );
}

/**
 * The detail chunk: a long array whose first element is the item array.
 * Recommendation lists and error markers never match this shape.
 */
function findDetail(value: unknown): unknown[] | null {
  if (!Array.isArray(value)) return null;
  if (value.length >= 20 && isItemArray(value[0])) return value;
  for (const child of value) {
    const found = findDetail(child);
    if (found) return found;
  }
  return null;
}

function stringAt(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function numberAt(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Fallback version source: the store embeds the whole manifest in the item. */
function manifestVersion(item: unknown[]): string | null {
  const raw = stringAt(item[18]);
  if (raw === null) return null;
  try {
    const manifest = JSON.parse(raw) as { version?: unknown };
    return stringAt(manifest.version);
  } catch {
    return null;
  }
}

export function parseListing(html: string): ParsedListing {
  const result: ParsedListing = {
    notAvailable: false,
    name: null,
    publisher: null,
    users: null,
    rating: null,
    ratingCount: null,
    featured: false,
    version: null,
  };
  let chunks: unknown[] = [];
  try {
    chunks = extractChunks(html);
  } catch {
    return result;
  }
  const detail = findDetail(chunks);
  if (!detail) {
    // 200 with the store's own page but no detail chunk: "item not available".
    // Pages without store chunks at all (empty, or a non-store response) are
    // not evidence of anything: fail soft with null fields.
    result.notAvailable = chunks.length > 0;
    return result;
  }
  const item = detail[0] as unknown[];

  result.name = stringAt(item[2]);
  const rating = numberAt(item[3]);
  result.rating = rating === null ? null : Math.round(rating * 10 ** RATING_DECIMALS) / 10 ** RATING_DECIMALS;
  result.ratingCount = numberAt(item[4]);
  result.users = numberAt(item[14]);
  result.version = stringAt(detail[13]) ?? manifestVersion(item);
  result.featured = false;

  const publisherBlock = detail[10];
  if (Array.isArray(publisherBlock)) {
    const name = stringAt(publisherBlock[7]) ?? stringAt(publisherBlock[6]) ?? stringAt(publisherBlock[5]);
    if (name !== null) {
      result.publisher = {
        name,
        website: stringAt(item[7]),
        email: stringAt(publisherBlock[0]),
        verified: html.includes(VERIFIED_BADGE_MARKER),
      };
    }
  }
  return result;
}
