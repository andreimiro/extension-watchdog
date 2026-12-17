import { browser } from 'wxt/browser';
import { strings } from './strings';

/** The rating ask (PRD 01 FR-E10) as a floating card. */
export function RatingAsk({ onDone }: { onDone: () => void }) {
  const reviewUrl = `https://chromewebstore.google.com/detail/${browser.runtime.id}`;
  return (
    <aside class="ew-float ew-app__rating">
      <p class="ew-app__rating-text">{strings.ratingAsk.text}</p>
      <a href={reviewUrl} target="_blank" rel="noreferrer">
        {strings.ratingAsk.link}
      </a>
      <button type="button" class="ew-btn ew-btn--sm ew-btn--ghost" onClick={onDone}>
        {strings.ratingAsk.dismiss}
      </button>
    </aside>
  );
}
