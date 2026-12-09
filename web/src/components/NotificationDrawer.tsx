import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, ExternalLink, MessageSquareWarning, X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { NotificationItem } from '../api/types';
import { useAuth } from '../context/useAuth';
import { getDateLocale } from '../i18n/format';

interface NotificationDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function NotificationDrawer({ open, onClose }: NotificationDrawerProps) {
  const { t, i18n } = useTranslation();
  const { user, refreshUser } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'inapp' | 'simulator'>(user ? 'inapp' : 'simulator');
  const locale = getDateLocale(i18n.language);

  const inAppQuery = useQuery({
    queryKey: ['notifications', 'inapp'],
    queryFn: () => apiFetch<{ notifications: NotificationItem[] }>('/notifications'),
    enabled: open && Boolean(user),
    refetchInterval: open ? 8000 : false,
  });

  const simQuery = useQuery({
    queryKey: ['notifications', 'simulator'],
    queryFn: () => apiFetch<{ messages: NotificationItem[] }>('/notifications/simulator-feed'),
    enabled: open,
    refetchInterval: open ? 6000 : false,
  });

  const markRead = useMutation({
    mutationFn: (id: string) => apiFetch(`/notifications/${id}/read`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
      void refreshUser();
    },
  });

  if (!open) return null;

  const openAction = (item: NotificationItem) => {
    if (item.channel === 'IN_APP' && !item.readAt) {
      markRead.mutate(item.id);
    }
    if (item.actionUrl) {
      onClose();
      navigate(item.actionUrl);
    }
  };

  return (
    <div className="hh-drawer-backdrop" onClick={onClose}>
      <aside
        className="hh-drawer"
        aria-label={t('notifications.drawerTitle')}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hh-between">
          <div className="hh-row">
            <Bell size={20} color="var(--hh-primary)" />
            <h2 style={{ margin: 0, fontSize: '1.1rem' }}>{t('notifications.drawerTitle')}</h2>
          </div>
          <button
            type="button"
            className="hh-icon-btn"
            onClick={onClose}
            aria-label={t('notifications.closeDrawerAria')}
          >
            <X size={18} />
          </button>
        </div>

        <div className="hh-chips">
          {user && (
            <button
              type="button"
              className={`hh-chip ${tab === 'inapp' ? 'selected' : ''}`}
              onClick={() => setTab('inapp')}
            >
              {t('notifications.myAlertsTab', {
                count: inAppQuery.data?.notifications.filter((n) => !n.readAt).length ?? 0,
              })}
            </button>
          )}
          <button
            type="button"
            className={`hh-chip ${tab === 'simulator' ? 'selected' : ''}`}
            onClick={() => setTab('simulator')}
          >
            <MessageSquareWarning size={15} />
            {t('notifications.simulatorTab')}
          </button>
        </div>

        {tab === 'inapp' && user ? (
          <div className="hh-stack">
            {(inAppQuery.data?.notifications ?? []).length === 0 ? (
              <p className="hh-muted">{t('notifications.emptyAlerts')}</p>
            ) : (
              inAppQuery.data!.notifications.map((n) => (
                <div
                  key={n.id}
                  className={n.readAt ? 'hh-card' : 'hh-card-tinted'}
                  style={{ padding: 14 }}
                >
                  <div className="hh-between" style={{ marginBottom: 4 }}>
                    <strong style={{ fontSize: '0.94rem' }}>{n.title}</strong>
                    {!n.readAt && (
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-secondary"
                        onClick={() => markRead.mutate(n.id)}
                      >
                        <Check size={14} /> {t('common.read')}
                      </button>
                    )}
                  </div>
                  <p style={{ margin: '0 0 8px', fontSize: '0.88rem' }}>{n.body}</p>
                  <div className="hh-between">
                    <span className="hh-muted" style={{ fontSize: '0.76rem' }}>
                      {new Date(n.createdAt).toLocaleString(locale)}
                    </span>
                    {n.actionUrl && (
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-primary"
                        onClick={() => openAction(n)}
                      >
                        {t('common.open')} <ExternalLink size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        ) : (
          <div className="hh-stack">
            <div className="hh-alert hh-alert-info" style={{ fontSize: '0.84rem' }}>
              {t('notifications.simulatorNotice')}
            </div>
            {(simQuery.data?.messages ?? []).map((m) => (
              <div key={m.id} className="hh-card" style={{ padding: 14 }}>
                <div className="hh-between" style={{ marginBottom: 4 }}>
                  <span
                    className={`hh-badge ${m.channel === 'WHATSAPP_SIM' ? 'hh-badge-success' : 'hh-badge-info'}`}
                  >
                    {m.channel === 'WHATSAPP_SIM'
                      ? t('notifications.channelWhatsapp')
                      : t('notifications.channelSms')}
                  </span>
                  <span className="hh-muted" style={{ fontSize: '0.78rem' }}>
                    {m.recipientPhone}
                  </span>
                </div>
                <strong style={{ fontSize: '0.92rem' }}>{m.title}</strong>
                <p style={{ margin: '4px 0 8px', fontSize: '0.86rem' }}>{m.body}</p>
                <div className="hh-between">
                  <span className="hh-muted" style={{ fontSize: '0.75rem' }}>
                    {new Date(m.createdAt).toLocaleTimeString(locale)}
                  </span>
                  {m.actionUrl && (
                    <button
                      type="button"
                      className="hh-btn hh-btn-sm hh-btn-soft"
                      onClick={() => openAction(m)}
                    >
                      {t('common.openLink')} <ExternalLink size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
