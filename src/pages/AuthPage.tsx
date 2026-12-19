import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckSquare,
  Coins,
  Moon,
  ShoppingCart,
  StickyNote,
  Sun,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { isUsingEmulators } from '../lib/firebase';
import { BotanicalSprig } from '../components/ui/BotanicalSprig';

type AuthMode = 'login' | 'register' | 'reset';

function mapFirebaseError(err: unknown): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-Mail oder Passwort stimmt nicht.';
    case 'auth/email-already-in-use':
      return 'Für diese E-Mail-Adresse existiert bereits ein Konto.';
    case 'auth/weak-password':
      return 'Bitte wähle ein Passwort mit mindestens 6 Zeichen.';
    case 'auth/invalid-email':
      return 'Bitte gib eine gültige E-Mail-Adresse ein.';
    case 'auth/popup-closed-by-user':
      return 'Google-Anmeldung wurde abgebrochen.';
    default:
      return (err as Error)?.message || 'Anmeldung fehlgeschlagen. Bitte erneut versuchen.';
  }
}

export function AuthPage() {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, resetPassword } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [searchParams] = useSearchParams();
  const inviteCode = searchParams.get('invite');

  const [mode, setMode] = useState<AuthMode>(inviteCode ? 'register' : 'login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else if (mode === 'register') {
        if (!displayName.trim()) {
          setError('Bitte gib deinen Namen ein.');
          setSubmitting(false);
          return;
        }
        await registerWithEmail(email, password, displayName);
      } else {
        await resetPassword(email);
        setNotice('Wir haben dir eine E-Mail zum Zurücksetzen deines Passworts gesendet.');
      }
    } catch (err) {
      setError(mapFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogle = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(mapFirebaseError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <div className="mx-auto flex min-h-screen max-w-5xl flex-col justify-between px-4 py-6 sm:px-6 lg:px-8">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="" className="h-9 w-9 rounded-xl shadow-sm" />
            <span className="font-display text-xl font-bold tracking-tight">
              Family Planner
            </span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="btn-ghost"
            aria-label="Farbschema wechseln"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span className="hidden sm:inline">
              {theme === 'dark' ? 'Heller Modus' : 'Dunkler Modus'}
            </span>
          </button>
        </header>

        <div className="my-8 grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
          {/* Editorial Intro */}
          <div className="space-y-6 lg:col-span-6">
            <h1 className="font-display text-3xl leading-tight font-bold tracking-tight text-ink sm:text-4xl">
              Alles für euren Familienalltag an einem ruhigen Ort.{' '}
              <BotanicalSprig variant="inline" className="h-8 w-8 align-middle" />
            </h1>
            <p className="max-w-lg text-base leading-relaxed text-muted">
              Gemeinsam einkaufen, Aufgaben fair verteilen, wichtige Infos anpinnen und
              Haushaltsbuch sowie Taschengeld klar im Blick behalten — auch offline im Supermarkt.
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="surface-subtle flex items-start gap-3 p-3.5">
                <ShoppingCart className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
                <div>
                  <p className="text-sm font-semibold">Echtzeit-Einkaufsliste</p>
                  <p className="text-xs text-muted">Mehrere Listen, Kategorien & Offline-Sync</p>
                </div>
              </div>
              <div className="surface-subtle flex items-start gap-3 p-3.5">
                <CheckSquare className="mt-0.5 h-5 w-5 shrink-0 text-sage" />
                <div>
                  <p className="text-sm font-semibold">Aufgaben & Boni</p>
                  <p className="text-xs text-muted">Wiederholungen & Eltern-Freigabe</p>
                </div>
              </div>
              <div className="surface-subtle flex items-start gap-3 p-3.5">
                <StickyNote className="mt-0.5 h-5 w-5 shrink-0 text-honey" />
                <div>
                  <p className="text-sm font-semibold">Familien-Pinnwand</p>
                  <p className="text-xs text-muted">Kontakte, Notizen & Eltern-Bereich</p>
                </div>
              </div>
              <div className="surface-subtle flex items-start gap-3 p-3.5">
                <Coins className="mt-0.5 h-5 w-5 shrink-0 text-ocean" />
                <div>
                  <p className="text-sm font-semibold">Finanzen & Taschengeld</p>
                  <p className="text-xs text-muted">Monatsbudgets & Kinder-Sparziele</p>
                </div>
              </div>
            </div>
          </div>

          {/* Auth Card */}
          <div className="lg:col-span-6">
            <div className="surface-card relative mx-auto max-w-md overflow-hidden p-6 sm:p-7">
              <BotanicalSprig
                variant="watermark"
                className="pointer-events-none absolute right-1 bottom-1 h-16 w-16 opacity-60"
              />
              {inviteCode && (
                <div className="mb-4 rounded-xl bg-sage-soft px-3.5 py-2.5 text-sm text-sage">
                  Einladung erkannt (<strong className="font-mono">{inviteCode.toUpperCase()}</strong>).
                  Melde dich an oder registriere dich, um deiner Familie beizutreten.
                </div>
              )}

              <div className="mb-5 flex rounded-xl bg-subtle p-1">
                <button
                  type="button"
                  id="auth-tab-login"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${
                    mode === 'login' ? 'bg-surface text-ink shadow-xs' : 'text-muted'
                  }`}
                >
                  Anmelden
                </button>
                <button
                  type="button"
                  id="auth-tab-register"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                    setNotice(null);
                  }}
                  className={`flex-1 rounded-lg py-2 text-sm font-semibold transition-colors ${
                    mode === 'register' ? 'bg-surface text-ink shadow-xs' : 'text-muted'
                  }`}
                >
                  Konto erstellen
                </button>
              </div>

              {mode !== 'reset' && (
                <>
                  <button
                    type="button"
                    id="auth-google-btn"
                    onClick={handleGoogle}
                    disabled={submitting}
                    className="btn-secondary w-full py-2.5"
                  >
                    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.49 12.27c0-.79-.07-1.55-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.29v3.09A12 12 0 0 0 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.61H1.29a12 12 0 0 0 0 10.78l4-3.09Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.61l4 3.09c.94-2.84 3.59-4.95 6.71-4.95Z"
                      />
                    </svg>
                    Mit Google fortfahren
                  </button>

                  <div className="my-5 flex items-center gap-3 text-xs text-muted">
                    <span className="h-px flex-1 bg-line" />
                    <span>oder per E-Mail</span>
                    <span className="h-px flex-1 bg-line" />
                  </div>
                </>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div>
                    <label htmlFor="auth-name" className="mb-1.5 block text-sm font-medium">
                      Dein Vorname
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      autoComplete="name"
                      placeholder="z. B. Anna"
                      className="input-field"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                    />
                  </div>
                )}

                <div>
                  <label htmlFor="auth-email" className="mb-1.5 block text-sm font-medium">
                    E-Mail-Adresse
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="name@familie.de"
                    className="input-field"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                {mode !== 'reset' && (
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label htmlFor="auth-password" className="text-sm font-medium">
                        Passwort
                      </label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('reset');
                            setError(null);
                          }}
                          className="text-xs font-medium text-accent hover:underline"
                        >
                          Passwort vergessen?
                        </button>
                      )}
                    </div>
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                      placeholder="Mindestens 6 Zeichen"
                      className="input-field"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                    />
                  </div>
                )}

                {error && (
                  <p className="rounded-xl bg-berry-soft px-3.5 py-2.5 text-sm text-berry" role="alert">
                    {error}
                  </p>
                )}

                {notice && (
                  <p className="rounded-xl bg-sage-soft px-3.5 py-2.5 text-sm text-sage" role="status">
                    {notice}
                  </p>
                )}

                <button
                  type="submit"
                  id="auth-submit-btn"
                  disabled={submitting}
                  className="btn-primary w-full py-2.5"
                >
                  {submitting
                    ? 'Bitte warten…'
                    : mode === 'login'
                      ? 'Anmelden'
                      : mode === 'register'
                        ? 'Konto erstellen'
                        : 'Link zum Zurücksetzen senden'}
                </button>

                {mode === 'reset' && (
                  <button
                    type="button"
                    onClick={() => setMode('login')}
                    className="btn-ghost w-full"
                  >
                    Zurück zur Anmeldung
                  </button>
                )}
              </form>

              {isUsingEmulators && (
                <p className="mt-4 rounded-xl bg-subtle px-3 py-2 text-xs text-muted">
                  Lokaler Emulator-Modus aktiv: Du kannst dich mit einer beliebigen E-Mail-Adresse
                  (z. B. <span className="font-mono">mama@familie.de</span>) direkt registrieren.
                </p>
              )}
            </div>
          </div>
        </div>

        <footer className="text-center text-xs text-muted">
          Family Planner · Betrieben auf Firebase (Spark-Plan) · Offline-fähig als PWA
        </footer>
      </div>
    </div>
  );
}
