import type { FC } from 'hono/jsx';

export type DeviceRow = {
  id: string;
  label: string;
  lastSeenAt: string | null;
  stale: boolean;
};

export const DevicesPage: FC<{ devices: DeviceRow[] }> = ({ devices }) => (
  <>
    <h1>Devices</h1>
    <div class="card">
      <p class="muted">
        A device goes stale when it has not reported for over 3 days: it may be offline, or the
        extension was removed.
      </p>
      {devices.length === 0 ? (
        <p class="muted">No devices enrolled yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Label</th>
              <th>Last report</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {devices.map((device) => (
              <tr>
                <td>{device.label}</td>
                <td>{device.lastSeenAt === null ? 'Never' : device.lastSeenAt.slice(0, 10)}</td>
                <td>{device.stale && <span class="error">Stale</span>}</td>
                <td>
                  <form method="post" action={`/app/devices/${device.id}/delete`}>
                    <button type="submit" class="ghost">
                      Remove
                    </button>
                  </form>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  </>
);
