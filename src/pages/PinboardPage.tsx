import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Bell,
  Lock,
  MapPin,
  Pencil,
  Phone,
  Pin,
  Plus,
  StickyNote,
  Trash2,
  UserRound,
} from 'lucide-react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import { useTheme } from '../contexts/ThemeContext';
import { NOTE_COLORS } from '../lib/constants';
import { formatGermanDate, todayIsoDate } from '../lib/format';
import {
  createNote,
  deleteNote,
  togglePinNote,
  updateNote,
} from '../services/noteService';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import type { NoteType, PinboardNote } from '../types/models';

const TYPE_META: Record<NoteType, { label: string; icon: typeof StickyNote }> = {
  note: { label: 'Notiz', icon: StickyNote },
  contact: { label: 'Kontakt', icon: UserRound },
  reminder: { label: 'Erinnerung', icon: Bell },
};

export function PinboardPage() {
  const { user } = useAuth();
  const { familyId, isParent, getMemberById } = useFamily();
  const { theme } = useTheme();

  const [familyNotes, setFamilyNotes] = useState<PinboardNote[]>([]);
  const [parentNotes, setParentNotes] = useState<PinboardNote[]>([]);
  const [scopeFilter, setScopeFilter] = useState<'all' | 'family' | 'parents'>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | NoteType>('all');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<PinboardNote | null>(null);
  const [noteType, setNoteType] = useState<NoteType>('note');
  const [scope, setScope] = useState<'family' | 'parents'>('family');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [reminderDate, setReminderDate] = useState('');
  const [color, setColor] = useState<string>('warm');
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!familyId) return;

    const unsubFamily = onSnapshot(
      query(collection(db, 'families', familyId, 'notes'), orderBy('updatedAt', 'desc')),
      (snap) => {
        setFamilyNotes(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PinboardNote, 'id'>),
            scope: 'family',
          }))
        );
      }
    );

    let unsubParent: (() => void) | null = null;
    if (isParent) {
      unsubParent = onSnapshot(
        query(collection(db, 'families', familyId, 'parentNotes'), orderBy('updatedAt', 'desc')),
        (snap) => {
          setParentNotes(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<PinboardNote, 'id'>),
              scope: 'parents',
            }))
          );
        }
      );
    } else {
      setParentNotes([]);
    }

    return () => {
      unsubFamily();
      if (unsubParent) unsubParent();
    };
  }, [familyId, isParent]);

  const combinedNotes = useMemo(() => {
    const all = isParent ? [...familyNotes, ...parentNotes] : familyNotes;
    return all
      .filter((n) => (scopeFilter === 'all' ? true : n.scope === scopeFilter))
      .filter((n) => (typeFilter === 'all' ? true : n.type === typeFilter))
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        const at = a.updatedAt?.toMillis?.() ?? 0;
        const bt = b.updatedAt?.toMillis?.() ?? 0;
        return bt - at;
      });
  }, [familyNotes, parentNotes, isParent, scopeFilter, typeFilter]);

  const openCreateModal = () => {
    setEditingNote(null);
    setNoteType('note');
    setScope(scopeFilter === 'parents' && isParent ? 'parents' : 'family');
    setTitle('');
    setContent('');
    setPhone('');
    setAddress('');
    setReminderDate(todayIsoDate());
    setColor('warm');
    setPinned(false);
    setModalOpen(true);
  };

  const openEditModal = (note: PinboardNote) => {
    setEditingNote(note);
    setNoteType(note.type);
    setScope(note.scope ?? 'family');
    setTitle(note.title);
    setContent(note.content);
    setPhone(note.phone ?? '');
    setAddress(note.address ?? '');
    setReminderDate(note.reminderDate ?? '');
    setColor(note.color || 'warm');
    setPinned(note.pinned);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!familyId || !user || !title.trim()) return;
    setSaving(true);
    try {
      const targetScope = isParent ? scope : 'family';
      if (editingNote) {
        const existingScope = editingNote.scope ?? 'family';
        await updateNote(familyId, existingScope, editingNote.id, {
          type: noteType,
          title,
          content,
          phone: noteType === 'contact' ? phone || null : null,
          address: noteType === 'contact' ? address || null : null,
          reminderDate: noteType === 'reminder' ? reminderDate || null : null,
          color,
          pinned,
        });
      } else {
        await createNote(familyId, {
          type: noteType,
          title,
          content,
          phone: noteType === 'contact' ? phone || null : null,
          address: noteType === 'contact' ? address || null : null,
          reminderDate: noteType === 'reminder' ? reminderDate || null : null,
          color,
          pinned,
          scope: targetScope,
          createdBy: user.uid,
        });
      }
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const getCardBg = (colorId: string) => {
    const found = NOTE_COLORS.find((c) => c.id === colorId) ?? NOTE_COLORS[0];
    return theme === 'dark' ? found.darkBg : found.lightBg;
  };

  return (
    <div className="animate-in space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            Familien-Pinnwand
          </h1>
          <p className="mt-1 text-sm text-muted">
            Wichtige Notizen, Telefonnummern, Erinnerungen und ein geschützter Eltern-Bereich.
          </p>
        </div>

        <button
          type="button"
          id="pinboard-new-btn"
          onClick={openCreateModal}
          className="btn-primary self-end sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          Neue Karte
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              { id: 'all', label: 'Alle Typen' },
              { id: 'note', label: 'Notizen' },
              { id: 'contact', label: 'Kontakte' },
              { id: 'reminder', label: 'Erinnerungen' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                typeFilter === f.id
                  ? 'bg-ink text-canvas'
                  : 'bg-surface border border-line text-muted hover:text-ink'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {isParent && (
          <div className="grid w-full grid-cols-3 rounded-xl bg-subtle p-1 text-xs font-semibold sm:inline-flex sm:w-auto">
            {(
              [
                { id: 'all', label: 'Alle' },
                { id: 'family', label: 'Familie' },
                { id: 'parents', label: 'Nur Eltern' },
              ] as const
            ).map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setScopeFilter(s.id)}
                className={`flex min-w-0 items-center justify-center gap-1 rounded-lg px-2 py-1.5 transition-colors sm:px-3 ${
                  scopeFilter === s.id ? 'bg-surface text-ink shadow-xs' : 'text-muted'
                }`}
              >
                {s.id === 'parents' && <Lock className="h-3 w-3 shrink-0" />}
                <span className="truncate">{s.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Cards Grid */}
      {combinedNotes.length === 0 ? (
        <EmptyState
          icon={<StickyNote className="h-6 w-6" />}
          title="Die Pinnwand ist noch leer"
          description="Pinne wichtige Telefonnummern (z. B. Kinderarzt, Schule), WLAN-Infos oder Erinnerungen an."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {combinedNotes.map((note) => {
            const meta = TYPE_META[note.type] ?? TYPE_META.note;
            const Icon = meta.icon;
            const author = getMemberById(note.createdBy);
            const canEdit = isParent || note.createdBy === user?.uid;

            return (
              <article
                key={`${note.scope}-${note.id}`}
                className="flex min-w-0 flex-col justify-between rounded-2xl border border-line p-5 shadow-xs transition-shadow hover:shadow-md"
                style={{ backgroundColor: getCardBg(note.color) }}
              >
                <div>
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-surface/80 px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                        <Icon className="h-3 w-3" />
                        {meta.label}
                      </span>
                      {note.scope === 'parents' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-berry-soft px-2 py-0.5 text-[11px] font-semibold text-berry">
                          <Lock className="h-3 w-3" />
                          Eltern
                        </span>
                      )}
                    </div>

                    {canEdit && (
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            familyId &&
                            togglePinNote(familyId, note.scope ?? 'family', note.id, note.pinned)
                          }
                          className={`rounded-lg p-1.5 transition-colors ${
                            note.pinned ? 'text-accent' : 'text-muted hover:text-ink'
                          }`}
                          aria-label={note.pinned ? 'Lösen' : 'Anpinnen'}
                          title={note.pinned ? 'Angepinnt' : 'Anpinnen'}
                        >
                          <Pin className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(note)}
                          className="rounded-lg p-1.5 text-muted hover:text-ink"
                          aria-label="Bearbeiten"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            familyId && deleteNote(familyId, note.scope ?? 'family', note.id)
                          }
                          className="rounded-lg p-1.5 text-muted hover:text-berry"
                          aria-label="Löschen"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <h3 className="text-base font-bold text-ink">{note.title}</h3>

                  {note.content && (
                    <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink/85">
                      {note.content}
                    </p>
                  )}

                  {note.type === 'contact' && (note.phone || note.address) && (
                    <div className="mt-3 space-y-1.5 border-t border-line pt-3 text-xs">
                      {note.phone && (
                        <a
                          href={`tel:${note.phone}`}
                          className="flex items-center gap-2 font-semibold text-ocean hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5 shrink-0" />
                          {note.phone}
                        </a>
                      )}
                      {note.address && (
                        <p className="flex items-start gap-2 text-muted">
                          <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          {note.address}
                        </p>
                      )}
                    </div>
                  )}

                  {note.type === 'reminder' && note.reminderDate && (
                    <div className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-honey-soft px-2.5 py-1 text-xs font-semibold text-honey">
                      <Bell className="h-3.5 w-3.5" />
                      {formatGermanDate(note.reminderDate)}
                    </div>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-line/70 pt-2.5 text-[11px] text-muted">
                  <span>Von {author?.displayName ?? 'Familie'}</span>
                  {note.pinned && <span className="font-semibold text-accent">Angepinnt</span>}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create / Edit Note Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingNote ? 'Karte bearbeiten' : 'Neue Pinnwand-Karte'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {(['note', 'contact', 'reminder'] as const).map((t) => {
              const m = TYPE_META[t];
              const Icon = m.icon;
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setNoteType(t)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-semibold transition-colors ${
                    noteType === t
                      ? 'bg-accent text-white'
                      : 'bg-subtle text-muted hover:text-ink'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {m.label}
                </button>
              );
            })}
          </div>

          <div>
            <label htmlFor="note-title" className="mb-1.5 block text-sm font-medium">
              Titel
            </label>
            <input
              id="note-title"
              type="text"
              required
              placeholder={
                noteType === 'contact'
                  ? 'z. B. Kinderarzt Dr. Weber'
                  : noteType === 'reminder'
                    ? 'z. B. Elternabend 19:00 Uhr'
                    : 'z. B. WLAN-Passwort Gäste'
              }
              className="input-field"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          {noteType === 'contact' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="note-phone" className="mb-1.5 block text-sm font-medium">
                  Telefonnummer
                </label>
                <input
                  id="note-phone"
                  type="tel"
                  placeholder="030 123 456"
                  className="input-field"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="note-address" className="mb-1.5 block text-sm font-medium">
                  Adresse
                </label>
                <input
                  id="note-address"
                  type="text"
                  placeholder="Straße, Hausnr., Ort"
                  className="input-field"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
            </div>
          )}

          {noteType === 'reminder' && (
            <div>
              <label htmlFor="note-reminder-date" className="mb-1.5 block text-sm font-medium">
                Datum
              </label>
              <input
                id="note-reminder-date"
                type="date"
                className="input-field"
                value={reminderDate}
                onChange={(e) => setReminderDate(e.target.value)}
              />
            </div>
          )}

          <div>
            <label htmlFor="note-content" className="mb-1.5 block text-sm font-medium">
              Inhalt / Hinweise
            </label>
            <textarea
              id="note-content"
              rows={3}
              placeholder="Wichtige Details…"
              className="input-field"
              value={content}
              onChange={(e) => setContent(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-muted">Kartenfarbe</span>
              <div className="flex gap-2">
                {NOTE_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColor(c.id)}
                    className={`h-7 w-7 rounded-full border border-line ${
                      color === c.id ? 'ring-2 ring-accent ring-offset-2 ring-offset-surface' : ''
                    }`}
                    style={{ backgroundColor: theme === 'dark' ? c.darkBg : c.lightBg }}
                    title={c.label}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-[var(--brand-accent)]"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                />
                Oben anpinnen
              </label>

              {isParent && !editingNote && (
                <label className="flex cursor-pointer items-center gap-2 text-sm text-berry">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--semantic-berry)]"
                    checked={scope === 'parents'}
                    onChange={(e) => setScope(e.target.checked ? 'parents' : 'family')}
                  />
                  Nur für Eltern sichtbar
                </label>
              )}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-ghost">
              Abbrechen
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Speichere…' : editingNote ? 'Änderungen speichern' : 'Karte anpinnen'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
