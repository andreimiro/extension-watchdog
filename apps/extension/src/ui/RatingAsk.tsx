import { browser } from 'wxt/browser';
import { strings } from './strings';

export function RatingAsk({ onDone }: { onDone: () => void }) {
  const reviewUrl = `https://chromewebstore.google.com/detail/${browser.runtime.id}`;
  return (
    <aside class="rating-ask">
      <p>{strings.ratingAsk.text}</p>
      <a href={reviewUrl} target="_blank" rel="noreferrer">
        {strings.ratingAsk.link}
      </a>
      <button type="button" class="button button--ghost" onClick={onDone}>
        {strings.ratingAsk.dismiss}
      </button>
    </aside>
  );
}
