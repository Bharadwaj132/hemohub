import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, MessageCircle, Send, ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import { apiFetch } from '../api/client';
import type { ChatMessage } from '../api/types';

interface ChatDrawerProps {
  requestId: string | null;
  title: string;
  onClose: () => void;
}

export function ChatDrawer({ requestId, title, onClose }: ChatDrawerProps) {
  const [text, setText] = useState('');
  const queryClient = useQueryClient();

  const messagesQuery = useQuery({
    queryKey: ['chat', requestId],
    queryFn: () => apiFetch<{ messages: ChatMessage[] }>(`/requests/${requestId}/messages`),
    enabled: Boolean(requestId),
    refetchInterval: requestId ? 3500 : false,
  });

  const sendMutation = useMutation({
    mutationFn: (body: string) =>
      apiFetch(`/requests/${requestId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ body }),
      }),
    onSuccess: () => {
      setText('');
      void queryClient.invalidateQueries({ queryKey: ['chat', requestId] });
    },
  });

  if (!requestId) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sendMutation.isPending) return;
    sendMutation.mutate(text.trim());
  };

  return (
    <div className="hh-drawer-backdrop" onClick={onClose}>
      <aside
        className="hh-drawer"
        aria-label="In-app chat"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="hh-between">
          <div className="hh-row">
            <MessageCircle size={20} color="var(--hh-primary)" />
            <div>
              <h2 style={{ margin: 0, fontSize: '1.05rem' }}>Consent Chat</h2>
              <span className="hh-muted" style={{ fontSize: '0.8rem' }}>
                {title}
              </span>
            </div>
          </div>
          <button type="button" className="hh-icon-btn" onClick={onClose} aria-label="Close chat">
            <X size={18} />
          </button>
        </div>

        <div className="hh-alert hh-alert-warning" style={{ padding: '8px 12px', fontSize: '0.82rem' }}>
          <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 1 }} />
          <span>Blood is never sold. Never pay anyone — report requests for money.</span>
        </div>

        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            padding: 12,
            borderRadius: 12,
            background: 'var(--hh-surface-low)',
            border: '1px solid var(--hh-border)',
          }}
        >
          {(messagesQuery.data?.messages ?? []).length === 0 ? (
            <p className="hh-muted" style={{ margin: 'auto', textAlign: 'center', fontSize: '0.9rem' }}>
              Consent approved! Coordinate donation timing and hospital gate details safely here.
            </p>
          ) : (
            messagesQuery.data!.messages.map((m) => (
              <div
                key={m.id}
                style={{
                  alignSelf: m.isMine ? 'flex-end' : 'flex-start',
                  maxWidth: '82%',
                  padding: '10px 12px',
                  borderRadius: 12,
                  background: m.isMine ? 'var(--hh-primary)' : 'var(--hh-surface)',
                  color: m.isMine ? '#fff' : 'var(--hh-text)',
                  border: m.isMine ? 'none' : '1px solid var(--hh-border)',
                }}
              >
                <div style={{ fontSize: '0.72rem', opacity: 0.8, marginBottom: 2 }}>
                  {m.isMine ? 'You' : m.senderName}
                </div>
                <div style={{ fontSize: '0.92rem' }}>{m.body}</div>
                {m.flagged && (
                  <div
                    style={{
                      marginTop: 6,
                      fontSize: '0.74rem',
                      display: 'flex',
                      gap: 4,
                      alignItems: 'center',
                      color: m.isMine ? '#fff' : 'var(--hh-warning-text)',
                    }}
                  >
                    <AlertTriangle size={12} /> Mentions money — never pay for blood
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="hh-row">
          <input
            type="text"
            className="hh-input"
            placeholder="Write a message..."
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            type="submit"
            className="hh-btn hh-btn-primary"
            disabled={!text.trim() || sendMutation.isPending}
          >
            <Send size={16} />
          </button>
        </form>
      </aside>
    </div>
  );
}
