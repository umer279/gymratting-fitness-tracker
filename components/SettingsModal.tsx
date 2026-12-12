import React, { useState } from 'react';
import { useFitness } from '../context/FitnessContext';
import { AVATARS } from '../constants';
import { LogOut, ShieldAlert, DownloadCloud, Share, Menu } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { useLanguage } from '../context/LanguageContext';
import { Button, Field, Segmented, Sheet, inputClass, useFeedback, cx } from './ui';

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

        {state.deferredPrompt && (
          <Button variant="secondary" size="lg" block onClick={triggerInstallPrompt}>
            <DownloadCloud className="h-5 w-5" />{t('settings_download_app_button')}
          </Button>
        )}
        {state.showAndroidInstallInstructions && installHint('settings_install_android_instructions', Menu)}
        {state.showIosInstallInstructions && installHint('settings_install_ios_instructions', Share)}

        <div className="space-y-2 border-t border-line/60 pt-5">
          {state.user?.email && <p className="pb-1 text-center text-sm text-faint">{state.user.email}</p>}
          <Button variant="secondary" size="lg" block onClick={handleLogout}>
            <LogOut className="h-5 w-5" />{t('settings_logout_button')}
          </Button>
          <Button variant="ghost" size="lg" block className="!text-danger" onClick={handleDeleteAccount}>
            <ShieldAlert className="h-5 w-5" />{t('settings_delete_account_button')}
          </Button>
        </div>
      </div>
    </Sheet>
  );
};

export default SettingsModal;
