/** Devices that still count against a team's seats, oldest enrollment first. */

export async function allowedDeviceIds(
  db: D1Database,
  teamId: string,
  seatLimit: number,
): Promise<Set<string>> {
  const rows = await db
    .prepare(
      `SELECT id FROM devices
        WHERE team_id = ? AND removed_at IS NULL
        ORDER BY enrolled_at, id
        LIMIT ?`,
    )
    .bind(teamId, seatLimit)
    .all<{ id: string }>();
  return new Set((rows.results ?? []).map((row) => row.id));
}
