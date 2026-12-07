import { query } from '../db/pool';
import { pushToUser } from '../ws/hub';

export type NotificationChannel = 'IN_APP' | 'SMS_SIM' | 'WHATSAPP_SIM';

export interface CreateNotificationInput {
  userId?: string | null;
  recipientPhone?: string;
  channels?: NotificationChannel[];
  kind: string;
  title: string;
  body: string;
  actionUrl?: string;
  metadata?: Record<string, unknown>;
}

export async function dispatchNotification(input: CreateNotificationInput): Promise<void> {
  const channels = input.channels ?? ['IN_APP'];
  const metadataJson = JSON.stringify(input.metadata ?? {});

  for (const channel of channels) {
    const res = await query<{
      id: string;
      created_at: string;
    }>(
      `INSERT INTO notifications (
        user_id, recipient_phone, channel, kind, title, body, action_url, metadata
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
      RETURNING id, created_at`,
      [
        input.userId ?? null,
        input.recipientPhone ?? '',
        channel,
        input.kind,
        input.title,
        input.body,
        input.actionUrl ?? '',
        metadataJson,
      ],
    );

    if (input.userId && channel === 'IN_APP') {
      pushToUser(input.userId, {
        type: 'notification:new',
        payload: {
          id: res.rows[0].id,
          kind: input.kind,
          title: input.title,
          body: input.body,
          actionUrl: input.actionUrl ?? '',
          metadata: input.metadata ?? {},
          createdAt: res.rows[0].created_at,
        },
      });
    }
  }
}
