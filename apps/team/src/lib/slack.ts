/** Post a message to a Slack incoming webhook. */

export async function postSlack(
  webhookUrl: string,
  text: string,
  fetchFn: typeof fetch,
): Promise<void> {
  const response = await fetchFn(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!response.ok) {
    throw new Error(`Slack request failed: ${response.status}`);
  }
}
