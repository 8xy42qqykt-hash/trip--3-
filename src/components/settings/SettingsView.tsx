import React, { useState, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Copy,
  Check,
  Camera,
  SignOut,
  CalendarBlank,
  PaperPlaneTilt,
  Trash,
  ShieldCheck,
  User,
  X,
  CaretDown,
  ArrowClockwise,
} from '@phosphor-icons/react';
import { useAuth } from '../../context/AuthContext';
import { useTrip } from '../../context/TripContext';
import { TripInvitation, TripMember } from '../../types';
import { Avatar } from '../common/Avatar';
import { DatePickerModal } from '../common/DatePickerModal';
import { BottomSheet } from '../common/BottomSheet';
import { formatTripDate } from '../../utils/date';
import { uploadAsset } from '../../lib/supabase';
import { isCloudActive, supabase } from '../../lib/supabase';
import { PWAInstallPrompt } from '../common/PWAInstallPrompt';
import { CollapsingHeaderLayout } from '../common/CollapsingHeaderLayout';
import { NotificationPermissionButton } from './NotificationPermissionButton';
import { LocationSharingToggle } from './LocationSharingToggle';
import { useLanguage } from '../../context/LanguageContext';
import { LiquidGlass } from '../ui/LiquidGlass';
import { AnimatePresence, motion } from 'motion/react';

interface SettingsViewProps {
  onNavigateToMessages?: (mentionName?: string) => void;
  secondaryTab?: 'groceries' | 'games';
  onSecondaryTabChange?: (tab: 'groceries' | 'games') => void;
}

