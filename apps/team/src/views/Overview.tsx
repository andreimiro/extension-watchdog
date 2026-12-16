import type { FC } from 'hono/jsx';

export type ExtensionRow = {
  id: string;
  name: string;
  worst: 'critical' | 'high' | 'medium' | 'info' | null;
  devices: number;
};

export type SeverityCounts = { critical: number; high: number; medium: number; info: number };

export const Overview: FC<{
  devices: number;
  stale: number;
  counts: SeverityCounts;
  extensions: ExtensionRow[];
}> = ({ devices, stale, counts, extensions }) => (
  <>
    <h1>Overview</h1>
    <div class="card">
      <p>
        <strong>{devices}</strong> active devices, <strong>{stale}</strong> stale (no report for
        over 3 days).
      </p>
      <p class="muted">
        Findings across all devices: {counts.critical} Critical, {counts.high} High,{' '}
        {counts.medium} Medium, {counts.info} Info.
      </p>
    </div>
    <div class="card">
      <h2>Extensions</h2>
      {extensions.length === 0 ? (
        <p class="muted">No devices have reported yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Extension</th>
              <th>Worst finding</th>
              <th>Devices</th>
            </tr>
          </thead>
          <tbody>
            {extensions.map((extension) => (
              <tr>
                <td>
                  <a href={`/app/extensions/${extension.id}`}>{extension.name}</a>
                </td>
                <td>
                  {extension.worst === null ? (
                    <span class="muted">None</span>
                  ) : (
                    <span class={`severity-${extension.worst}`}>{extension.worst}</span>
                  )}
                </td>
                <td>{extension.devices} {extension.devices === 1 ? 'device' : 'devices'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  </>
);
