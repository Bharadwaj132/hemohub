import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  CalendarDays,
  Check,
  Clock,
  Copy,
  HeartHandshake,
  Lock,
  LogIn,
  MapPin,
  MessageCircle,
  MessageSquare,
  Navigation,
  Phone,
  Share2,
  UserPlus,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { apiFetch } from '../api/client';
import type { BloodComponent, BloodGroup, DonorAlert, DonorProfile } from '../api/types';
import { ChatDrawer } from '../components/ChatDrawer';
import { UrgencyBadge } from '../components/DonorAlerts';
import { useAuth } from '../context/useAuth';
import { formatTimeAgo, getDateLocale, translateApiError, translateComponent } from '../i18n/format';
import { isDonorCompatibleWithRequest } from '../utils/compatibility';
import {
  buildSmsShareUrl,
  buildWhatsappShareUrl,
  canUseNativeShare,
  copyRequestLink,
  mapsUrl,
  shareRequest,
} from '../utils/share';

interface PublicRequest {
  id: string;
  bloodGroup: BloodGroup;
  component: BloodComponent;
  unitsNeeded: number;
  unitsFulfilled: number;
  urgency: string;
  isSos: boolean;
  hospitalName: string;
  areaLabel: string;
  requiredDate: string | null;
  isVerified: boolean;
  status: string;
  createdAt: string;
}

interface AccountStatusResponse {
  registered: boolean;
  hasDonorProfile: boolean;
  isDonor: boolean;
}

