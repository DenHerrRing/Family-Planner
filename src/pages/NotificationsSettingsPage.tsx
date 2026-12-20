import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellOff,
  BellRing,
  Check,
  CheckSquare,
  Clock,
  Laptop,
  Send,
  ShoppingCart,
  Smartphone,
  Sparkles,
  StickyNote,
  Timer,
  Trash2,
} from 'lucide-react';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { db, FIREBASE_VAPID_KEY } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';
import { useFamily } from '../contexts/FamilyContext';
import {
  DAILY_REMINDER_TIME_OPTIONS,
  DEFAULT_NOTIFICATION_PREFS,
  deletePushTokenById,
  disablePushOnThisDevice,
  enablePushOnThisDevice,
  getNotificationPermissionState,
  getStoredDeviceTokenId,
  isPushMessagingSupported,
  saveNotificationPreferences,
  sendTestPushNotification,
} from '../services/notificationService';
import { BotanicalSprig } from '../components/ui/BotanicalSprig';
import type { NotificationPreferences, PushTokenRecord } from '../types/models';

const COOLDOWN_PRESETS = [1, 2, 5, 10, 15, 30] as const;

interface CategoryToggleProps {
  id: string;
  icon: typeof Bell;
  iconClass: string;
  title: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (next: boolean) => void;
}

