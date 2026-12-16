import type { FC } from 'hono/jsx';

export type TokenRow = {
  id: string;
  label: string;
  created_at: string;
  revoked_at: string | null;
};

export const EnrollPage: FC<{ tokens: TokenRow[]; created: string | null }> = ({ tokens, created }) => (
  <>
    <h1>Enroll devices</h1>
    <div class="card">
      <p>
        Devices enroll with a token from the extension's Team mode settings, or automatically
        through a Chrome policy for company-managed computers. Tokens only enroll devices;
        revoking a token never removes an enrolled device.
      </p>
      <form method="post" action="/app/enroll/tokens">
        <label for="label">Token label</label>
        <input type="text" id="label" name="label" placeholder="Staff laptops" required />
        <button type="submit">Create token</button>
      </form>
    </div>
    {created !== null && (
      <div class="card">
        <h2>New token (shown once)</h2>
        <p>Copy it now. For your security we store only a hash and cannot show it again.</p>
        <p>
          <code>token={created}</code>
        </p>
      </div>
    )}
    <div class="card">
      <h2>Tokens</h2>
      {tokens.length === 0 ? (
        <p class="muted">No tokens yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Label</th>
              <th>Created</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {tokens.map((token) => (
              <tr>
                <td>{token.label}</td>
                <td>{token.created_at.slice(0, 10)}</td>
                <td>{token.revoked_at === null ? 'Active' : 'Revoked'}</td>
                <td>
                  {token.revoked_at === null && (
                    <form method="post" action={`/app/enroll/tokens/${token.id}/revoke`}>
                      <button type="submit" class="ghost">
                        Revoke
                      </button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  </>
);