/** Shareable page for people inside or outside Hemohub. Shows the need, never private identity before consent. */
export function PublicRequestPage() {
  const { t, i18n } = useTranslation();
  const { id = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user } = useAuth();

  const [copied, setCopied] = useState(false);
  const [authGateOpen, setAuthGateOpen] = useState(false);
  const [checkPhone, setCheckPhone] = useState('');
  const [checkError, setCheckError] = useState<string | null>(null);
  const [checkedStatus, setCheckedStatus] = useState<(AccountStatusResponse & { phone: string }) | null>(null);
  const [respondOpen, setRespondOpen] = useState(() => searchParams.get('donate') === '1');
  const [askingShareConsent, setAskingShareConsent] = useState(false);
  const [shareConsentChecked, setShareConsentChecked] = useState(false);
  const [activeChat, setActiveChat] = useState<{ id: string; title: string } | null>(null);

  const q = useQuery({
    queryKey: ['public-request', id],
    queryFn: () => apiFetch<{ request: PublicRequest }>(`/blood-requests/${id}/public`),
  });

  const profileQuery = useQuery({
    queryKey: ['donor', 'profile'],
    queryFn: () => apiFetch<{ profile: DonorProfile | null }>('/donor/profile'),
    enabled: Boolean(user?.hasDonorProfile),
  });

  const alertsQuery = useQuery({
    queryKey: ['donor', 'alerts'],
    queryFn: () => apiFetch<{ alerts: DonorAlert[] }>('/donor/alerts'),
    enabled: Boolean(user?.hasDonorProfile),
  });

  const checkAccount = useMutation({
    mutationFn: (digits: string) =>
      apiFetch<AccountStatusResponse>('/auth/account-status', {
        method: 'POST',
        body: JSON.stringify({ phone: digits }),
      }),
    onSuccess: (status, digits) => {
      setCheckError(null);
      if (status.hasDonorProfile || status.isDonor) {
        navigate('/login', {
          state: { from: `/r/${id}?donate=1`, role: 'DONOR', phone: digits },
        });
        return;
      }
      setCheckedStatus({ ...status, phone: digits });
    },
    onError: (err) => {
      setCheckError(translateApiError(err, t, 'errors.sendOtp'));
    },
  });

  const respond = useMutation({
    mutationFn: (payload: { action: 'SHARE' | 'PRIVATE'; contactShareConsent?: boolean }) =>
      apiFetch(`/blood-requests/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      setAskingShareConsent(false);
      setShareConsentChecked(false);
      if (searchParams.has('donate')) {
        setSearchParams({}, { replace: true });
      }
      void queryClient.invalidateQueries({ queryKey: ['donor'] });
      void queryClient.invalidateQueries({ queryKey: ['feed'] });
      void queryClient.invalidateQueries({ queryKey: ['requests'] });
    },
  });

  if (q.isPending) return <div className="hh-card hh-page-narrow">{t('common.loading')}</div>;
  if (q.isError || !q.data) {
    return (
      <div className="hh-card hh-empty">
        <p>{t('publicRequest.unavailable')}</p>
        <Link to="/" className="hh-btn hh-btn-secondary">{t('common.goHome')}</Link>
      </div>
    );
  }

  const r = q.data.request;
  const left = Math.max(1, r.unitsNeeded - r.unitsFulfilled);
  const open = r.status === 'OPEN';
  const isEmergency = r.urgency === 'CRITICAL' || r.isSos;
  const locale = getDateLocale(i18n.language);
  const shareText = t('publicRequest.shareBody', { group: r.bloodGroup, hospital: r.hospitalName });

  const hasKnownBloodGroup = Boolean(user?.donorBloodGroup);
  const isCompatibleDonor = hasKnownBloodGroup
    ? isDonorCompatibleWithRequest(user?.donorBloodGroup, r.bloodGroup, r.component)
    : null;
  const isIncompatibleSignedInDonor = hasKnownBloodGroup && isCompatibleDonor === false;

  const existingAlert = alertsQuery.data?.alerts?.find((a) => a.request.id === r.id);
  const alreadyAccepted =
    existingAlert?.responseStatus === 'ACCEPTED_SHARE' || existingAlert?.responseStatus === 'ACCEPTED_PRIVATE';
  const eligibility = profileQuery.data?.profile?.eligibility;

  const handleCopy = async () => {
    const ok = await copyRequestLink(r.id);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  const handleDonateClick = () => {
    if (!user) {
      setCheckError(null);
      setCheckedStatus(null);
      setAuthGateOpen(true);
      return;
    }
    if (!user.hasDonorProfile) {
      navigate(`/register-donor?returnTo=${encodeURIComponent(`/r/${r.id}?donate=1`)}`);
      return;
    }
    setRespondOpen(true);
  };

  const returnToDonate = `/r/${r.id}?donate=1`;
  const cleanDigits = checkPhone.replace(/\D/g, '').slice(-10);

  return (
    <div className="hh-page-narrow hh-stack" style={{ gap: 16 }}>
      <section className={`hh-tracker-hero ${r.isSos ? 'is-sos' : ''}`} style={{ textAlign: 'center' }}>
        <span className="hh-blood-drop hh-blood-drop-lg" style={{ margin: '0 auto' }}>{r.bloodGroup}</span>
        <h1 style={{ margin: '12px 0 4px', fontSize: '1.5rem' }}>
          {open
            ? t(left === 1 ? 'publicRequest.neededHeadline' : 'publicRequest.neededHeadlinePlural', {
                count: left,
                component: translateComponent(r.component, t),
              })
            : t('publicRequest.closedHeadline')}
        </h1>
        <div className="hh-meta" style={{ justifyContent: 'center' }}>
          <span><MapPin size={13} /> {r.hospitalName}{r.areaLabel ? `, ${r.areaLabel}` : ''}</span>
          {r.requiredDate && <span><CalendarDays size={13} /> {new Date(r.requiredDate).toLocaleDateString(locale)}</span>}
          <span>{formatTimeAgo(r.createdAt, t)}</span>
        </div>
        <div className="hh-row" style={{ justifyContent: 'center', gap: 8, marginTop: 10 }}>
          <UrgencyBadge urgency={r.urgency} isSos={r.isSos} />
          {r.isVerified && <span className="hh-badge hh-badge-success"><BadgeCheck size={13} /> {t('common.verified')}</span>}
        </div>
      </section>

      <div className="hh-alert hh-alert-info" style={{ fontSize: '0.84rem' }}>
        <Lock size={15} style={{ flexShrink: 0 }} />
        <span>{t('publicRequest.privacyProtectedNote')}</span>
      </div>

      {open && (
        <div className="hh-stack" style={{ gap: 12 }}>
          {isIncompatibleSignedInDonor ? (
            <div className="hh-alert hh-alert-info" style={{ fontSize: '0.86rem' }}>
              <span>
                {t('publicRequest.incompatibleNotice', {
                  donorGroup: user?.donorBloodGroup,
                  bloodGroup: r.bloodGroup,
                  component: translateComponent(r.component, t),
                })}
              </span>
            </div>
          ) : (
            <>
              {alreadyAccepted && existingAlert ? (
                <section className="hh-card hh-stack" style={{ gap: 10 }}>
                  <div className="hh-alert hh-alert-success" style={{ margin: 0 }}>
                    {existingAlert.responseStatus === 'ACCEPTED_SHARE' ? <Phone size={15} /> : <Lock size={15} />}
                    <span>
                      {existingAlert.responseStatus === 'ACCEPTED_SHARE'
                        ? t('donorAlerts.acceptedShare')
                        : t('donorAlerts.acceptedPrivate')}
                    </span>
                  </div>

                  <div className="hh-card-tinted hh-stack" style={{ gap: 6, padding: '10px 12px' }}>
                    <strong style={{ fontSize: '0.9rem' }}>{t('donorAlerts.requesterDetailsTitle')}</strong>
                    <div className="hh-meta" style={{ fontSize: '0.84rem' }}>
                      {(existingAlert.attendeeName || existingAlert.requesterName) &&
                        existingAlert.requesterName !== 'Requester' && (
                          <span>
                            <strong>{t('donorAlerts.requesterLabelName')}</strong>{' '}
                            {existingAlert.attendeeName || existingAlert.requesterName}
                          </span>
                        )}
                      {(existingAlert.requesterPhone || existingAlert.request.attendeePhone) && (
                        <span>
                          <strong>{t('donorAlerts.mobileLabel')}</strong>{' '}
                          <a href={`tel:${existingAlert.requesterPhone || existingAlert.request.attendeePhone}`}>
                            {existingAlert.requesterPhone || existingAlert.request.attendeePhone}
                          </a>
                        </span>
                      )}
                      {(existingAlert.request.patientFirstName || existingAlert.request.patientName) && (
                        <span>
                          <strong>{t('donorAlerts.patientLabelName')}</strong>{' '}
                          {`${existingAlert.request.patientFirstName ?? ''} ${existingAlert.request.patientLastName ?? ''}`.trim() ||
                            existingAlert.request.patientName}
                        </span>
                      )}
                      <span>
                        <strong>{t('donorAlerts.hospitalLabel')}</strong> {existingAlert.request.hospitalName}
                        {existingAlert.request.areaLabel ? `, ${existingAlert.request.areaLabel}` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                    {(existingAlert.requesterPhone || existingAlert.request.attendeePhone) && (
                      <a
                        href={`tel:${existingAlert.requesterPhone || existingAlert.request.attendeePhone}`}
                        className="hh-btn hh-btn-sm hh-btn-success"
                      >
                        <Phone size={14} /> {t('donorAlerts.callRequesterBtn')}
                      </a>
                    )}
                    {existingAlert.contactRequestId && (
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-secondary"
                        onClick={() =>
                          setActiveChat({
                            id: existingAlert.contactRequestId!,
                            title: `${existingAlert.attendeeName || existingAlert.requesterName} · ${r.hospitalName}`,
                          })
                        }
                      >
                        <MessageCircle size={14} /> {t('donor.chatBtn')}
                      </button>
                    )}
                    <Link to="/donor" className="hh-btn hh-btn-sm hh-btn-secondary">
                      <HeartHandshake size={14} /> {t('requests.goToDonorHub')}
                    </Link>
                  </div>
                </section>
              ) : user?.hasDonorProfile && (respondOpen || searchParams.get('donate') === '1') ? (
                <section className="hh-card hh-stack" style={{ gap: 10 }}>
                  <div className="hh-between" style={{ gap: 8 }}>
                    <strong>{t('publicRequest.respondSectionTitle')}</strong>
                    <span className="hh-badge hh-badge-success">{user.donorBloodGroup}</span>
                  </div>

                  {eligibility && !eligibility.isEligible ? (
                    <div className="hh-alert hh-alert-warning" style={{ margin: 0 }}>
                      <Clock size={16} style={{ flexShrink: 0 }} />
                      <span>
                        {t('donor.cooldownDaysLeft', {
                          days: eligibility.daysRemaining,
                          date: eligibility.nextEligibleDate,
                        })}
                      </span>
                    </div>
                  ) : (
                    <>
                      {respond.isError && (
                        <div className="hh-alert hh-alert-danger">
                          {translateApiError(respond.error, t, 'errors.respondAnswer')}
                        </div>
                      )}

                      {isEmergency ? (
                        askingShareConsent ? (
                          <div className="hh-card-tinted hh-stack" style={{ gap: 10 }}>
                            <label className="hh-row" style={{ alignItems: 'flex-start', cursor: 'pointer', fontSize: '0.88rem' }}>
                              <input
                                type="checkbox"
                                checked={shareConsentChecked}
                                onChange={(e) => setShareConsentChecked(e.target.checked)}
                              />
                              <span>{t('donorAlerts.explicitConsentCheckbox')}</span>
                            </label>
                            <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="hh-btn hh-btn-sm hh-btn-primary"
                                disabled={!shareConsentChecked || respond.isPending}
                                onClick={() => respond.mutate({ action: 'SHARE', contactShareConsent: true })}
                              >
                                <Phone size={14} /> {t('donorAlerts.confirmShareBtn')}
                              </button>
                              <button
                                type="button"
                                className="hh-btn hh-btn-sm hh-btn-secondary"
                                onClick={() => {
                                  setAskingShareConsent(false);
                                  setShareConsentChecked(false);
                                }}
                              >
                                {t('common.back')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="hh-btn hh-btn-primary"
                              disabled={respond.isPending}
                              onClick={() => {
                                setAskingShareConsent(true);
                                setShareConsentChecked(false);
                              }}
                            >
                              <Phone size={15} /> {t('donorAlerts.shareNumberBtn')}
                            </button>
                            <button
                              type="button"
                              className="hh-btn hh-btn-secondary"
                              disabled={respond.isPending}
                              onClick={() => respond.mutate({ action: 'PRIVATE' })}
                            >
                              <Lock size={15} /> {t('donorAlerts.keepPrivateBtn')}
                            </button>
                          </div>
                        )
                      ) : (
                        <div className="hh-stack" style={{ gap: 8 }}>
                          <div className="hh-alert hh-alert-info" style={{ padding: '6px 10px', fontSize: '0.82rem' }}>
                            <Lock size={14} style={{ flexShrink: 0, marginTop: 2 }} />
                            <span>{t('donorAlerts.nonEmergencyPrivacyNote')}</span>
                          </div>
                          <button
                            type="button"
                            className="hh-btn hh-btn-primary"
                            disabled={respond.isPending}
                            onClick={() => respond.mutate({ action: 'PRIVATE' })}
                          >
                            <Lock size={15} /> {t('donorAlerts.keepPrivateBtn')}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </section>
              ) : (
                <button
                  type="button"
                  className="hh-btn hh-btn-lg hh-btn-primary"
                  onClick={handleDonateClick}
                >
                  {t('publicRequest.iCanDonate')}
                </button>
              )}

              {!user && authGateOpen && (
                <section className="hh-card hh-stack" style={{ gap: 12 }} aria-label={t('publicRequest.authCheckTitle')}>
                  <div className="hh-between" style={{ gap: 8 }}>
                    <strong style={{ fontSize: '0.98rem' }}>{t('publicRequest.authCheckTitle')}</strong>
                    <button
                      type="button"
                      className="hh-btn hh-btn-sm hh-btn-secondary"
                      onClick={() => setAuthGateOpen(false)}
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                  <p className="hh-muted" style={{ margin: 0, fontSize: '0.84rem' }}>
                    {t('publicRequest.authCheckDesc')}
                  </p>

                  <form
                    className="hh-row"
                    style={{ gap: 8, flexWrap: 'wrap', alignItems: 'flex-end' }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (cleanDigits.length === 10) {
                        checkAccount.mutate(cleanDigits);
                      }
                    }}
                  >
                    <div style={{ flex: '1 1 200px' }}>
                      <label className="hh-label" htmlFor="public-donate-phone">
                        {t('publicRequest.mobileInputLabel')}
                      </label>
                      <input
                        id="public-donate-phone"
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        className="hh-input"
                        placeholder="9000000101"
                        value={checkPhone}
                        onChange={(e) => {
                          setCheckPhone(e.target.value.replace(/\D/g, '').slice(0, 10));
                          setCheckedStatus(null);
                          setCheckError(null);
                        }}
                      />
                    </div>
                    <button
                      type="submit"
                      className="hh-btn hh-btn-primary"
                      disabled={cleanDigits.length !== 10 || checkAccount.isPending}
                    >
                      {checkAccount.isPending ? t('common.verifying') : t('publicRequest.checkContinueBtn')}
                    </button>
                  </form>

                  {checkError && <div className="hh-alert hh-alert-danger">{checkError}</div>}

                  {checkedStatus && !checkedStatus.hasDonorProfile && (
                    <div className="hh-card-tinted hh-stack" style={{ gap: 10, padding: '12px' }}>
                      <p style={{ margin: 0, fontSize: '0.86rem' }}>
                        {checkedStatus.registered
                          ? t('publicRequest.existingAccountNeedsDonor')
                          : t('publicRequest.notRegisteredChoice')}
                      </p>
                      <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="hh-btn hh-btn-sm hh-btn-secondary"
                          onClick={() =>
                            navigate('/login', {
                              state: {
                                from: returnToDonate,
                                role: checkedStatus.registered ? 'SEEKER' : 'DONOR',
                                phone: checkedStatus.phone,
                              },
                            })
                          }
                        >
                          <LogIn size={14} /> {t('nav.signIn')}
                        </button>
                        <Link
                          to={`/register-donor?returnTo=${encodeURIComponent(returnToDonate)}&phone=${checkedStatus.phone}`}
                          className="hh-btn hh-btn-sm hh-btn-primary"
                        >
                          <UserPlus size={14} /> {t('publicRequest.registerAsDonorBtn')}
                        </Link>
                      </div>
                    </div>
                  )}

                  {!checkedStatus && (
                    <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap', fontSize: '0.82rem' }}>
                      <span className="hh-muted">{t('publicRequest.alreadyRegisteredHint')}</span>
                      <button
                        type="button"
                        className="hh-btn hh-btn-sm hh-btn-secondary"
                        onClick={() =>
                          navigate('/login', {
                            state: {
                              from: returnToDonate,
                              role: 'DONOR',
                              ...(cleanDigits.length === 10 ? { phone: cleanDigits } : {}),
                            },
                          })
                        }
                      >
                        <LogIn size={13} /> {t('nav.signIn')}
                      </button>
                    </div>
                  )}
                </section>
              )}

              <a
                href={mapsUrl(r.hospitalName, r.areaLabel)}
                target="_blank"
                rel="noopener noreferrer"
                className="hh-btn hh-btn-secondary"
              >
                <Navigation size={16} /> {t('common.directions')}
              </a>
            </>
          )}

          <section className="hh-card hh-stack" style={{ gap: 10 }}>
            <div>
              <strong style={{ display: 'block', fontSize: '0.96rem' }}>{t('publicRequest.shareSectionTitle')}</strong>
              <span className="hh-muted" style={{ fontSize: '0.83rem' }}>
                {t('publicRequest.shareSectionHint')}
              </span>
            </div>

            <div className="hh-row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <a
                href={buildWhatsappShareUrl(r.id, shareText)}
                target="_blank"
                rel="noopener noreferrer"
                className="hh-btn hh-btn-sm hh-btn-success"
              >
                <Share2 size={14} /> {t('publicRequest.shareWhatsapp')}
              </a>

              <a href={buildSmsShareUrl(r.id, shareText)} className="hh-btn hh-btn-sm hh-btn-secondary">
                <MessageSquare size={14} /> {t('publicRequest.shareSms')}
              </a>

              <button
                type="button"
                className="hh-btn hh-btn-sm hh-btn-secondary"
                onClick={() => void handleCopy()}
              >
                {copied ? <Check size={14} /> : <Copy size={14} />}
                {copied ? t('publicRequest.linkCopied') : t('publicRequest.copyLinkBtn')}
              </button>

              {canUseNativeShare() && (
                <button
                  type="button"
                  className="hh-btn hh-btn-sm hh-btn-primary"
                  onClick={() => void shareRequest(r.id, shareText, t('publicRequest.shareTitle'))}
                >
                  <Share2 size={14} /> {t('publicRequest.shareNative')}
                </button>
              )}
            </div>
          </section>

          <p className="hh-muted" style={{ textAlign: 'center', fontSize: '0.82rem', margin: 0 }}>
            {t('publicRequest.neverPayNote')}
          </p>
        </div>
      )}

      <ChatDrawer
        requestId={activeChat?.id ?? null}
        title={activeChat?.title ?? ''}
        onClose={() => setActiveChat(null)}
      />
    </div>
  );
}