interface LanguageMenuPosition {
  left: number;
  top: number;
  width: number;
  height: number;
  transformOrigin: 'bottom center' | 'top center';
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  onNavigateToMessages,
  secondaryTab = 'games',
  onSecondaryTabChange,
}) => {
  const { language, setLanguage, t } = useLanguage();
  const [isLanguageMenuOpen, setIsLanguageMenuOpen] = useState(false);
  const [languageMenuPosition, setLanguageMenuPosition] = useState<LanguageMenuPosition | null>(null);
  const languageButtonRef = useRef<HTMLButtonElement>(null);
  const measureLanguageMenuPosition = React.useCallback(() => {
    const button = languageButtonRef.current;
    if (!button) return;
    const viewport = window.visualViewport;
    const viewportLeft = viewport?.offsetLeft ?? 0;
    const viewportTop = viewport?.offsetTop ?? 0;
    const viewportWidth = viewport?.width ?? window.innerWidth;
    const viewportHeight = viewport?.height ?? window.innerHeight;
    const rect = button.getBoundingClientRect();
    const width = Math.min(rect.width, Math.max(0, viewportWidth - 16));
    const spaceAbove = Math.max(0, rect.top - viewportTop - 8);
    const spaceBelow = Math.max(0, viewportTop + viewportHeight - rect.bottom - 8);
    const opensAbove = spaceBelow < 100 && spaceAbove > spaceBelow;
    const availableHeight = opensAbove ? spaceAbove : spaceBelow;
    const height = Math.min(100, availableHeight);
    const left = Math.max(viewportLeft + 8, Math.min(rect.left, viewportLeft + viewportWidth - width - 8));
    const top = opensAbove
      ? Math.max(viewportTop + 8, rect.top - height - 8)
      : Math.min(viewportTop + viewportHeight - height - 8, rect.bottom + 8);
    setLanguageMenuPosition({
      left,
      top,
      width,
      height,
      transformOrigin: opensAbove ? 'bottom center' : 'top center',
    });
  }, []);
  React.useEffect(() => {
    if (!isLanguageMenuOpen) return;
    const reposition = () => measureLanguageMenuPosition();
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsLanguageMenuOpen(false);
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    window.visualViewport?.addEventListener('resize', reposition);
    window.visualViewport?.addEventListener('scroll', reposition);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('resize', reposition);
      window.removeEventListener('scroll', reposition, true);
      window.visualViewport?.removeEventListener('resize', reposition);
      window.visualViewport?.removeEventListener('scroll', reposition);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, [isLanguageMenuOpen, measureLanguageMenuPosition]);
  const [isCheckingForUpdate, setIsCheckingForUpdate] = useState(false);
  const [appUpdateStatus, setAppUpdateStatus] = useState('');
  const { user, profile, updateProfile, signOut } = useAuth();
  const {
    currentTrip,
    tripMembers,
    isOwner,
    updateTrip,
    removeMember,
    createTripInvitations,
  } = useTrip();

  // Avatar upload
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Edit Name
  const [editingName, setEditingName] = useState(false);
  const [displayName, setDisplayName] = useState(profile?.display_name || '');

  // Edit Trip (owner only)
  const [tripName, setTripName] = useState(currentTrip?.name || '');
  const [startDate, setStartDate] = useState(currentTrip?.start_date || '');
  const [endDate, setEndDate] = useState(currentTrip?.end_date || '');
  const [activeDatePicker, setActiveDatePicker] = useState<'start' | 'end' | null>(null);
  const [savedTripNotice, setSavedTripNotice] = useState(false);

  // Copy code feedback
  const [copiedCode, setCopiedCode] = useState(false);

  // Member details sheet
  const [selectedMember, setSelectedMember] = useState<TripMember | null>(null);
  const [copiedMemberName, setCopiedMemberName] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);
  const [inviteEmails, setInviteEmails] = useState('');
  const [inviteStatus, setInviteStatus] = useState('');
  const [isInviting, setIsInviting] = useState(false);
  const [sentInvitations, setSentInvitations] = useState<TripInvitation[]>([]);

  // Long press refs
  const longPressTimerRef = useRef<NodeJS.Timeout | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressCleanupRef = useRef<(() => void) | null>(null);
  const didLongPressRef = useRef(false);
  const memberGestureCancelledRef = useRef(false);

  React.useEffect(() => () => {
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressCleanupRef.current?.();
  }, []);

  React.useEffect(() => {
    if (!currentTrip || !supabase || !isCloudActive) {
      setSentInvitations([]);
      return;
    }
    let cancelled = false;
    const client = supabase;
    const refreshSentInvitations = () => {
      void client.from('trip_invitations')
        .select('id, trip_id, inviter_id, invitee_user_id, email, status, created_at, expires_at')
        .eq('trip_id', currentTrip.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })
        .then(({ data, error }) => {
        if (error) {
          console.error('Could not load sent trip invitations:', error);
          return;
        }
        if (!cancelled) setSentInvitations((data || []) as TripInvitation[]);
      });
    };
    refreshSentInvitations();
    const channel = client.channel(`sent-trip-invitations:${currentTrip.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'trip_invitations',
        filter: `trip_id=eq.${currentTrip.id}`,
      }, refreshSentInvitations)
      .subscribe();
    return () => {
      cancelled = true;
      void client.removeChannel(channel);
    };
  }, [currentTrip?.id]);

  if (!currentTrip) return null;

  const handleInvite = async () => {
    const emails = inviteEmails.split(/[\s,;]+/).filter(Boolean);
    if (emails.length === 0) return;
    setIsInviting(true);
    setInviteStatus('');
    const result = await createTripInvitations(emails);
    if (result.error) {
      setInviteStatus(result.error);
    } else {
      setInviteEmails('');
      setInviteStatus(result.warning || `Invitation${emails.length === 1 ? '' : 's'} created.`);
      if (supabase) {
        const { data, error } = await supabase
          .from('trip_invitations')
          .select('id, trip_id, inviter_id, invitee_user_id, email, status, created_at, expires_at')
          .eq('trip_id', currentTrip.id)
          .eq('status', 'pending')
          .order('created_at', { ascending: false });
        if (error) console.error('Could not refresh sent invitations:', error);
        else setSentInvitations((data || []) as TripInvitation[]);
      }
    }
    setIsInviting(false);
  };

  const cancelInvitation = async (invitationId: string) => {
    if (!supabase) return;
    const { error } = await supabase.from('trip_invitations').update({ status: 'cancelled' }).eq('id', invitationId);
    if (error) {
      setInviteStatus(`Could not cancel invitation: ${error.message}`);
      return;
    }
    setSentInvitations((current) => current.filter((invitation) => invitation.id !== invitationId));
  };

  const resendInvitation = async (invitationId: string) => {
    if (!supabase) return;
    const { error } = await supabase.functions.invoke('send-trip-invite', { body: { invitationId } });
    setInviteStatus(error ? `Could not resend invitation: ${error.message}` : 'Invitation email resent.');
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(currentTrip.invite_code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleAvatarSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const publicUrl = await uploadAsset(file, 'avatars');
      await updateProfile({ avatar_url: publicUrl });
    } catch (err) {
      console.warn('Avatar upload error:', err);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveName = async () => {
    if (!displayName.trim()) return;
    await updateProfile({ display_name: displayName.trim() });
    setEditingName(false);
  };

  const handleSaveTrip = async () => {
    if (!tripName.trim() || !startDate || !endDate) return;
    await updateTrip({
      name: tripName.trim(),
      start_date: startDate,
      end_date: endDate,
    });
    setSavedTripNotice(true);
    setTimeout(() => setSavedTripNotice(false), 2000);
  };

  const openMemberSheet = (m: TripMember) => {
    setSelectedMember(m);
    setCopiedMemberName(false);
    setConfirmRemove(false);
  };

  const cancelMemberLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressCleanupRef.current?.();
    longPressCleanupRef.current = null;
    longPressStartRef.current = null;
  };

  const handleMemberPointerDown = (m: TripMember, event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    cancelMemberLongPress();
    didLongPressRef.current = false;
    memberGestureCancelledRef.current = false;
    const pointerId = event.pointerId;
    longPressStartRef.current = { x: event.clientX, y: event.clientY };
    const cancelForMovement = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== pointerId || !longPressStartRef.current) return;
      const dx = Math.abs(moveEvent.clientX - longPressStartRef.current.x);
      const dy = Math.abs(moveEvent.clientY - longPressStartRef.current.y);
      if (dx > 10 || dy > 10) {
        memberGestureCancelledRef.current = true;
        cancelMemberLongPress();
      }
    };
    const cancelForRelease = (releaseEvent: PointerEvent) => {
      if (releaseEvent.pointerId !== pointerId) return;
      if (releaseEvent.type === 'pointercancel') memberGestureCancelledRef.current = true;
      cancelMemberLongPress();
    };
    const cancelForScroll = () => {
      memberGestureCancelledRef.current = true;
      cancelMemberLongPress();
    };
    window.addEventListener('pointermove', cancelForMovement, true);
    window.addEventListener('pointerup', cancelForRelease, true);
    window.addEventListener('pointercancel', cancelForRelease, true);
    window.addEventListener('scroll', cancelForScroll, true);
    longPressCleanupRef.current = () => {
      window.removeEventListener('pointermove', cancelForMovement, true);
      window.removeEventListener('pointerup', cancelForRelease, true);
      window.removeEventListener('pointercancel', cancelForRelease, true);
      window.removeEventListener('scroll', cancelForScroll, true);
    };
    longPressTimerRef.current = setTimeout(() => {
      didLongPressRef.current = true;
      openMemberSheet(m);
    }, 320);
  };

  const handleMemberPointerUp = () => {
    cancelMemberLongPress();
  };

  const handleMemberClick = (m: TripMember) => {
    if (didLongPressRef.current || memberGestureCancelledRef.current) {
      didLongPressRef.current = false;
      memberGestureCancelledRef.current = false;
      return;
    }
    openMemberSheet(m);
  };

  const handleCopyMemberName = () => {
    if (!selectedMember) return;
    const name = selectedMember.profile?.display_name || t('Member');
    navigator.clipboard.writeText(name);
    setCopiedMemberName(true);
    setTimeout(() => setCopiedMemberName(false), 2000);
  };

  const handleChatWithMember = () => {
    if (!selectedMember) return;
    const name = selectedMember.profile?.display_name || t('Member');
    setSelectedMember(null);
    if (onNavigateToMessages) {
      onNavigateToMessages(name);
    }
  };

  const handleRemoveMember = async () => {
    if (!selectedMember) return;
    setIsRemoving(true);
    try {
      await removeMember(selectedMember.user_id);
      setSelectedMember(null);
    } catch (err) {
      console.warn('Failed to remove member:', err);
    } finally {
      setIsRemoving(false);
      setConfirmRemove(false);
    }
  };

  const handleAppUpdate = async () => {
    if (!('serviceWorker' in navigator)) {
      setAppUpdateStatus(t('App updates are not supported by this browser.'));
      return;
    }
    setIsCheckingForUpdate(true);
    setAppUpdateStatus(t('Checking for app updates…'));
    try {
      const registration = await navigator.serviceWorker.getRegistration(window.location.href);
      if (!registration) {
        throw new Error(t('Could not find the app update service.'));
      }

      let updateFoundTimeout = 0;
      const updateFound = new Promise<ServiceWorker | null>((resolve) => {
        const onUpdateFound = () => {
          registration.removeEventListener('updatefound', onUpdateFound);
          window.clearTimeout(updateFoundTimeout);
          resolve(registration.installing || null);
        };
        registration.addEventListener('updatefound', onUpdateFound, { once: true });
        updateFoundTimeout = window.setTimeout(() => {
          registration.removeEventListener('updatefound', onUpdateFound);
          resolve(null);
        }, 3_000);
      });
      await registration.update();
      let worker = registration.waiting;
      if (!worker && registration.installing) worker = registration.installing;
      if (!worker) worker = await updateFound;
      if (worker && worker.state !== 'installed') {
        await new Promise<void>((resolve, reject) => {
          const timeout = window.setTimeout(() => {
            worker?.removeEventListener('statechange', onStateChange);
            reject(new Error(t('The app update is taking too long. Please try again.')));
          }, 30_000);
          const onStateChange = () => {
            if (worker?.state === 'installed') {
              window.clearTimeout(timeout);
              worker.removeEventListener('statechange', onStateChange);
              resolve();
            } else if (worker?.state === 'redundant') {
              window.clearTimeout(timeout);
              worker.removeEventListener('statechange', onStateChange);
              reject(new Error(t('The app update could not be installed.')));
            }
          };
          worker?.addEventListener('statechange', onStateChange);
        });
      }

      let reloaded = false;
      const reloadLatestFiles = () => {
        if (reloaded) return;
        reloaded = true;
        const freshUrl = new URL(window.location.href);
        freshUrl.searchParams.set('_appUpdate', String(Date.now()));
        window.location.replace(freshUrl.toString());
      };

      if (worker?.state === 'installed' && registration.waiting === worker) {
        setAppUpdateStatus(t('Update found. Reloading the app…'));
        const onControllerChange = () => reloadLatestFiles();
        navigator.serviceWorker.addEventListener('controllerchange', onControllerChange, { once: true });
        const activationTimeout = window.setTimeout(() => {
          navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
          reloadLatestFiles();
        }, 10_000);
        const onWorkerStateChange = () => {
          if (worker?.state === 'activated') {
            window.clearTimeout(activationTimeout);
            worker.removeEventListener('statechange', onWorkerStateChange);
            reloadLatestFiles();
          } else if (worker?.state === 'redundant') {
            window.clearTimeout(activationTimeout);
            worker.removeEventListener('statechange', onWorkerStateChange);
            navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
            setAppUpdateStatus(t('The app update could not be installed.'));
          }
        };
        worker.addEventListener('statechange', onWorkerStateChange);
        worker.postMessage({ type: 'SKIP_WAITING' });
        return;
      }

      setAppUpdateStatus(t('App is already up to date. Reloading the latest files…'));
      window.setTimeout(reloadLatestFiles, 350);
    } catch (error) {
      console.error('Could not update the installed app:', error);
      setAppUpdateStatus(error instanceof Error ? error.message : t('Could not check for app updates.'));
    } finally {
      setIsCheckingForUpdate(false);
    }
  };

  return (
    <CollapsingHeaderLayout title={t('Settings')} showScrolledBorder={false} animateContentEntrance>
      <div className="space-y-5 pt-2 pb-24">
        <div className="flex flex-col items-center rounded-3xl bg-[#1c1c1e] px-4 py-5 text-center">
          <div className="relative mb-3">
            <Avatar
              name={profile?.display_name}
              avatarUrl={profile?.avatar_url}
              color={profile?.color}
              size={84}
            />
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => fileInputRef.current?.click()}
              className="absolute bottom-0 right-0 w-8 h-8 rounded-full border border-white/[0.1] bg-[#0A84FF] text-white flex items-center justify-center active:scale-90 cursor-pointer shadow-md transition-transform"
              title={t('Change avatar')}
            >
              <Camera size={15} weight="bold" />
            </button>
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              onChange={handleAvatarSelect}
              className="hidden"
            />
          </div>

          {editingName ? (
            <div className="flex items-center gap-2 mt-1">
              <input
                type="text"
                autoFocus
                inputMode="text"
                enterKeyHint="done"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveName();
                  }
                }}
                className="h-10 rounded-full border border-white/[0.08] bg-[#242428] px-4 text-center text-[17px] font-bold text-white outline-none"
              />
              <button
                type="button"
                onClick={handleSaveName}
                className="rounded-full border border-white/[0.04] px-4 py-2 text-sm font-bold text-[#0A84FF] active-press cursor-pointer"
              >
                {t('Save')}
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDisplayName(profile?.display_name || '');
                setEditingName(true);
              }}
              className="text-lg font-bold text-white mt-0.5 active:scale-98 cursor-pointer transition-transform"
            >
              {profile?.display_name || t('User')}
            </button>
          )}

          <div className="mt-3 flex items-center gap-2" aria-label={t('Choose profile icon color')}>
            {['#0A84FF', '#34C759', '#FF9500', '#AF52DE', '#FF2D55', '#00C7BE', '#5856D6'].map((color) => (
              <button
                key={color}
                type="button"
                aria-label={`${t('Use profile color')} ${color}`}
                aria-pressed={profile?.color === color && !profile?.avatar_url}
                onClick={() => void updateProfile({ color, avatar_url: null })}
                className="h-7 w-7 rounded-full border-2 border-white/[0.04] shadow-sm active:scale-90"
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </div>

        <div className="space-y-5">
          <section>
            <h3 className="mb-2 px-4 text-xs font-semibold uppercase tracking-wide text-slate-400">{t('Trip')}</h3>
            <div className="overflow-hidden rounded-2xl bg-[#1c1c1e] divide-y divide-white/[0.08]">
              <div className="px-4 py-3"><NotificationPermissionButton /></div>
              <div className="px-4 py-3"><LocationSharingToggle tripId={currentTrip.id} userId={user?.id} /></div>
            </div>
          </section>
          <section>
            <h3 className="mb-2 px-4 text-xs font-semibold uppercase tracking-wide text-slate-400">{t('Second navigation tab')}</h3>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#1c1c1e] p-1.5">
              {([
                { value: 'games', label: t('Games') },
                { value: 'groceries', label: t('Groceries') },
              ] as const).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={secondaryTab === option.value}
                  onClick={() => onSecondaryTabChange?.(option.value)}
                  className={`min-h-11 rounded-xl px-3 text-sm font-semibold transition-colors ${
                    secondaryTab === option.value ? 'bg-[#0A84FF] text-white' : 'text-slate-300 hover:bg-white/[0.06]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </section>
          <section>
            <h3 className="mb-2 px-4 text-xs font-semibold uppercase tracking-wide text-slate-400">{t('Language')}</h3>
            <div className="relative">
              <button
                ref={languageButtonRef}
                type="button"
                aria-haspopup="listbox"
                aria-expanded={isLanguageMenuOpen}
                aria-label={t('Language')}
                onClick={() => {
                  if (isLanguageMenuOpen) {
                    setIsLanguageMenuOpen(false);
                  } else {
                    measureLanguageMenuPosition();
                    setIsLanguageMenuOpen(true);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setIsLanguageMenuOpen(false);
                }}
                className="flex min-h-12 w-full items-center justify-between rounded-2xl bg-[#1c1c1e] px-4 text-left text-sm font-semibold text-white transition-colors hover:bg-[#26262a] active:bg-[#2b2b30]"
              >
                <span>{language === 'fi' ? 'Suomi' : 'English'}</span>
                <CaretDown
                  size={18}
                  weight="bold"
                  className={`text-slate-400 transition-transform duration-200 ${isLanguageMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>
            </div>
          </section>
        </div>
        {isOwner && <section className="space-y-3 rounded-2xl bg-[#1c1c1e] p-4">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">{t('Invite people')}</h3>
          </div>
          <textarea
            value={inviteEmails}
            onChange={(event) => setInviteEmails(event.target.value)}
            placeholder="name@example.com"
            rows={2}
            inputMode="email"
            autoCapitalize="none"
            className="w-full resize-none rounded-2xl border border-white/[0.08] bg-[#242428] px-4 py-3 text-[16px] text-white outline-none placeholder:text-slate-500"
          />
          <button
            type="button"
            onClick={() => void handleInvite()}
            disabled={isInviting || !inviteEmails.trim()}
            className="h-12 w-full rounded-full border border-white/[0.1] bg-[#0A84FF] px-4 text-sm font-bold text-white shadow-sm transition-colors hover:bg-[#007AFF] disabled:opacity-50"
          >
            {t(isInviting ? 'Sending…' : 'Send invitations')}
          </button>
          {inviteStatus && <p role="status" className="text-xs text-slate-300">{t(inviteStatus)}</p>}
          {sentInvitations.length > 0 && (
            <div className="space-y-2 pt-1">
              <h4 className="text-xs font-bold uppercase tracking-wide text-slate-400">{t('Pending invitations')}</h4>
              {sentInvitations.map((invitation) => (
                <div key={invitation.id} className="flex min-h-12 items-center gap-2 rounded-xl bg-[#2b2b30] px-3 py-2">
                  <span className="min-w-0 flex-1 truncate text-sm text-white">{invitation.email}</span>
                  <button type="button" onClick={() => void resendInvitation(invitation.id)} className="min-h-9 rounded-full px-3 text-xs font-semibold text-[#70baff]">{t('Resend')}</button>
                  <button type="button" onClick={() => void cancelInvitation(invitation.id)} className="min-h-9 rounded-full px-3 text-xs font-semibold text-red-300">{t('Cancel')}</button>
                </div>
              ))}
            </div>
          )}
        </section>}
        {/* Trip Info & Invite Code - Clean row */}
        <div className="space-y-2 rounded-2xl bg-[#1c1c1e] p-4">
          <div className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
            {t('Invite Code')}
          </div>
          <div className="flex items-center justify-between gap-3 px-1 pt-1">
            <div>
              <span className="text-2xl font-mono font-extrabold tracking-widest text-white">
                {currentTrip.invite_code}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="flex items-center gap-1.5 rounded-full bg-[#2b2b30] px-4 py-2 text-xs font-semibold text-white transition-colors active:bg-[#38383d] active-press"
            >
              {copiedCode ? (
                <>
                  <Check size={14} weight="bold" className="text-emerald-400" />
                  <span>{t('Copied')}</span>
                </>
              ) : (
                <>
                  <Copy size={14} weight="bold" />
                  <span>{t('Copy')}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Owner Trip Details Editor - Clean without border panels */}
        {isOwner && (
          <div className="space-y-3 rounded-2xl bg-[#1c1c1e] p-4">
            <div className="px-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
              {t('Trip Details (Owner)')}
            </div>
            <div className="space-y-3 px-1">
              <div>
                <label className="text-xs font-medium text-slate-400 block mb-1">
                  {t('Trip Name')}
                </label>
                <input
                  type="text"
                  value={tripName}
                  onChange={(e) => setTripName(e.target.value)}
                  placeholder={t('e.g. Hawaii Summer 2026')}
                  className="h-12 w-full rounded-2xl border border-white/[0.08] bg-[#242428] px-4 text-[16px] text-white outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveDatePicker('start')}
                  className="flex h-12 items-center justify-between rounded-2xl border border-white/[0.08] bg-[#242428] px-4 text-left transition-colors active:bg-[#303035]"
                >
                  <div className="truncate">
                    <span className="text-[10px] text-slate-400 block leading-tight">{t('Start Date')}</span>
                    <span className="text-xs font-semibold text-white">
                      {startDate ? formatTripDate(startDate) : t('Select')}
                    </span>
                  </div>
                  <CalendarBlank size={16} className="text-slate-400 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDatePicker('end')}
                  className="flex h-12 items-center justify-between rounded-2xl border border-white/[0.08] bg-[#242428] px-4 text-left transition-colors active:bg-[#303035]"
                >
                  <div className="truncate">
                    <span className="text-[10px] text-slate-400 block leading-tight">{t('End Date')}</span>
                    <span className="text-xs font-semibold text-white">
                      {endDate ? formatTripDate(endDate) : t('Select')}
                    </span>
                  </div>
                  <CalendarBlank size={16} className="text-slate-400 shrink-0" />
                </button>
              </div>
              <div>
                <button
                  type="button"
                  onClick={handleSaveTrip}
                  className="w-full h-12 rounded-full border border-white/[0.1] bg-[#0A84FF] text-white font-bold text-sm active-press cursor-pointer shadow-sm hover:bg-[#007AFF]"
                >
                  {t(savedTripNotice ? 'Saved!' : 'Save Changes')}
                </button>
              </div>
            </div>

            <DatePickerModal
              isOpen={activeDatePicker === 'start'}
              onClose={() => setActiveDatePicker(null)}
              selectedDate={startDate}
              onSelectDate={(d) => {
                setStartDate(d);
                if (d > endDate) setEndDate(d);
              }}
            />
            <DatePickerModal
              isOpen={activeDatePicker === 'end'}
              onClose={() => setActiveDatePicker(null)}
              selectedDate={endDate}
              onSelectDate={(d) => {
                setEndDate(d);
                if (d < startDate) setStartDate(d);
              }}
            />
          </div>
        )}

        {/* Members - Clean divided list with Long-Click & Tap interactions */}
        <div className="overflow-hidden rounded-2xl bg-[#1c1c1e]">
          <div className="flex items-center justify-between px-4 pb-2 pt-4 text-xs font-semibold uppercase tracking-wide text-slate-400">
            <span>{t('Members')} ({tripMembers.length})</span>
          </div>
          <div className="divide-y divide-white/[0.08]">
            {tripMembers.map((m) => (
              <div
                key={m.user_id}
                onPointerDown={(event) => handleMemberPointerDown(m, event)}
                onPointerUp={handleMemberPointerUp}
                onPointerCancel={handleMemberPointerUp}
                onClick={() => handleMemberClick(m)}
                className="flex min-h-[60px] cursor-pointer items-center justify-between px-4 py-2.5 transition-colors hover:bg-white/[0.04] active:bg-white/[0.07]"
                title={t('Tap or hold for member profile')}
              >
                <div className="flex items-center gap-3">
                  <Avatar
                    name={m.profile?.display_name}
                    avatarUrl={m.profile?.avatar_url}
                    color={m.profile?.color}
                    size={36}
                  />
                  <div>
                    <div className="text-sm font-semibold text-white flex items-center gap-1.5">
                      <span>{m.profile?.display_name || t('Member')}</span>
                      {user?.id === m.user_id && (
                        <span className="text-[11px] text-slate-400 font-normal">{t('(You)')}</span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {t(m.role === 'owner' ? 'Trip Organizer' : 'Member')}
                    </div>
                  </div>
                </div>
                {m.role === 'owner' ? (
                  <span className="text-[11px] font-bold text-[#0A84FF] bg-[#0A84FF]/20 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                    <ShieldCheck size={12} weight="bold" />
                    <span>{t('Owner')}</span>
                  </span>
                ) : (
                  <span className="text-xs text-slate-500">{t('View')}</span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Install App */}
        <div className="flex justify-center rounded-2xl bg-[#1c1c1e] p-4">
          <PWAInstallPrompt />
        </div>

        {/* Update App */}
        <div className="space-y-2 pt-2">
          <button
            type="button"
            onClick={() => void handleAppUpdate()}
            disabled={isCheckingForUpdate}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#1c1c1e] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#26262a] active-press disabled:opacity-60"
          >
            <ArrowClockwise size={18} weight="bold" className={isCheckingForUpdate ? 'animate-spin' : ''} />
            <span>{t('Update App')}</span>
          </button>
          {appUpdateStatus && <p role="status" className="text-center text-xs text-slate-400">{appUpdateStatus}</p>}
        </div>

        {/* Sign Out */}
        <div className="rounded-2xl bg-red-500/[0.08] p-2 pb-6">
          <button
            type="button"
            onClick={signOut}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold text-red-400 active-press cursor-pointer transition-colors hover:bg-red-500/[0.08]"
          >
            <SignOut size={18} weight="bold" />
            <span>{t('Sign Out')}</span>
          </button>
        </div>
      </div>

      {createPortal(
        <AnimatePresence>
          {isLanguageMenuOpen && languageMenuPosition && (
            <>
              <motion.button
                type="button"
                aria-label={t('Close language menu')}
                onClick={() => setIsLanguageMenuOpen(false)}
                className="fixed inset-0 z-[10999] cursor-default"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16, ease: 'easeOut' }}
              />
              <LiquidGlass
                as={motion.div}
                role="listbox"
                aria-label={t('Language')}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 280, damping: 22 }}
                className="z-[11000] overflow-hidden rounded-3xl p-1.5 shadow-[0_12px_32px_rgba(0,0,0,0.5)]"
                solid
                tint="rgba(32,32,36,0.98)"
                style={{
                  position: 'fixed',
                  left: languageMenuPosition.left,
                  top: languageMenuPosition.top,
                  width: languageMenuPosition.width,
                  height: languageMenuPosition.height,
                  maxHeight: languageMenuPosition.height,
                  transformOrigin: languageMenuPosition.transformOrigin,
                }}
              >
                {([
                  { value: 'en', label: 'English' },
                  { value: 'fi', label: 'Suomi' },
                ] as const).map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="option"
                    aria-selected={language === option.value}
                    onClick={() => {
                      setLanguage(option.value);
                      void updateProfile({ language: option.value });
                      setIsLanguageMenuOpen(false);
                    }}
                    className={`flex min-h-11 w-full items-center justify-between rounded-full px-4 text-left text-sm font-medium transition-colors ${
                      language === option.value ? 'bg-white/[0.1] text-white' : 'text-slate-300 hover:bg-white/[0.06]'
                    }`}
                  >
                    {option.label}
                    {language === option.value && <Check size={17} weight="bold" className="text-[#0A84FF]" />}
                  </button>
                ))}
              </LiquidGlass>
            </>
          )}
        </AnimatePresence>,
        document.body,
      )}

      {/* Member Profile Bottom Sheet */}
      <BottomSheet
        isOpen={Boolean(selectedMember)}
        onClose={() => {
          setSelectedMember(null);
          setConfirmRemove(false);
        }}
      >
        {selectedMember && (
          <div className="p-5 flex flex-col items-center text-center">
            {/* Large Avatar */}
            <div className="mb-3.5 relative">
              <Avatar
                name={selectedMember.profile?.display_name}
                avatarUrl={selectedMember.profile?.avatar_url}
                color={selectedMember.profile?.color}
                size={72}
              />
            </div>

            {/* Name & Role */}
            <h3 className="text-xl font-bold text-white mb-1">
              {selectedMember.profile?.display_name || t('Member')}
            </h3>

            <div className="flex items-center gap-1.5 mb-6">
              {selectedMember.role === 'owner' ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0A84FF] bg-[#0A84FF]/15 px-3 py-1 rounded-full">
                  <ShieldCheck size={14} weight="bold" />
                  <span>{t('Trip Owner')}</span>
                </span>
              ) : (
                <span className="text-xs font-medium text-slate-400 bg-white/10 px-3 py-1 rounded-full">
                  {t('Trip Member')}
                </span>
              )}
              {user?.id === selectedMember.user_id && (
                <span className="text-xs font-semibold text-emerald-400 bg-emerald-500/15 px-2.5 py-1 rounded-full">
                  {t('You')}
                </span>
              )}
            </div>

            {/* Action Buttons */}
            <div className="w-full space-y-2.5 mb-2">
              {/* Chat / Mention */}
              <button
                type="button"
                onClick={handleChatWithMember}
                className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-white/[0.1] bg-[#0A84FF] px-4 text-sm font-semibold text-white active-press cursor-pointer shadow-sm transition-colors hover:bg-[#007AFF]"
              >
                <PaperPlaneTilt size={18} weight="bold" />
                <span>{t('Send Message / Mention')}</span>
              </button>

              {/* Copy Name */}
              <button
                type="button"
                onClick={handleCopyMemberName}
                className="flex h-12 w-full items-center justify-center gap-2.5 rounded-full border border-white/[0.04] bg-white/10 px-4 text-sm font-semibold text-white active-press cursor-pointer transition-colors hover:bg-white/15"
              >
                {copiedMemberName ? (
                  <>
                    <Check size={18} weight="bold" className="text-emerald-400" />
                    <span>{t('Copied!')}</span>
                  </>
                ) : (
                  <>
                    <Copy size={18} weight="bold" />
                    <span>{t('Copy Name')}</span>
                  </>
                )}
              </button>

              {/* Owner actions: Remove Member */}
              {isOwner && user?.id !== selectedMember.user_id && (
                <div className="pt-2">
                  {confirmRemove ? (
                    <div className="space-y-3 rounded-3xl border border-red-500/20 bg-red-500/15 p-3.5 text-left">
                      <div className="text-xs text-red-300">
                        {t('Remove')} <strong className="text-white">{selectedMember.profile?.display_name}</strong> {t('from this trip? They will lose access to all trip data.')}
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={isRemoving}
                          onClick={handleRemoveMember}
                          className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full border border-white/[0.04] bg-red-600 px-4 text-xs font-bold text-white active-press cursor-pointer hover:bg-red-700"
                        >
                          <Trash size={14} weight="bold" />
                          {t(isRemoving ? 'Removing...' : 'Yes, Remove')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmRemove(false)}
                          className="h-10 rounded-full border border-white/[0.04] bg-white/10 px-4 text-xs font-semibold text-slate-300 active-press cursor-pointer"
                        >
                          {t('Cancel')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRemove(true)}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-white/[0.04] bg-red-500/10 px-4 text-sm font-semibold text-red-400 active-press cursor-pointer transition-colors hover:bg-red-500/20"
                    >
                      <Trash size={18} weight="bold" />
                      <span>{t('Remove from Trip')}</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Close Button */}
            <button
              type="button"
              onClick={() => {
                setSelectedMember(null);
                setConfirmRemove(false);
              }}
              className="mt-3 text-xs font-semibold text-slate-400 hover:text-white py-2 px-4 cursor-pointer"
            >
              Done
            </button>
          </div>
        )}
      </BottomSheet>
    </CollapsingHeaderLayout>
  );
};
