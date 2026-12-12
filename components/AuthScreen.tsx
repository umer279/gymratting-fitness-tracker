import React, { useState } from 'react';
import { supabase } from '../lib/supabaseClient';
import { useLanguage } from '../context/LanguageContext';

const inputClass =
    'mt-1 block w-full bg-slate-700 border-slate-600 rounded-md p-3 text-white placeholder-slate-400 focus:ring-electric-blue-500 focus:border-electric-blue-500';
const primaryButtonClass =
    'w-full flex justify-center py-3 px-4 bg-electric-blue-600 text-white font-bold rounded-lg hover:bg-electric-blue-500 transition-colors disabled:opacity-50';
const linkButtonClass = 'text-sm font-medium text-electric-blue-400 hover:text-electric-blue-300 disabled:opacity-50';

const AuthScreen: React.FC = () => {
    const { t } = useLanguage();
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
        <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4">
            <div className="w-full max-w-sm">
                <div className="flex flex-col items-center justify-center mb-8">
                    <img src="/logo.png" alt="Gymratting Logo" className="w-32 h-32 mb-4" />
                </div>

                <div className="bg-slate-800 rounded-lg shadow-xl p-8">
                    <h2 className="text-center text-xl font-bold mb-6 text-white">{t('auth_login_title')}</h2>

                    {step === 'email' ? (
                        <form onSubmit={handleSendCode} className="space-y-6">
                            <p className="text-sm text-slate-300 text-center">{t('auth_email_instructions')}</p>
                            <div>
                                <label htmlFor="email" className="block text-sm font-medium text-slate-300">{t('auth_email_label')}</label>
                                <input id="email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
                            </div>
                            <button type="submit" disabled={loading} className={primaryButtonClass}>
                                {loading ? t('auth_processing') : t('auth_send_code_button')}
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={handleVerifyCode} className="space-y-6">
                            <p className="text-sm text-slate-300 text-center">
                                {t('auth_code_instructions')} <span className="font-semibold text-white break-all">{email.trim()}</span>
                            </p>
                            <div>
                                <label htmlFor="code" className="block text-sm font-medium text-slate-300">{t('auth_code_label')}</label>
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
                                    className={`${inputClass} text-center text-2xl tracking-[0.5em]`}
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

                    {error && <p className="mt-4 text-sm text-red-400 text-center">{error}</p>}
                    {message && <p className="mt-4 text-sm text-green-400 text-center">{message}</p>}
                </div>
            </div>
        </div>
    );
};

export default AuthScreen;
