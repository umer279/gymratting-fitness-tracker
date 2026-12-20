import React, { useEffect, useRef, useState } from 'react';
import { useFitness } from '../context/FitnessContext';
import { AVATARS } from '../constants';
import { LogOut, ShieldAlert, DownloadCloud, Share, Menu, RefreshCw, Unlink, Download, Upload } from 'lucide-react';
import { buildBackup, parseBackup, rowsToRestore } from '../lib/backup';
import { stravaCall, startStravaConnect, StravaStatus } from '../lib/strava';
import { formatDate } from '../lib/format';
import { IS_DEMO, exitDemo } from '../lib/demo';
import { supabase } from '../lib/supabaseClient';
import { useLanguage } from '../context/LanguageContext';
import { Button, Field, Segmented, Sheet, inputClass, useFeedback, cx } from './ui';

const StravaSection: React.FC = () => {
  const { refetchUserData } = useFitness();
  const { language, t } = useLanguage();
  const { confirm, toast } = useFeedback();
  const [status, setStatus] = useState<StravaStatus | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    stravaCall<StravaStatus>('status').then(setStatus).catch(() => setStatus({ connected: false }));
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { console.error(e); toast(t('strava_sync_failed'), 'error'); }
    setBusy(false);
  };

  const handleSync = () => run(async () => {
    const r = await stravaCall<{ imported: number; enriched?: number }>('sync');
    toast(r.imported > 0 ? t('strava_imported_toast', { count: r.imported }) : t('strava_up_to_date'));
    if (r.imported > 0 || (r.enriched ?? 0) > 0) await refetchUserData();
    setStatus(await stravaCall<StravaStatus>('status'));
  });

  const handleDisconnect = async () => {
    const ok = await confirm({
      title: t('strava_disconnect_title'),
      message: t('strava_disconnect_confirm'),
      confirmLabel: t('strava_disconnect'),
      cancelLabel: t('cancel_button'),
      danger: true,
    });
    if (ok) run(async () => setStatus(await stravaCall<StravaStatus>('disconnect')));
  };

  return (
    <Field label="Strava">
      <div className="rounded-2xl bg-raised p-4">
        {!status ? (
          <p className="text-sm text-muted">{t('loading')}</p>
        ) : status.connected ? (
          <>
            <p className="font-semibold">{t('strava_connected_as', { name: status.athleteName || 'Strava' })}</p>
            <p className="mt-1 text-sm text-muted">
              {status.lastActivityAt
                ? t('strava_last_run', { date: formatDate(status.lastActivityAt, language, { day: 'numeric', month: 'short', year: 'numeric' }) })
                : t('strava_auto_hint')}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button variant="secondary" onClick={handleSync} disabled={busy}>
                <RefreshCw className={cx('h-4 w-4', busy && 'animate-spin')} />{t('strava_sync_now')}
              </Button>
              <Button variant="ghost" onClick={handleDisconnect} disabled={busy}>
                <Unlink className="h-4 w-4" />{t('strava_disconnect')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm text-muted">{t('strava_intro')}</p>
            <Button
              block
              className="mt-3 !bg-[#FC4C02] !text-white"
              disabled={busy}
              onClick={() => run(startStravaConnect)}
            >
              {t('strava_connect')}
            </Button>
          </>
        )}
      </div>
    </Field>
  );
};

