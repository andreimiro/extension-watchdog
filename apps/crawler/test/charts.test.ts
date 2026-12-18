import { describe, expect, it } from 'vitest';
import { extractExtensionIds } from '../src/charts';

const PAGE = `<!doctype html>
<html><body>
  <a href="/detail/tab-tidy/aaaabbbbccccddddeeeeffffgggghhhh">Tab Tidy</a>
  <a href="https://chromewebstore.google.com/detail/color-picker/bbbbccccddddeeeeffffgggghhhhiiii">Color Picker</a>
  <a href="/detail/old-coupons/ccccddddeeeeffffgggghhhhiiiijjjj?hl=en">Old Coupons</a>
  <a href="/detail/tab-tidy/aaaabbbbccccddddeeeeffffgggghhhh">Tab Tidy again (dedupe)</a>
  <a href="/detail/not-an-id/abcdefghijklmnopqrstuvwx">Not an extension id</a>
  <a href="/detail/UPPER/AAAABBBBCCCCDDDDDDDDAAAABBBBCCCC">Uppercase is not a store id</a>
  <a href="/detail/aaaabbbbccccddddeeeeffffgggghhhh">Slug-less form still resolves</a>
  <a href="/category/productivity">A category link, not an extension</a>
  <a href="/detail/">Empty</a>
  <script>var x = "/detail/in-script/aaaabbbbccccddddeeeeffffgggghhhh";</script>
</body></html>`;

describe('extractExtensionIds', () => {
  it('extracts store detail links with valid ids, in order of appearance', () => {
    expect(extractExtensionIds(PAGE)).toEqual([
      'aaaabbbbccccddddeeeeffffgggghhhh',
      'bbbbccccddddeeeeffffgggghhhhiiii',
      'ccccddddeeeeffffgggghhhhiiiijjjj',
    ]);
  });

  it('returns an empty list for pages without extension links', () => {
    expect(extractExtensionIds('<html><body>nothing here</body></html>')).toEqual([]);
  });
});
