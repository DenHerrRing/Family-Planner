import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bell,
  Check,
  Copy,
  KeyRound,
  Link2,
  Plus,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { AVATAR_EMOJIS, MEMBER_COLORS } from '../lib/constants';
import { parseEuroToCents } from '../lib/format';
import {
  addManagedChild,
  createInvite,
  deactivateInvite,
  removeFamilyMember,
  updateFamilyName,
  updateMemberProfile,
} from '../services/familyService';
import { MemberAvatar } from '../components/ui/MemberAvatar';
import { Modal } from '../components/ui/Modal';
import type { AllowanceFrequency, FamilyInvite, InviteRole } from '../types/models';

export function FamilySettingsPage() {
  const { user } = useAuth();
  const { family, familyId, activeMembers, currentMember, isParent } = useFamily();

  const [invites, setInvites] = useState<FamilyInvite[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Own profile edit
  const [myName, setMyName] = useState(currentMember?.displayName ?? '');
  const [myColor, setMyColor] = useState(currentMember?.color ?? 'sage');
  const [myEmoji, setMyEmoji] = useState(currentMember?.avatarEmoji ?? '🦊');
  const [profileSaved, setProfileSaved] = useState(false);

  // Family rename
  const [famName, setFamName] = useState(family?.name ?? '');
  const [famSaved, setFamSaved] = useState(false);

  // Add managed child modal
  const [childModalOpen, setChildModalOpen] = useState(false);
  const [childName, setChildName] = useState('');
  const [childColor, setChildColor] = useState<string>('sage');
  const [childEmoji, setChildEmoji] = useState<string>('🐼');
  const [childStartEuro, setChildStartEuro] = useState('');
  const [childRegEuro, setChildRegEuro] = useState('');
  const [childRegFreq, setChildRegFreq] = useState<AllowanceFrequency>('weekly');

  // Create invite modal
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteRole, setInviteRole] = useState<InviteRole>('parent');
  const [targetMemberId, setTargetMemberId] = useState<string>('');
  const [inviteMaxUses, setInviteMaxUses] = useState('3');
  const [creatingInvite, setCreatingInvite] = useState(false);

  useEffect(() => {
    if (currentMember) {
      setMyName(currentMember.displayName);
      setMyColor(currentMember.color);
      setMyEmoji(currentMember.avatarEmoji);
    }
  }, [currentMember]);

  useEffect(() => {
    if (family) setFamName(family.name);
  }, [family]);

  useEffect(() => {
    if (!familyId || !isParent) {
      setInvites([]);
      return;
    }
    const unsub = onSnapshot(
      query(
        collection(db, 'invites'),
        where('familyId', '==', familyId),
        orderBy('createdAt', 'desc')
      ),
      (snap) => {
        setInvites(snap.docs.map((d) => d.data() as FamilyInvite));
      }
    );
    return unsub;
  }, [familyId, isParent]);

  const unlinkedManagedChildren = activeMembers.filter(
    (m) => m.role === 'managed_child' && !m.linkedUid
  );

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !currentMember) return;
    setProfileSaved(false);
    await updateMemberProfile(familyId, currentMember.id, {
      displayName: myName.trim() || currentMember.displayName,
      color: myColor,
      avatarEmoji: myEmoji,
    });
    setProfileSaved(true);
  };

  const handleSaveFamilyName = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !famName.trim()) return;
    setFamSaved(false);
    await updateFamilyName(familyId, famName);
    setFamSaved(true);
  };

  const handleAddManagedChild = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !user || !childName.trim()) return;
    await addManagedChild({
      familyId,
      displayName: childName,
      color: childColor,
      avatarEmoji: childEmoji,
      initialBalanceCents: parseEuroToCents(childStartEuro),
      regularAmountCents: parseEuroToCents(childRegEuro),
      regularFrequency: childRegFreq,
      createdBy: user.uid,
    });
    setChildName('');
    setChildStartEuro('');
    setChildRegEuro('');
    setChildModalOpen(false);
  };

  const handleCreateInvite = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !family || !user) return;
    setCreatingInvite(true);
    try {
      await createInvite({
        familyId,
        familyName: family.name,
        role: inviteRole,
        targetMemberId: inviteRole === 'child' && targetMemberId ? targetMemberId : null,
        maxUses: Number(inviteMaxUses) || 1,
        createdBy: user.uid,
      });
      setTargetMemberId('');
      setInviteModalOpen(false);
    } finally {
      setCreatingInvite(false);
    }
  };

  const copyInviteLink = async (code: string) => {
    const url = `${window.location.origin}/login?invite=${code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode(null), 2500);
    } catch {
      window.prompt('Einladungslink kopieren:', url);
    }
  };

  return (
    <div className="animate-in space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Familie & Profil
          </h1>
          <p className="mt-1 text-sm text-muted">
            Mitglieder, verwaltete Kinder-Profile, Einladungscodes und dein eigenes Profil.
          </p>
        </div>

        <Link to="/neu?mode=add" className="btn-secondary self-end text-sm sm:self-auto">
          <Plus className="h-4 w-4" />
          Weitere Familie gründen / beitreten
        </Link>
      </div>

      {/* Own Profile */}
      <form onSubmit={handleSaveProfile} className="surface-card space-y-4 p-5 sm:p-6">
        <div>
          <h2 className="text-base font-bold text-ink">Mein Profil</h2>
          <p className="text-xs text-muted">
            Passe deinen Anzeigenamen, deine Farbe und dein Symbol an.
          </p>
        </div>

        {profileSaved && (
          <p className="rounded-xl bg-sage-soft px-3.5 py-2 text-xs font-semibold text-sage">
            Dein Profil wurde aktualisiert.
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="profile-name" className="mb-1.5 block text-xs font-medium text-muted">
              Anzeigename
            </label>
            <input
              id="profile-name"
              type="text"
              required
              className="input-field"
              value={myName}
              onChange={(e) => setMyName(e.target.value)}
            />
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-muted">Farbe</span>
            <div className="flex flex-wrap gap-2">
              {MEMBER_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setMyColor(c.id)}
                  className={`h-7 w-7 rounded-full ${
                    myColor === c.id ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                  }`}
                  style={{ backgroundColor: c.hex }}
                  title={c.label}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-muted">Symbol</span>
            <div className="flex flex-wrap gap-1.5">
              {AVATAR_EMOJIS.slice(0, 8).map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setMyEmoji(em)}
                  className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm ${
                    myEmoji === em ? 'bg-accent-soft ring-2 ring-accent' : 'bg-subtle'
                  }`}
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-line pt-4">
          <button type="submit" className="btn-primary text-sm">
            Profil speichern
          </button>
        </div>
      </form>

      {/* Push Notifications Settings Entry */}
      <section className="surface-card flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
        <div className="flex min-w-0 items-start gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
            <Bell className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-ink">
              Benachrichtigungen & Erinnerungen
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              Android-Push aktivieren, persönliche Erinnerungszeit (z. B. 08:00 Uhr),
              Einkaufslisten-Cooldown (1–60 Min.) und einzelne Kategorien festlegen.
            </p>
          </div>
        </div>
        <Link
          to="/benachrichtigungen"
          className="btn-secondary shrink-0 self-end text-sm sm:self-auto"
        >
          Einstellungen öffnen
          <ArrowRight className="h-4 w-4" />
        </Link>
      </section>

      {/* Family Members */}
      <section className="surface-card space-y-4 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-ink">
              Familienmitglieder ({activeMembers.length})
            </h2>
            <p className="text-xs text-muted">
              Eltern, Kinder mit eigenem Login und verwaltete Kinder-Profile.
            </p>
          </div>
          {isParent && (
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                id="family-add-child-btn"
                onClick={() => setChildModalOpen(true)}
                className="btn-secondary text-xs"
              >
                <UserPlus className="h-4 w-4" />
                Kinder-Profil anlegen
              </button>
              <button
                type="button"
                id="family-create-invite-btn"
                onClick={() => setInviteModalOpen(true)}
                className="btn-primary text-xs"
              >
                <KeyRound className="h-4 w-4" />
                Einladen
              </button>
            </div>
          )}
        </div>

        <ul className="divide-y divide-line">
          {activeMembers.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-3 py-3">
              <div className="flex items-center gap-3">
                <MemberAvatar member={m} size="md" />
                <div>
                  <p className="text-sm font-semibold text-ink">
                    {m.displayName}
                    {m.id === currentMember?.id && (
                      <span className="ml-2 text-xs font-normal text-muted">(Du)</span>
                    )}
                  </p>
                  <p className="text-xs text-muted">
                    {m.role === 'parent'
                      ? 'Elternteil (Admin)'
                      : m.role === 'child'
                        ? 'Kind mit eigenem Login'
                        : 'Verwaltetes Kinder-Profil (ohne Login)'}
                  </p>
                </div>
              </div>

              {isParent && m.id !== currentMember?.id && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      familyId &&
                      window.confirm(`${m.displayName} aus der Familie entfernen?`)
                    ) {
                      removeFamilyMember(familyId, m.id);
                    }
                  }}
                  className="btn-ghost p-1.5 text-muted hover:text-berry"
                  aria-label={`${m.displayName} entfernen`}
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* Parent-Only: Active Invites & Family Name */}
      {isParent && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section className="surface-card flex flex-col space-y-4 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <Link2 className="h-5 w-5 shrink-0 text-accent" />
                <h2 className="truncate text-base font-bold text-ink">Einladungscodes</h2>
              </div>
              <button
                type="button"
                onClick={() => setInviteModalOpen(true)}
                className="btn-secondary shrink-0 py-1.5 text-xs"
              >
                <Plus className="h-3.5 w-3.5" />
                Neuer Code
              </button>
            </div>

            {invites.length === 0 ? (
              <p className="py-4 text-sm text-muted">
                Noch keine Einladungscodes erstellt. Lade Partner oder Kinder per Code oder Link ein.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {invites.map((inv) => {
                  const expired = inv.expiresAt?.toDate && inv.expiresAt.toDate().getTime() < Date.now();
                  const usable = inv.active && !expired && inv.usedCount < inv.maxUses;
                  return (
                    <li
                      key={inv.code}
                      className="surface-subtle flex items-center justify-between gap-2 p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-mono text-sm font-bold tracking-wider text-ink">
                          {inv.code}
                        </p>
                        <p className="text-xs text-muted">
                          {inv.role === 'parent' ? 'Elternteil' : 'Kind'} · {inv.usedCount}/
                          {inv.maxUses} genutzt
                          {!usable && ' · Inaktiv'}
                        </p>
                      </div>
                      <div className="flex items-center justify-end gap-1">
                        {usable && (
                          <>
                            <button
                              type="button"
                              onClick={() => copyInviteLink(inv.code)}
                              className="btn-secondary py-1 text-xs"
                            >
                              {copiedCode === inv.code ? (
                                <>
                                  <Check className="h-3.5 w-3.5 text-sage" /> Kopiert
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3.5 w-3.5" /> Link
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => deactivateInvite(inv.code)}
                              className="btn-ghost p-1.5 text-muted hover:text-berry"
                              title="Code deaktivieren"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <form onSubmit={handleSaveFamilyName} className="surface-card flex flex-col space-y-4 p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-sage" />
              <h2 className="text-base font-bold text-ink">Familieneinstellungen</h2>
            </div>
            <div>
              <label htmlFor="fam-name-input" className="mb-1.5 block text-xs font-medium text-muted">
                Name der Familie
              </label>
              <input
                id="fam-name-input"
                type="text"
                required
                className="input-field"
                value={famName}
                onChange={(e) => setFamName(e.target.value)}
              />
            </div>
            {famSaved && (
              <p className="rounded-xl bg-sage-soft px-3.5 py-2 text-xs font-semibold text-sage">
                Familienname gespeichert.
              </p>
            )}
            <div className="mt-auto flex justify-end border-t border-line pt-4">
              <button type="submit" className="btn-primary text-sm">
                Namen aktualisieren
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Managed Child Modal */}
      <Modal
        open={childModalOpen}
        onClose={() => setChildModalOpen(false)}
        title="Verwaltetes Kinder-Profil anlegen"
        subtitle="Für jüngere Kinder ohne eigenen Account — inklusive eigenem Taschengeld-Konto."
      >
        <form onSubmit={handleAddManagedChild} className="space-y-4">
          <div>
            <label htmlFor="child-name" className="mb-1.5 block text-sm font-medium">
              Name des Kindes
            </label>
            <input
              id="child-name"
              type="text"
              required
              placeholder="z. B. Emil"
              className="input-field"
              value={childName}
              onChange={(e) => setChildName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Farbe</span>
              <div className="flex flex-wrap gap-2">
                {MEMBER_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setChildColor(c.id)}
                    className={`h-7 w-7 rounded-full ${
                      childColor === c.id ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : ''
                    }`}
                    style={{ backgroundColor: c.hex }}
                  />
                ))}
              </div>
            </div>
            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Symbol</span>
              <div className="flex flex-wrap gap-1.5">
                {AVATAR_EMOJIS.slice(0, 8).map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setChildEmoji(em)}
                    className={`flex h-7 w-7 items-center justify-center rounded-lg text-sm ${
                      childEmoji === em ? 'bg-accent-soft ring-2 ring-accent' : 'bg-subtle'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="surface-subtle grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
            <div>
              <label htmlFor="child-start" className="mb-1 block text-xs font-medium">
                Startguthaben (€)
              </label>
              <input
                id="child-start"
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                className="input-field tabular-nums text-sm"
                value={childStartEuro}
                onChange={(e) => setChildStartEuro(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="child-reg" className="mb-1 block text-xs font-medium">
                Taschengeld (€)
              </label>
              <input
                id="child-reg"
                type="text"
                inputMode="decimal"
                placeholder="z. B. 5,00"
                className="input-field tabular-nums text-sm"
                value={childRegEuro}
                onChange={(e) => setChildRegEuro(e.target.value)}
              />
            </div>
            <div>
              <label htmlFor="child-freq" className="mb-1 block text-xs font-medium">
                Rhythmus
              </label>
              <select
                id="child-freq"
                className="input-field text-sm"
                value={childRegFreq}
                onChange={(e) => setChildRegFreq(e.target.value as AllowanceFrequency)}
              >
                <option value="weekly">Wöchentlich</option>
                <option value="monthly">Monatlich</option>
                <option value="none">Keiner</option>
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setChildModalOpen(false)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" className="btn-primary">
              Profil anlegen
            </button>
          </div>
        </form>
      </Modal>

      {/* Create Invite Modal */}
      <Modal
        open={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        title="Familienmitglied einladen"
        subtitle="Erstelle einen zeitlich begrenzten Code oder Link (7 Tage gültig)."
        maxWidth="sm"
      >
        <form onSubmit={handleCreateInvite} className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setInviteRole('parent');
                setTargetMemberId('');
              }}
              className={`rounded-xl py-2.5 text-sm font-semibold ${
                inviteRole === 'parent' ? 'bg-accent text-white' : 'bg-subtle text-muted'
              }`}
            >
              Elternteil
            </button>
            <button
              type="button"
              onClick={() => setInviteRole('child')}
              className={`rounded-xl py-2.5 text-sm font-semibold ${
                inviteRole === 'child' ? 'bg-accent text-white' : 'bg-subtle text-muted'
              }`}
            >
              Kind (Login)
            </button>
          </div>

          {inviteRole === 'child' && unlinkedManagedChildren.length > 0 && (
            <div>
              <label htmlFor="invite-link-profile" className="mb-1.5 block text-sm font-medium">
                Bestehendes Kinder-Profil verknüpfen (optional)
              </label>
              <select
                id="invite-link-profile"
                className="input-field"
                value={targetMemberId}
                onChange={(e) => setTargetMemberId(e.target.value)}
              >
                <option value="">Neues Taschengeld-Konto anlegen</option>
                {unlinkedManagedChildren.map((mc) => (
                  <option key={mc.id} value={mc.id}>
                    {mc.avatarEmoji} {mc.displayName} übernehmen
                  </option>
                ))}
              </select>
            </div>
          )}

          {!targetMemberId && (
            <div>
              <label htmlFor="invite-uses" className="mb-1.5 block text-sm font-medium">
                Maximale Nutzungen
              </label>
              <input
                id="invite-uses"
                type="number"
                min="1"
                max="10"
                className="input-field tabular-nums"
                value={inviteMaxUses}
                onChange={(e) => setInviteMaxUses(e.target.value)}
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setInviteModalOpen(false)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" disabled={creatingInvite} className="btn-primary">
              {creatingInvite ? 'Erstelle…' : 'Einladungscode erzeugen'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
