import { useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { ArrowRight, Monitor } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../i18n';
import { BrandBackdrop } from '../components/layout/BrandBackdrop';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { supabase } from '../lib/supabase';

/**
 * Physics-led entrance: elements settle in sequence so the eye is guided
 * from brand, to the task at hand, to the alternative route.
 * Automatically neutralised by the prefers-reduced-motion rule in index.css.
 */
const rise = (delay: number): CSSProperties => ({
  animationDelay: `${delay}ms`,
  animationDuration: '560ms',
  animationTimingFunction: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
  animationFillMode: 'backwards'
});

export function LoginPage() {
  const { session, signIn, loading } = useAuth();
  const { t, lang, setLang } = useLanguage();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  /** The reset panel, opened from under the form */
  const [resetOpen, setResetOpen] = useState(false);
  const [resetLogin, setResetLogin] = useState('');
  const [resetSent, setResetSent] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetLost, setResetLost] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  /** The card shakes its head once at a wrong password */
  const [shaking, setShaking] = useState(false);
  const passwordRef = useRef<HTMLInputElement>(null);

  if (!loading && session) return <Navigate to="/" replace />;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    const { error: signInError } = await signIn(email.trim(), password);
    setSubmitting(false);
    if (!signInError) return;
    // Not the password's fault, so it stays as typed
    if (signInError === 'connection') return setError(t('auth.noConnection'));
    if (signInError === 'busy') return setError(t('auth.tooMany'));
    setError(t('auth.invalidCredentials'));
    setShaking(true);
    // Ready to be typed again
    passwordRef.current?.focus();
    passwordRef.current?.select();
  };

  return (
    <BrandBackdrop>
      <div className="w-full max-w-md">
        <header className="animate-slide-up text-center" style={rise(0)}>
          <img
            src="/brand/logo-landscape-dark.png" width={960} height={239} decoding="async"
            alt="HeadStart International School"
            className="mx-auto h-16 w-auto object-contain sm:h-20"
          />
          <p className="mt-3 text-[0.7rem] font-bold uppercase tracking-[0.3em] text-gold-400">{t('app.name')}</p>
        </header>

        {/* One clear surface for the one task on this screen */}
        <div
          className={shaking ? 'animate-shake' : undefined}
          onAnimationEnd={(event) => { if (event.target === event.currentTarget) setShaking(false); }}
        >
        <main
          className="animate-slide-up mt-6 rounded-3xl border border-white/20 bg-white p-6 shadow-[0_30px_70px_-25px_rgba(0,0,0,0.7)] dark:border-white/10 dark:bg-slate-900 sm:p-8"
          style={rise(90)}
        >
          <h1
            className="font-extrabold tracking-tight text-navy-900 dark:text-white"
            style={{ fontSize: 'clamp(1.35rem, 1.05rem + 1.1vw, 1.8rem)' }}
          >
            {t('auth.signInTitle')}
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-slate-500 dark:text-slate-400">{t('auth.signInSubtitle')}</p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            {/* A username or an email: not everyone here has a school mailbox,
                and an address is a poor thing to ask someone to memorise. */}
            <Input
              label={t('auth.loginId')}
              type="text"
              required
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t('auth.loginIdPlaceholder')}
            />
            <Input
              label={t('auth.password')}
              type="password"
              required
              autoComplete="current-password"
              ref={passwordRef}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && (
              <p
                role="alert"
                className="animate-slide-up rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300"
              >
                {error}
              </p>
            )}
            <Button type="submit" variant="gold" size="lg" className="w-full" loading={submitting}>
              {submitting ? t('auth.signingIn') : t('auth.signIn')}
            </Button>
          </form>

          {/* Forgetting a password should not mean finding whoever set the account up */}
          <div className="mt-4 border-t border-slate-200 pt-4 dark:border-slate-700">
            {resetOpen ? (
              <div className="space-y-3">
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">{t('auth.resetTitle')}</p>
                {resetSent ? (
                  <p
                    role="status"
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm leading-relaxed text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300"
                  >
                    {t('auth.resetSent')}
                  </p>
                ) : (
                  <>
                    <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t('auth.resetHint')}</p>
                    <Input
                      label={t('auth.loginId')}
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={resetLogin}
                      onChange={(e) => setResetLogin(e.target.value)}
                      placeholder={t('auth.loginIdPlaceholder')}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      loading={resetBusy}
                      disabled={!resetLogin.trim()}
                      onClick={async () => {
                        setResetBusy(true);
                        // The reply is the same whatever happens, so this never
                        // tells anyone whether an account exists. Only a request
                        // that never left the device is another matter.
                        let lost = false;
                        try {
                          const { error: sendError } = await supabase.functions.invoke('request-password-reset', {
                            body: { login: resetLogin.trim() }
                          });
                          lost = sendError?.name === 'FunctionsFetchError';
                        } catch {
                          // deliberately ignored, see above
                        }
                        setResetBusy(false);
                        setResetLost(lost);
                        setResetSent(!lost);
                      }}
                    >
                      {t('auth.resetSend')}
                    </Button>
                    {resetLost && <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-400">{t('auth.noConnection')}</p>}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => { setResetOpen(false); setResetSent(false); setResetLogin(''); }}
                  className="min-h-9 w-full rounded-lg text-center text-xs font-semibold text-slate-500 hover:text-navy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-slate-400 dark:hover:text-gold-300 dark:focus-visible:ring-gold-400"
                >
                  {t('auth.backToSignIn')}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => { setResetOpen(true); setResetLogin(email.trim()); }}
                className="min-h-9 w-full rounded-lg text-center text-sm font-semibold text-navy-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 dark:text-gold-300 dark:focus-visible:ring-gold-400"
              >
                {t('auth.forgotPassword')}
              </button>
            )}
          </div>

          <p className="mt-4 text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {t('auth.noAccount')}
          </p>
        </main>
        </div>

        {/* Anticipatory: most department staff never need an account, only the board */}
        <Link
          to="/display"
          className="animate-slide-up group mt-4 flex items-center gap-3 rounded-2xl border border-white/15 bg-navy-800/80 px-4 py-3.5 transition-[transform,background-color,border-color] duration-200 ease-snap hover:-translate-y-0.5 hover:border-gold-400/60 hover:bg-navy-700/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400 focus-visible:ring-offset-2 focus-visible:ring-offset-navy-950"
          style={rise(180)}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gold-400/20 text-gold-300">
            <Monitor className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold text-white">{t('auth.openBoard')}</span>
            <span className="mt-0.5 block text-xs leading-snug text-white/75">{t('auth.openBoardHint')}</span>
          </span>
          <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-gold-300 transition-transform duration-200 group-hover:translate-x-1" />
        </Link>

        <div className="animate-slide-up mt-5 text-center" style={rise(250)}>
          <button
            onClick={() => setLang(lang === 'en' ? 'th' : 'en')}
            className="min-h-10 rounded-lg px-3 text-sm font-semibold text-white/80 transition-colors hover:text-gold-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400"
          >
            {lang === 'en' ? 'ภาษาไทย' : 'English'}
          </button>
        </div>
      </div>
    </BrandBackdrop>
  );
}