function CategoryToggleRow({
  id,
  icon: Icon,
  iconClass,
  title,
  description,
  checked,
  disabled = false,
  onChange,
}: CategoryToggleProps) {
  return (
    <label
      htmlFor={id}
      className={`surface-subtle flex items-center justify-between gap-3 p-3.5 transition-opacity sm:p-4 ${
        disabled ? 'opacity-55' : 'cursor-pointer'
      }`}
    >
      <div className="flex min-w-0 items-start gap-3">
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${iconClass}`}
        >
          <Icon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{title}</p>
          <p className="text-xs text-muted">{description}</p>
        </div>
      </div>

      <span className="relative inline-flex shrink-0 items-center">
        <input
          id={id}
          type="checkbox"
          disabled={disabled}
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span className="h-6 w-11 rounded-full bg-line transition-colors peer-checked:bg-accent peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-focus-visible:ring-offset-2 peer-focus-visible:ring-offset-surface" />
        <span className="pointer-events-none absolute left-0.5 h-5 w-5 rounded-full bg-white shadow-xs transition-transform peer-checked:translate-x-5" />
      </span>
    </label>
  );
}

export function NotificationsSettingsPage() {
  const { user } = useAuth();
  const { isParent } = useFamily();

  const [supported, setSupported] = useState<boolean | null>(null);
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(
    getNotificationPermissionState()
  );
  const [deviceTokenId, setDeviceTokenId] = useState<string | null>(getStoredDeviceTokenId());
  const [tokens, setTokens] = useState<PushTokenRecord[]>([]);

  const [prefs, setPrefs] = useState<Omit<NotificationPreferences, 'updatedAt'>>(
    DEFAULT_NOTIFICATION_PREFS
  );
  const [deviceBusy, setDeviceBusy] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [prefsSaved, setPrefsSaved] = useState(false);
  const [testingPush, setTestingPush] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  useEffect(() => {
    let mounted = true;
    isPushMessagingSupported().then((ok) => {
      if (mounted) {
        setSupported(ok);
        setPermission(getNotificationPermissionState());
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    const unsubTokens = onSnapshot(collection(db, 'users', user.uid, 'pushTokens'), (snap) => {
      const list: PushTokenRecord[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<PushTokenRecord, 'id'>),
      }));
      setTokens(list);
    });

    const unsubPrefs = onSnapshot(
      doc(db, 'users', user.uid, 'preferences', 'notifications'),
      (snap) => {
        if (!snap.exists()) {
          setPrefs(DEFAULT_NOTIFICATION_PREFS);
          return;
        }
        const data = snap.data() as Partial<NotificationPreferences>;
        setPrefs({
          enabled: data.enabled ?? DEFAULT_NOTIFICATION_PREFS.enabled,
          taskCreated: data.taskCreated ?? DEFAULT_NOTIFICATION_PREFS.taskCreated,
          taskDue: data.taskDue ?? DEFAULT_NOTIFICATION_PREFS.taskDue,
          taskApproval: data.taskApproval ?? DEFAULT_NOTIFICATION_PREFS.taskApproval,
          pinboardReminder: data.pinboardReminder ?? DEFAULT_NOTIFICATION_PREFS.pinboardReminder,
          shoppingItem: data.shoppingItem ?? DEFAULT_NOTIFICATION_PREFS.shoppingItem,
          bonusTime: data.bonusTime ?? DEFAULT_NOTIFICATION_PREFS.bonusTime,
          dailyReminderTime:
            typeof data.dailyReminderTime === 'string' &&
            DAILY_REMINDER_TIME_OPTIONS.includes(data.dailyReminderTime)
              ? data.dailyReminderTime
              : DEFAULT_NOTIFICATION_PREFS.dailyReminderTime,
          shoppingCooldownMinutes:
            typeof data.shoppingCooldownMinutes === 'number' &&
            data.shoppingCooldownMinutes >= 1 &&
            data.shoppingCooldownMinutes <= 60
              ? Math.round(data.shoppingCooldownMinutes)
              : DEFAULT_NOTIFICATION_PREFS.shoppingCooldownMinutes,
        });
      }
    );

    return () => {
      unsubTokens();
      unsubPrefs();
    };
  }, [user]);

  const isThisDeviceActive = Boolean(
    deviceTokenId && tokens.some((t) => t.id === deviceTokenId) && permission === 'granted'
  );

  const handleEnableDevice = async () => {
    if (!user) return;
    setDeviceBusy(true);
    setStatusMessage(null);
    try {
      const { tokenId } = await enablePushOnThisDevice(user.uid);
      setDeviceTokenId(tokenId);
      setPermission(getNotificationPermissionState());
      setStatusMessage({
        type: 'success',
        text: 'Push-Benachrichtigungen sind auf diesem Gerät aktiviert.',
      });
    } catch (err) {
      setPermission(getNotificationPermissionState());
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Aktivierung fehlgeschlagen.',
      });
    } finally {
      setDeviceBusy(false);
    }
  };

  const handleDisableDevice = async () => {
    if (!user) return;
    setDeviceBusy(true);
    setStatusMessage(null);
    try {
      await disablePushOnThisDevice(user.uid);
      setDeviceTokenId(null);
      setStatusMessage({
        type: 'success',
        text: 'Dieses Gerät wurde für Push-Benachrichtigungen abgemeldet.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Abmeldung fehlgeschlagen.',
      });
    } finally {
      setDeviceBusy(false);
    }
  };

  const handleRemoveDevice = async (tokenId: string) => {
    if (!user) return;
    await deletePushTokenById(user.uid, tokenId);
    if (tokenId === deviceTokenId) {
      setDeviceTokenId(null);
    }
  };

  const handleSendTest = async () => {
    setTestingPush(true);
    setStatusMessage(null);
    try {
      const res = await sendTestPushNotification();
      if (res.sentCount > 0) {
        setStatusMessage({
          type: 'success',
          text: `Test-Benachrichtigung an ${res.sentCount} ${res.sentCount === 1 ? 'Gerät' : 'Geräte'} gesendet.`,
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: 'Kein aktives Gerät gefunden. Bitte aktiviere zuerst Push auf diesem Gerät.',
        });
      }
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof Error
            ? `Test-Push fehlgeschlagen: ${err.message}`
            : 'Test-Push konnte nicht gesendet werden (sind die Cloud Functions bereits deployed?).',
      });
    } finally {
      setTestingPush(false);
    }
  };

  const handleSavePrefs = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingPrefs(true);
    setStatusMessage(null);
    try {
      await saveNotificationPreferences(user.uid, prefs);
      setPrefsSaved(true);
      window.setTimeout(() => setPrefsSaved(false), 2500);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Einstellungen konnten nicht gespeichert werden.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <div className="animate-in space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <Link
            to="/familie"
            className="mb-1.5 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Zurück zu Familie & Profil
          </Link>
          <h1 className="font-display flex flex-wrap items-center gap-2 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            <span>Benachrichtigungen</span>
            <BotanicalSprig variant="inline" className="h-7 w-7 sm:h-8 sm:w-8" />
          </h1>
          <p className="mt-1 text-sm text-muted">
            Push-Benachrichtigungen für deine Android-App, persönliche Erinnerungszeit und Ruhezeiten festlegen.
          </p>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-sm font-medium ${
            statusMessage.type === 'success'
              ? 'bg-sage-soft text-sage'
              : 'bg-berry-soft text-berry'
          }`}
        >
          {statusMessage.text}
        </div>
      )}

      {/* Card 1: Device Push Activation & Registered Devices */}
      <section className="surface-card space-y-5 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex min-w-0 items-start gap-3.5">
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                isThisDeviceActive
                  ? 'bg-sage-soft text-sage'
                  : permission === 'denied'
                    ? 'bg-berry-soft text-berry'
                    : 'bg-accent-soft text-accent'
              }`}
            >
              {isThisDeviceActive ? (
                <BellRing className="h-5 w-5" />
              ) : permission === 'denied' ? (
                <BellOff className="h-5 w-5" />
              ) : (
                <Bell className="h-5 w-5" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-ink">
                Dieses Gerät ({isThisDeviceActive ? 'Aktiv' : 'Nicht aktiv'})
              </h2>
              <p className="mt-0.5 text-xs text-muted">
                {supported === false
                  ? 'Dein aktueller Browser unterstützt keine Web-Push-Benachrichtigungen.'
                  : permission === 'denied'
                    ? 'Benachrichtigungen sind im Browser blockiert. Bitte in den Android-/Chrome-Website-Einstellungen erlauben.'
                    : isThisDeviceActive
                      ? 'Du erhältst Push-Benachrichtigungen auch dann, wenn die installierte App geschlossen ist.'
                      : 'Aktiviere Push, um auf deinem Android-Smartphone direkt über neue und fällige Aufgaben informiert zu werden.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            {tokens.length > 0 && (
              <button
                type="button"
                disabled={testingPush}
                onClick={handleSendTest}
                className="btn-secondary text-sm"
              >
                <Send className="h-4 w-4" />
                {testingPush ? 'Sende…' : 'Test senden'}
              </button>
            )}

            {isThisDeviceActive ? (
              <button
                type="button"
                disabled={deviceBusy}
                onClick={handleDisableDevice}
                className="btn-secondary text-sm text-berry"
              >
                <BellOff className="h-4 w-4" />
                {deviceBusy ? 'Deaktiviere…' : 'Auf diesem Gerät aus'}
              </button>
            ) : (
              <button
                type="button"
                disabled={deviceBusy || supported === false || permission === 'denied'}
                onClick={handleEnableDevice}
                className="btn-primary text-sm"
              >
                <BellRing className="h-4 w-4" />
                {deviceBusy ? 'Aktiviere…' : 'Push aktivieren'}
              </button>
            )}
          </div>
        </div>

        {!FIREBASE_VAPID_KEY && (
          <div className="flex items-start gap-2.5 rounded-xl bg-honey-soft px-3.5 py-2.5 text-xs text-honey">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Hinweis für den Admin: Der Web-Push-Schlüssel{' '}
              <code className="font-mono font-semibold">VITE_FIREBASE_VAPID_KEY</code> ist in diesem
              Build noch nicht gesetzt. Sobald er als GitHub-Secret hinterlegt und neu deployed wurde,
              lässt sich Push direkt aktivieren.
            </span>
          </div>
        )}

        {/* Registered Devices */}
        {tokens.length > 0 && (
          <div className="border-t border-line pt-4">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wide text-muted">
              Registrierte Geräte ({tokens.length})
            </p>
            <ul className="space-y-2">
              {tokens.map((t) => {
                const isCurrent = t.id === deviceTokenId;
                const Icon = t.platform === 'desktop' ? Laptop : Smartphone;
                return (
                  <li
                    key={t.id}
                    className="surface-subtle flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 text-accent" />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-ink">
                          {t.deviceLabel}
                          {isCurrent && (
                            <span className="ml-2 rounded-full bg-sage-soft px-2 py-0.5 text-[11px] font-semibold text-sage">
                              Dieses Gerät
                            </span>
                          )}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveDevice(t.id)}
                      className="btn-ghost p-1.5 text-muted hover:text-berry"
                      aria-label={`${t.deviceLabel} entfernen`}
                      title="Gerät entfernen"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </section>

      {/* Card 2: Preferences, Daily Time, Shopping Cooldown & Categories */}
      <form onSubmit={handleSavePrefs} className="surface-card space-y-6 p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-base font-bold text-ink">
              Inhalte, Uhrzeit & Cooldown
            </h2>
            <p className="text-xs text-muted">
              Steuere genau, worüber und wann du benachrichtigt werden möchtest — oder schalte alles vorübergehend stumm.
            </p>
          </div>
          {prefsSaved && (
            <span className="inline-flex items-center gap-1 self-end rounded-full bg-sage-soft px-3 py-1 text-xs font-semibold text-sage sm:self-auto">
              <Check className="h-3.5 w-3.5" /> Gespeichert
            </span>
          )}
        </div>

        {/* Master Switch */}
        <CategoryToggleRow
          id="pref-enabled"
          icon={prefs.enabled ? BellRing : BellOff}
          iconClass={prefs.enabled ? 'bg-accent-soft text-accent' : 'bg-subtle text-muted'}
          title="Alle Benachrichtigungen aktiv"
          description={
            prefs.enabled
              ? 'Deine ausgewählten Push-Benachrichtigungen werden zugestellt.'
              : 'Komplett stummgeschaltet — es werden keine Push-Benachrichtigungen gesendet.'
          }
          checked={prefs.enabled}
          onChange={(enabled) => setPrefs((p) => ({ ...p, enabled }))}
        />

        {/* Timing & Cooldown Grid */}
        <div
          className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
            !prefs.enabled ? 'pointer-events-none opacity-55' : ''
          }`}
        >
          {/* Daily Reminder Time */}
          <div className="surface-subtle space-y-2.5 p-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-accent" />
              <label htmlFor="pref-daily-time" className="text-sm font-semibold text-ink">
                Tägliche Erinnerungszeit
              </label>
            </div>
            <p className="text-xs text-muted">
              Uhrzeit (Deutschland / MEZ) für deine tägliche Zusammenfassung fälliger Aufgaben & Pinnwand-Erinnerungen.
            </p>
            <select
              id="pref-daily-time"
              className="input-field tabular-nums"
              value={prefs.dailyReminderTime}
              onChange={(e) => setPrefs((p) => ({ ...p, dailyReminderTime: e.target.value }))}
            >
              {DAILY_REMINDER_TIME_OPTIONS.map((slot) => (
                <option key={slot} value={slot}>
                  {slot} Uhr
                </option>
              ))}
            </select>
          </div>

          {/* Shopping List Cooldown (1..60 min) */}
          <div className="surface-subtle space-y-2.5 p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ShoppingCart className="h-4 w-4 text-ocean" />
                <label htmlFor="pref-shopping-cooldown" className="text-sm font-semibold text-ink">
                  Einkaufslisten-Cooldown
                </label>
              </div>
              <span className="tabular-nums rounded-full bg-ocean-soft px-2.5 py-0.5 text-xs font-bold text-ocean">
                {prefs.shoppingCooldownMinutes}{' '}
                {prefs.shoppingCooldownMinutes === 1 ? 'Minute' : 'Minuten'}
              </span>
            </div>
            <p className="text-xs text-muted">
              Mindestabstand zwischen zwei Pushs pro Einkaufsliste (einstellbar von 1 bis 60 Minuten).
            </p>
            <input
              id="pref-shopping-cooldown"
              type="range"
              min={1}
              max={60}
              step={1}
              value={prefs.shoppingCooldownMinutes}
              onChange={(e) =>
                setPrefs((p) => ({
                  ...p,
                  shoppingCooldownMinutes: Number(e.target.value),
                }))
              }
              className="w-full accent-accent"
            />
            <div className="flex flex-wrap gap-1.5">
              {COOLDOWN_PRESETS.map((min) => (
                <button
                  key={min}
                  type="button"
                  onClick={() => setPrefs((p) => ({ ...p, shoppingCooldownMinutes: min }))}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    prefs.shoppingCooldownMinutes === min
                      ? 'bg-accent text-white'
                      : 'bg-surface text-muted hover:text-ink'
                  }`}
                >
                  {min} Min.
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Individual Category Toggles */}
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Worüber möchtest du benachrichtigt werden?
          </p>

          <CategoryToggleRow
            id="pref-task-created"
            icon={CheckSquare}
            iconClass="bg-accent-soft text-accent"
            title="Neue Aufgaben"
            description="Sofort wenn dir eine neue Aufgabe zugewiesen wird oder eine Aufgabe „Für alle“ erstellt wird."
            checked={prefs.taskCreated}
            disabled={!prefs.enabled}
            onChange={(taskCreated) => setPrefs((p) => ({ ...p, taskCreated }))}
          />

          <CategoryToggleRow
            id="pref-task-due"
            icon={Clock}
            iconClass="bg-honey-soft text-honey"
            title="Fällige & überfällige Aufgaben"
            description={`Tägliche Sammel-Erinnerung um ${prefs.dailyReminderTime} Uhr für deine offenen Aufgaben.`}
            checked={prefs.taskDue}
            disabled={!prefs.enabled}
            onChange={(taskDue) => setPrefs((p) => ({ ...p, taskDue }))}
          />

          <CategoryToggleRow
            id="pref-task-approval"
            icon={Sparkles}
            iconClass="bg-sage-soft text-sage"
            title="Freigaben & Taschengeld-Bonus"
            description={
              isParent
                ? 'Sofort wenn ein Kind eine Aufgabe zur Eltern-Freigabe einreicht.'
                : 'Sofort wenn deine eingereichte Aufgabe freigegeben und dein Taschengeld-Bonus gutgeschrieben wurde.'
            }
            checked={prefs.taskApproval}
            disabled={!prefs.enabled}
            onChange={(taskApproval) => setPrefs((p) => ({ ...p, taskApproval }))}
          />

          <CategoryToggleRow
            id="pref-bonus-time"
            icon={Timer}
            iconClass="bg-honey-soft text-honey"
            title="Bonuszeit-Aktivitäten"
            description={
              isParent
                ? 'Für Kinder-Konten: Sofort bei Gutschrift (z. B. durch Aufgaben) oder Abzug beim Einlösen von Bonuszeit.'
                : 'Sofort wenn dir Bonuszeit für eine Aufgabe oder direkt gutgeschrieben oder beim Einlösen abgezogen wird.'
            }
            checked={prefs.bonusTime}
            disabled={!prefs.enabled}
            onChange={(bonusTime) => setPrefs((p) => ({ ...p, bonusTime }))}
          />

          <CategoryToggleRow
            id="pref-pinboard-reminder"
            icon={StickyNote}
            iconClass="bg-honey-soft text-honey"
            title="Pinnwand-Erinnerungen"
            description={
              isParent
                ? `Am Erinnerungstag um ${prefs.dailyReminderTime} Uhr (inkl. Eltern-Notizen).`
                : `Am Erinnerungstag um ${prefs.dailyReminderTime} Uhr für Familien-Pinnwand-Termine.`
            }
            checked={prefs.pinboardReminder}
            disabled={!prefs.enabled}
            onChange={(pinboardReminder) => setPrefs((p) => ({ ...p, pinboardReminder }))}
          />

          <CategoryToggleRow
            id="pref-shopping-item"
            icon={ShoppingCart}
            iconClass="bg-ocean-soft text-ocean"
            title="Einkaufsliste"
            description={`Wenn jemand einen neuen Artikel einträgt (max. 1 Push alle ${prefs.shoppingCooldownMinutes} ${prefs.shoppingCooldownMinutes === 1 ? 'Minute' : 'Minuten'} pro Liste).`}
            checked={prefs.shoppingItem}
            disabled={!prefs.enabled}
            onChange={(shoppingItem) => setPrefs((p) => ({ ...p, shoppingItem }))}
          />
        </div>

        <div className="flex justify-end border-t border-line pt-4">
          <button type="submit" disabled={savingPrefs} className="btn-primary text-sm">
            {savingPrefs ? 'Speichere…' : 'Einstellungen speichern'}
          </button>
        </div>
      </form>
    </div>
  );
}
