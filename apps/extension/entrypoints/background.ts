import { browser } from 'wxt/browser';
import { appConfig } from '../src/config';
import { background } from '../src/lib/background';

export default defineBackground(() => {
  background({
    getAll: () => browser.management.getAll(),
    selfId: browser.runtime.id,
    fetch: (input, init) => fetch(input, init),
    config: appConfig(),
    now: () => new Date(),
  });
});
