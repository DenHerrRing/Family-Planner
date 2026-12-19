import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CheckCircle2, Home, KeyRound, LogOut, Sparkles } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { AVATAR_EMOJIS, MEMBER_COLORS } from '../lib/constants';
import { isUsingEmulators } from '../lib/firebase';
import { createFamily, joinFamilyByInvite, lookupInvite } from '../services/familyService';
import type { FamilyInvite } from '../types/models';

export function OnboardingPage() {
  const { user, profile, signOut } = useAuth();
  const { family } = useFamily();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const initialCode = searchParams.get('invite')?.toUpperCase() || '';
  const [tab, setTab] = useState<'create' | 'join'>(initialCode ? 'join' : 'create');

  // Create state
  const [familyName, setFamilyName] = useState('');
  const [creatorName, setCreatorName] = useState(profile?.displayName || user?.displayName || '');
  const [color, setColor] = useState<string>('terracotta');
  const [emoji, setEmoji] = useState<string>('🦊');
  const [seedDemoData, setSeedDemoData] = useState<boolean>(isUsingEmulators);

  // Join state
  const [inviteCode, setInviteCode] = useState(initialCode);
  const [invitePreview, setInvitePreview] = useState<FamilyInvite | null>(null);
  const [inviteChecking, setInviteChecking] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fallbackName = profile?.displayName || user?.displayName || '';
    if (fallbackName && !creatorName) {
      setCreatorName(fallbackName);
    }
  }, [profile?.displayName, user?.displayName, creatorName]);

  useEffect(() => {
    const clean = inviteCode.trim().toUpperCase();
    if (clean.length < 6) {
      setInvitePreview(null);
      return;
    }
    let cancelled = false;
    setInviteChecking(true);
    lookupInvite(clean)
      .then((inv) => {
        if (!cancelled) setInvitePreview(inv);
      })
      .catch(() => {
        if (!cancelled) setInvitePreview(null);
      })
      .finally(() => {
        if (!cancelled) setInviteChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, [inviteCode]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      await createFamily({
        familyName: familyName.trim() || 'Unsere Familie',
        creatorUid: user.uid,
        creatorEmail: user.email || '',
        creatorDisplayName: creatorName.trim() || 'Elternteil',
        creatorColor: color,
        creatorEmoji: emoji,
        seedDemoData,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Familie konnte nicht erstellt werden.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    setSubmitting(true);
    try {
      await joinFamilyByInvite({
        code: inviteCode,
        uid: user.uid,
        email: user.email || '',
        displayName: creatorName.trim() || 'Mitglied',
        color,
        avatarEmoji: emoji,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError((err as Error).message || 'Beitritt fehlgeschlagen.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas px-4 py-8 text-ink sm:px-6">
      <div className="mx-auto max-w-xl">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img src="/icon.svg" alt="" className="h-9 w-9 rounded-xl shadow-sm" />
            <span className="font-display text-xl font-bold tracking-tight">Family Planner</span>
          </div>
          <div className="flex items-center gap-2">
            {family && (
              <Link to="/" className="btn-secondary py-1.5 text-xs">
                <ArrowLeft className="h-3.5 w-3.5" />
                Zurück zu {family.name}
              </Link>
            )}
            <button type="button" onClick={() => signOut()} className="btn-ghost text-xs">
              <LogOut className="h-4 w-4" />
              Abmelden
            </button>
          </div>
        </div>

        <div className="surface-card p-6 sm:p-8">
          <h1 className="font-display text-2xl font-bold tracking-tight">
            Willkommen{creatorName ? `, ${creatorName}` : ''}!
          </h1>
          <p className="mt-1.5 text-sm text-muted">
            Gründe deine eigene Familie oder tritt mit einem Einladungscode bei.
          </p>

          <div className="mt-6 flex rounded-xl bg-subtle p-1">
            <button
              type="button"
              id="onboarding-tab-create"
              onClick={() => {
                setTab('create');
                setError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-colors ${
                tab === 'create' ? 'bg-surface text-ink shadow-xs' : 'text-muted'
              }`}
            >
              <Home className="h-4 w-4" />
              Familie gründen
            </button>
            <button
              type="button"
              id="onboarding-tab-join"
              onClick={() => {
                setTab('join');
                setError(null);
              }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg py-2.5 text-sm font-semibold transition-colors ${
                tab === 'join' ? 'bg-surface text-ink shadow-xs' : 'text-muted'
              }`}
            >
              <KeyRound className="h-4 w-4" />
              Code einlösen
            </button>
          </div>

          <form onSubmit={tab === 'create' ? handleCreate : handleJoin} className="mt-6 space-y-5">
            {tab === 'create' ? (
              <div>
                <label htmlFor="onboarding-family-name" className="mb-1.5 block text-sm font-medium">
                  Name eurer Familie
                </label>
                <input
                  id="onboarding-family-name"
                  type="text"
                  required
                  placeholder="z. B. Familie Lindner"
                  className="input-field"
                  value={familyName}
                  onChange={(e) => setFamilyName(e.target.value)}
                />
              </div>
            ) : (
              <div>
                <label htmlFor="onboarding-invite-code" className="mb-1.5 block text-sm font-medium">
                  Einladungscode
                </label>
                <input
                  id="onboarding-invite-code"
                  type="text"
                  required
                  placeholder="z. B. K7M3P9QX"
                  className="input-field font-mono uppercase tracking-widest"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                />
                {inviteChecking && (
                  <p className="mt-1.5 text-xs text-muted">Prüfe Code…</p>
                )}
                {invitePreview && invitePreview.active && (
                  <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-sage-soft px-3 py-2 text-sm text-sage">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>
                      Einladung für <strong>{invitePreview.familyName}</strong> als{' '}
                      <strong>{invitePreview.role === 'parent' ? 'Elternteil' : 'Kind'}</strong>
                    </span>
                  </div>
                )}
              </div>
            )}

            <div>
              <label htmlFor="onboarding-member-name" className="mb-1.5 block text-sm font-medium">
                Dein Anzeigename in der Familie
              </label>
              <input
                id="onboarding-member-name"
                type="text"
                required
                placeholder="z. B. Mama / Papa / Mia"
                className="input-field"
                value={creatorName}
                onChange={(e) => setCreatorName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <span className="mb-2 block text-sm font-medium">Deine Farbe</span>
                <div className="flex flex-wrap gap-2">
                  {MEMBER_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setColor(c.id)}
                      className={`h-8 w-8 rounded-full transition-transform ${
                        color === c.id ? 'scale-110 ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                      }`}
                      style={{ backgroundColor: c.hex }}
                      aria-label={c.label}
                      title={c.label}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-2 block text-sm font-medium">Dein Symbol</span>
                <div className="flex flex-wrap gap-1.5">
                  {AVATAR_EMOJIS.slice(0, 8).map((em) => (
                    <button
                      key={em}
                      type="button"
                      onClick={() => setEmoji(em)}
                      className={`flex h-8 w-8 items-center justify-center rounded-lg text-base transition-colors ${
                        emoji === em ? 'bg-accent-soft ring-2 ring-accent' : 'bg-subtle hover:bg-subtle/70'
                      }`}
                    >
                      {em}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {tab === 'create' && (
              <label className="surface-subtle flex cursor-pointer items-start gap-3 p-3.5">
                <input
                  id="onboarding-seed-demo"
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-[var(--brand-accent)]"
                  checked={seedDemoData}
                  onChange={(e) => setSeedDemoData(e.target.checked)}
                />
                <span className="text-sm">
                  <span className="flex items-center gap-1.5 font-semibold text-ink">
                    <Sparkles className="h-4 w-4 text-accent" />
                    Mit realistischen Beispieldaten starten
                  </span>
                  <span className="mt-0.5 block text-xs text-muted">
                    Legt zwei Kinder-Profile, Einkaufsartikel, Aufgaben mit Bonus, Pinnwand-Karten
                    und ein Beispiel-Haushaltsbuch an.
                  </span>
                </span>
              </label>
            )}

            {error && (
              <p className="rounded-xl bg-berry-soft px-3.5 py-2.5 text-sm text-berry" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              id="onboarding-submit-btn"
              disabled={submitting}
              className="btn-primary w-full py-2.5"
            >
              {submitting
                ? 'Wird eingerichtet…'
                : tab === 'create'
                  ? 'Familie erstellen & starten'
                  : 'Familie beitreten'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