/** Download every exercise, plan and workout as one JSON file, or add back what a file has. */
const BackupSection: React.FC = () => {
  const { state, restoreBackup } = useFitness();
  const { t } = useLanguage();
  const { confirm, toast } = useFeedback();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const handleDownload = () => {
    const backup = buildBackup(state);
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `gymratting-backup-${backup.exportedAt.slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = '';
    if (!file) return;
    let rows;
    try {
      rows = rowsToRestore(parseBackup(await file.text()), state);
    } catch (e) {
      toast(t((e as Error).message === 'newer_version' ? 'backup_newer_version' : 'backup_invalid_file'), 'error');
      return;
    }
    const total = rows.exercises.length + rows.plans.length + rows.history.length;
    if (total === 0) {
      toast(t('backup_nothing_new'));
      return;
    }
    const ok = await confirm({
      title: t('backup_restore_title'),
      message: t('backup_restore_message', { exercises: rows.exercises.length, plans: rows.plans.length, workouts: rows.history.length }),
      confirmLabel: t('backup_restore_button'),
      cancelLabel: t('cancel_button'),
    });
    if (!ok) return;
    setBusy(true);
    try {
      await restoreBackup(rows);
      toast(t('backup_restored_toast', { count: total }));
    } catch (e) {
      console.error(e);
      toast(t('backup_restore_failed'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Field label={t('backup_label')}>
      <div className="rounded-2xl bg-raised p-4">
        <p className="text-sm leading-relaxed text-muted">
          {t('backup_intro', { exercises: state.exercises.length, plans: state.plans.length, workouts: state.history.length })}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={handleDownload} disabled={busy}><Download className="h-4 w-4" />{t('backup_download')}</Button>
          <Button variant="secondary" onClick={() => fileRef.current?.click()} disabled={busy}>
            <Upload className="h-4 w-4" />{busy ? t('backup_restoring') : t('backup_restore_button')}
          </Button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-faint">{t('backup_restore_hint')}</p>
        <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={e => handleFile(e.target.files?.[0])} />
      </div>
    </Field>
  );
};

interface SettingsModalProps {
  onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ onClose }) => {
  const { state, updateProfile, deleteAccount, triggerInstallPrompt } = useFitness();
  const { language, setLanguage, t } = useLanguage();
  const { confirm, toast } = useFeedback();
  const [name, setName] = useState(state.profile?.name || '');
  const [avatar, setAvatar] = useState(state.profile?.avatar || AVATARS[0]);
  const [isLoading, setIsLoading] = useState(false);
  const dirty = name.trim() !== state.profile?.name || avatar !== state.profile?.avatar;

  const handleSave = async () => {
    if (!state.profile || !name.trim() || isLoading) return;
    setIsLoading(true);
    await updateProfile(state.profile.id, name.trim(), avatar);
    setIsLoading(false);
    toast(t('profile_saved_toast'));
    onClose();
  };

  const handleLogout = async () => {
    if (IS_DEMO) return exitDemo();
    await supabase.auth.signOut();
    onClose();
  };

  const handleDeleteAccount = async () => {
    const ok = await confirm({
      title: t('settings_delete_account_button'),
      message: t('settings_delete_account_confirm'),
      confirmLabel: t('settings_delete_account_button'),
      cancelLabel: t('cancel_button'),
      danger: true,
    });
    if (ok) {
      await deleteAccount();
      onClose();
    }
  };

  const installHint = (key: 'settings_install_android_instructions' | 'settings_install_ios_instructions', Icon: React.ElementType) => {
    const [before, after] = t(key, { icon: '{{icon}}' }).split('{{icon}}');
    return (
      <div className="rounded-2xl bg-raised p-4">
        <p className="font-semibold">{t('settings_install_ios_title')}</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          {before}<Icon className="mx-1 inline-block h-4 w-4 align-text-bottom text-ink" />{after}
        </p>
      </div>
    );
  };

  return (
    <Sheet
      title={t('settings_title')}
      onClose={onClose}
      size="lg"
      footer={dirty ? (
        <Button size="lg" block onClick={handleSave} disabled={isLoading || !name.trim()}>
          {isLoading ? t('settings_saving_button') : t('settings_save_button')}
        </Button>
      ) : undefined}
    >
      <div className="space-y-6 pt-2">
        <Field label={t('settings_name_label')} htmlFor="profile-name">
          <input id="profile-name" type="text" value={name} onChange={e => setName(e.target.value)} className={inputClass} disabled={isLoading} />
        </Field>

        <Field label={t('settings_avatar_label')}>
          <div className="grid grid-cols-4 gap-2">
            {AVATARS.map(av => (
              <button
                key={av}
                type="button"
                onClick={() => setAvatar(av)}
                className={cx(
                  'flex aspect-square items-center justify-center rounded-2xl text-3xl transition-[background-color,transform] active:scale-90',
                  avatar === av ? 'bg-accent' : 'bg-raised',
                )}
              >
                {av}
              </button>
            ))}
          </div>
        </Field>

        <Field label={t('settings_language_label')}>
          <Segmented value={language} onChange={setLanguage} options={[{ value: 'it', label: 'Italiano' }, { value: 'en', label: 'English' }]} />
        </Field>

        {!IS_DEMO && <StravaSection />}

        <BackupSection />

        {state.deferredPrompt && (
          <Button variant="secondary" size="lg" block onClick={triggerInstallPrompt}>
            <DownloadCloud className="h-5 w-5" />{t('settings_download_app_button')}
          </Button>
        )}
        {state.showAndroidInstallInstructions && installHint('settings_install_android_instructions', Menu)}
        {state.showIosInstallInstructions && installHint('settings_install_ios_instructions', Share)}

        <div className="space-y-2 border-t border-line/60 pt-5">
          {!IS_DEMO && state.user?.email && <p className="pb-1 text-center text-sm text-faint">{state.user.email}</p>}
          <Button variant="secondary" size="lg" block onClick={handleLogout}>
            <LogOut className="h-5 w-5" />{t(IS_DEMO ? 'demo_exit' : 'settings_logout_button')}
          </Button>
          {!IS_DEMO && (
            <Button variant="ghost" size="lg" block className="!text-danger" onClick={handleDeleteAccount}>
              <ShieldAlert className="h-5 w-5" />{t('settings_delete_account_button')}
            </Button>
          )}
        </div>
      </div>
    </Sheet>
  );
};

export default SettingsModal;
