import type { FC } from 'hono/jsx';

export type DetailFinding = {
  severity: string;
  title: string;
  detail: string;
  detectedAt: string;
  storeUrl: string;
};

export type DetailDevice = { label: string };

export const ExtensionDetailPage: FC<{
  name: string;
  devices: DetailDevice[];
  findings: DetailFinding[];
}> = ({ name, devices, findings }) => (
  <>
    <h1>{name}</h1>
    <div class="card">
      <h2>Devices with this extension ({devices.length})</h2>
      {devices.map((device) => (
        <p>{device.label}</p>
      ))}
    </div>
    <div class="card">
      <h2>Findings</h2>
      {findings.length === 0 ? (
        <p class="muted">No findings reported for this extension.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Severity</th>
              <th>Finding</th>
            </tr>
          </thead>
          <tbody>
            {findings.map((finding) => (
              <tr>
                <td>
                  <span class={`severity-${finding.severity}`}>{finding.severity}</span>
                </td>
                <td>
                  {finding.title}
                  <br />
                  <span class="muted">{finding.detail}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  </>
);
