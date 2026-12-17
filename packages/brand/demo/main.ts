import '../src/styles.css';
import { ICON_NAMES, iconSvg, type IconName } from '../src/icons';

for (const el of Array.from(document.querySelectorAll<HTMLElement>('[data-ew-icon]'))) {
  const name = el.dataset.ewIcon as IconName;
  if (ICON_NAMES.includes(name)) {
    el.innerHTML = iconSvg(name, 16);
  }
}
