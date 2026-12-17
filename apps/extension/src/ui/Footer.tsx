import { strings } from './strings';

export function Footer({
  version,
  supportEmail,
  teamName,
}: {
  version: string;
  supportEmail: string;
  teamName: string | null;
}) {
  const href = `mailto:${supportEmail}?subject=${encodeURIComponent(strings.footer.reportSubject(version))}`;
  return (
    <footer class="ew-app__footer">
      <p>
        {teamName === null ? strings.footer.privacy : strings.footer.teamPrivacy(teamName)}
      </p>
      <a href={href}>{strings.footer.report}</a>
    </footer>
  );
}
