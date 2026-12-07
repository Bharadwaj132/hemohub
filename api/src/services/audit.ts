import { query } from '../db/pool';

export async function recordAudit(
  actorId: string | null,
  action: string,
  targetType: string,
  targetId = '',
  metadata: Record<string, unknown> = {},
): Promise<void> {
  try {
    await query(
      `INSERT INTO audit_logs (actor_id, action, target_type, target_id, metadata)
       VALUES ($1, $2, $3, $4, $5::jsonb)`,
      [actorId, action, targetType, targetId, JSON.stringify(metadata)],
    );
  } catch (err) {
    console.error('[audit] failed to write audit log:', err);
  }
}
