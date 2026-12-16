import { strings } from './strings';

export function Footer({ version, supportEmail }: { version: string; supportEmail: string }) {
  const href = `mailto:${supportEmail}?subject=${encodeURIComponent(strings.footer.reportSubject(version))}`;
  return (
    <footer class="footer">
      <p>{strings.footer.privacy}</p>
      <a href={href}>{strings.footer.report}</a>
    </footer>
  );
}
