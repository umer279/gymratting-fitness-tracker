import { enterDemo } from '../lib/demo';
import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import en from '../locales/en.json';

// The sign-in page is always in English, whatever the device language.
const t = (key: keyof typeof en): string => en[key];

const inputClass =
    'mt-1.5 block w-full h-14 rounded-2xl bg-raised border border-line px-4 text-ink placeholder:text-faint outline-none transition-colors focus:border-accent';
const primaryButtonClass =
    'w-full h-14 flex items-center justify-center rounded-2xl bg-accent text-accent-ink text-base font-bold transition-transform active:scale-[0.97] disabled:opacity-40';
const linkButtonClass = 'h-10 text-sm font-semibold text-accent disabled:opacity-50';

const AuthScreen: React.FC = () => {
    const [step, setStep] = useState<'email' | 'code'>('email');
    const [email, setEmail] = useState('');
    const [code, setCode] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [message, setMessage] = useState<string | null>(null);

    const sendCode = async () => {
        setLoading(true);
        setError(null);
        setMessage(null);
        try {
            const { error } = await supabase.auth.signInWithOtp({
                email: email.trim(),
                options: {
                    // Only existing accounts can sign in: there is no sign-up.
                    shouldCreateUser: false,
                    emailRedirectTo: window.location.origin,
                },
            });
            if (error) {
                // With sign-ups disabled, an unknown email comes back as this error.
                if (/signups not allowed/i.test(error.message)) {
                    setError(t('auth_no_account'));
                    return;
                }
                throw error;
            }
            setStep('code');
            setMessage(t('auth_code_sent'));
        } catch (error: any) {
            setError(error.error_description || error.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSendCode = (e: React.FormEvent) => {
        e.preventDefault();
        sendCode();
    };

    const handleVerifyCode = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError(null);
        setMessage(null);
        try {
            const { error } = await supabase.auth.verifyOtp({
                email: email.trim(),
                token: code.trim(),
                type: 'email',
            });
            if (error) {
                if (error.code === 'otp_expired' || /expired or is invalid/i.test(error.message)) {
                    setError(t('auth_invalid_code'));
                    return;
                }
                throw error;
            }
            // onAuthStateChange in FitnessContext takes over from here.
        } catch (error: any) {
            setError(error.error_description || error.message);
        } finally {
            setLoading(false);
        }
    };

    const backToEmail = () => {
        setStep('email');
        setCode('');
        setError(null);
        setMessage(null);
    };

    return (
        <div className="min-h-[100dvh] flex flex-col items-center justify-center px-5 pt-safe pb-safe">
            <div className="w-full max-w-sm">
                <div className="flex flex-col items-center mb-8">
                    <img src="/icon-512.png" alt="Gymratting" className="w-28 h-28 mb-5" />
                    <h1 className="font-display text-5xl font-bold uppercase tracking-tight leading-none">Gymratting</h1>
                </div>

                <div className="rounded-3xl bg-surface border border-line/60 p-6">
                    <h2 className="text-center font-display text-2xl font-bold uppercase tracking-tight mb-4">{t('auth_login_title')}</h2>

                    {step === 'email' ? (
                        <form onSubmit={handleSendCode} className="space-y-6">
                            <p className="text-sm text-muted text-center">{t('auth_email_instructions')}</p>
                            <p className="flex items-start gap-2 rounded-xl bg-raised px-3 py-2.5 text-xs text-muted">
                                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-faint" />
                                <span>{t('auth_invite_only')}</span>
                            </p>
                            <div>
                                <label htmlFor="email" className="block text-sm font-medium text-muted">{t('auth_email_label')}</label>
                                <input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
                            </div>
                            <button type="submit" disabled={loading} className={primaryButtonClass}>
                                {loading ? t('auth_processing') : t('auth_send_code_button')}
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={handleVerifyCode} className="space-y-6">
                            <p className="text-sm text-muted text-center">
                                {t('auth_code_instructions')} <span className="font-semibold text-ink break-words">{email.trim()}</span>
                            </p>
                            <div>
                                <label htmlFor="code" className="block text-sm font-medium text-muted">{t('auth_code_label')}</label>
                                <input
                                    id="code"
                                    name="code"
                                    type="text"
                                    inputMode="numeric"
                                    autoComplete="one-time-code"
                                    pattern="[0-9]*"
                                    maxLength={10}
                                    required
                                    value={code}
                                    onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                                    className={`${inputClass} text-center font-display text-3xl font-bold tracking-[0.4em]`}
                                />
                            </div>
                            <button type="submit" disabled={loading || code.length < 6} className={primaryButtonClass}>
                                {loading ? t('auth_processing') : t('auth_verify_button')}
                            </button>
                            <div className="flex justify-between">
                                <button type="button" onClick={backToEmail} disabled={loading} className={linkButtonClass}>
                                    {t('auth_change_email')}
                                </button>
                                <button type="button" onClick={sendCode} disabled={loading} className={linkButtonClass}>
                                    {t('auth_resend_code')}
                                </button>
                            </div>
                        </form>
                    )}

                    {error && <p className="mt-4 text-sm text-danger text-center">{error}</p>}
                    {message && <p className="mt-4 text-sm text-accent text-center">{message}</p>}
                </div>

                <div className="mt-4 text-center">
                    <button type="button" onClick={enterDemo} className="h-12 w-full rounded-2xl border border-line text-sm font-semibold text-ink transition-colors hover:bg-raised">
                        {t('demo_try_button')}
                    </button>
                    <p className="mt-2 text-xs text-faint">{t('demo_try_hint')}</p>
                </div>
            </div>
        </div>
    );
};

export default AuthScreen;
