import { iconSvg, type IconName } from '@watchdog/brand';

type Props = { name: IconName; size?: number; label?: string };

/** Renders a brand icon inline; with a label it becomes a labelled image. */
export function Icon({ name, size = 16, label }: Props) {
  const html = iconSvg(name, size);
  if (label) {
    return (
      <span class="ew-icon" role="img" aria-label={label} dangerouslySetInnerHTML={{ __html: html }} />
    );
  }
  return <span class="ew-icon" aria-hidden="true" dangerouslySetInnerHTML={{ __html: html }} />;
}
