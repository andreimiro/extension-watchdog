import type { FC } from 'hono/jsx';

export type ChannelRow = { id: string; kind: string; target: string };

export const INVALID_CHANNEL = 'Enter a valid Slack webhook URL or email address.';

export const AlertsPage: FC<{ channels: ChannelRow[]; error: string | null }> = ({
  channels,
  error,
}) => (
  <>
    <h1>Alerts</h1>
    <div class="card">
      <p>
        High and critical findings are emailed to every admin and to the channels below, and posted
        to Slack webhooks. Each finding alerts once, no matter how many devices report it.
      </p>
      {error !== null && <p class="error">{error}</p>}
      <form method="post" action="/app/alerts">
        <label for="kind">Channel type</label>
        <select id="kind" name="kind">
          <option value="email">Email</option>
          <option value="slack">Slack webhook</option>
        </select>
        <label for="target">Destination</label>
        <input
          type="text"
          id="target"
          name="target"
          placeholder="security@example.com or https://hooks.slack.com/services/..."
          required
        />
        <button type="submit">Add channel</button>
      </form>
    </div>
    <div class="card">
      <h2>Channels</h2>
      {channels.length === 0 ? (
        <p class="muted">No channels yet; admins still get email.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Destination</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {channels.map((channel) => (
              <tr>
                <td>{channel.kind}</td>
                <td>{channel.target}</td>
                <td>
                  <form method="post" action={`/app/alerts/${channel.id}/delete`}>
                    <button type="submit" class="ghost">
                      Delete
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
