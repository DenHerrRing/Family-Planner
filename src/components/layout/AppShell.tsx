import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  Bell,
  CheckSquare,
  Coins,
  Home,
  LogOut,
  Moon,
  PiggyBank,
  ShoppingCart,
  StickyNote,
  Sun,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useFamily } from '../../contexts/FamilyContext';
import { useTheme } from '../../contexts/ThemeContext';
import { isUsingEmulators } from '../../lib/firebase';
import { MemberAvatar } from '../ui/MemberAvatar';
import { BotanicalSprig } from '../ui/BotanicalSprig';
import { NotificationToast } from '../ui/NotificationToast';

interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: typeof Home;
  parentOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Heute', shortLabel: 'Heute', icon: Home },
  { to: '/einkauf', label: 'Einkaufsliste', shortLabel: 'Einkauf', icon: ShoppingCart },
  { to: '/aufgaben', label: 'Aufgaben', shortLabel: 'Aufgaben', icon: CheckSquare },
  { to: '/pinnwand', label: 'Pinnwand', shortLabel: 'Pinnwand', icon: StickyNote },
  { to: '/finanzen', label: 'Haushaltsbuch', shortLabel: 'Finanzen', icon: Coins, parentOnly: true },
  { to: '/taschengeld', label: 'Taschengeld', shortLabel: 'Sparen', icon: PiggyBank },
  { to: '/familie', label: 'Familie & Profil', shortLabel: 'Familie', icon: Users },
];

export function AppShell() {
  const { signOut, setActiveFamilyId } = useAuth();
  const { family, families, activeMembers, currentMember, isParent, isOnline } = useFamily();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();

  const visibleNav = NAV_ITEMS.filter((item) => !item.parentOnly || isParent);
  // Keep all primary module tabs reachable on mobile (Familie & Profil is in the top-right avatar)
  const mobileBottomNav = visibleNav.filter((item) => item.to !== '/familie');

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-canvas text-ink">
      <NotificationToast />

      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col overflow-hidden border-r border-line bg-surface lg:flex">
        <div className="flex items-center gap-3 border-b border-line px-5 py-5">
          <img src="/icon.svg" alt="" className="h-9 w-9 rounded-xl shadow-xs" />
          <div className="min-w-0">
            <span className="font-display block truncate text-lg font-bold tracking-tight text-accent">
              Family Planner
            </span>
          </div>
        </div>

        {/* Scandi Family Members Header (matching Style 5 mockup) */}
        {activeMembers.length > 0 && (
          <Link
            to="/familie"
            className="mx-4 mt-4 mb-2 flex flex-col items-center gap-2.5 border-b border-line pb-4 transition-opacity hover:opacity-85"
            title="Familie & Profil öffnen"
          >
            <div className="flex flex-wrap items-center justify-center gap-3">
              {activeMembers.slice(0, 3).map((m) => (
                <div key={m.id} className="flex flex-col items-center gap-1">
                  <MemberAvatar member={m} size="md" />
                  <span className="max-w-[58px] truncate text-xs font-medium text-muted">
                    {m.displayName.split(' ')[0]}
                  </span>
                </div>
              ))}
              {activeMembers.length > 3 && (
                <div className="flex flex-col items-center gap-1">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-subtle text-xs font-bold text-muted ring-1 ring-line">
                    +{activeMembers.length - 3}
                  </span>
                  <span className="text-xs text-muted">mehr</span>
                </div>
              )}
            </div>
            <span className="font-display max-w-full truncate text-sm font-bold text-ink">
              {family?.name ?? 'Meine Familie'}
            </span>
          </Link>
        )}

        {families.length > 1 && family && (
          <div className="px-4 pb-3">
            <label htmlFor="desktop-family-switch" className="sr-only">
              Familie wechseln
            </label>
            <select
              id="desktop-family-switch"
              className="input-field py-1.5 text-xs font-medium"
              value={family.id}
              onChange={(e) => setActiveFamilyId(e.target.value)}
            >
              {families.map((f) => (
                <option key={f.id} value={f.id}>
                  🏠 {f.name}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="relative flex min-h-0 flex-1 flex-col">
          <nav className="relative z-10 flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Hauptnavigation">
            {visibleNav.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-accent-soft text-accent font-semibold'
                        : 'text-muted hover:bg-subtle hover:text-ink'
                    }`
                  }
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          {/* Botanical Eucalyptus Leaves in Sidebar Corner (Style 5 signature detail) */}
          <BotanicalSprig
            variant="corner"
            className="pointer-events-none absolute right-0 bottom-0 z-0 h-28 w-28"
          />
        </div>

        <div className="relative z-10 space-y-3 border-t border-line bg-surface/95 p-4">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${
                isOnline ? 'bg-sage-soft text-sage' : 'bg-honey-soft text-honey'
              }`}
            >
              {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {isOnline ? 'Live synchron' : 'Offline-Modus'}
            </span>

            <div className="flex items-center gap-0.5">
              <NavLink
                to="/benachrichtigungen"
                className={({ isActive }) =>
                  `btn-ghost p-1.5 ${isActive ? 'bg-accent-soft text-accent' : ''}`
                }
                aria-label="Benachrichtigungen"
                title="Benachrichtigungen"
              >
                <Bell className="h-4 w-4" />
              </NavLink>
              <button
                type="button"
                onClick={toggleTheme}
                className="btn-ghost p-1.5"
                aria-label={theme === 'dark' ? 'Hellen Modus aktivieren' : 'Dunklen Modus aktivieren'}
                title={theme === 'dark' ? 'Heller Modus' : 'Dunkler Modus'}
              >
                {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {isUsingEmulators && (
            <div className="rounded-lg bg-subtle px-2.5 py-1.5 text-[11px] font-medium text-muted">
              Lokaler Firebase-Emulator aktiv
            </div>
          )}

          <div className="flex items-center justify-between gap-2 rounded-xl bg-subtle/80 p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <MemberAvatar member={currentMember} size="sm" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">
                  {currentMember?.displayName ?? 'Mitglied'}
                </p>
                <p className="text-[11px] text-muted">
                  {isParent ? 'Elternteil (Admin)' : 'Kind'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => signOut()}
              className="btn-ghost p-1.5"
              aria-label="Abmelden"
              title="Abmelden"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex w-full items-center justify-between gap-2 border-b border-line bg-surface/95 px-4 py-3 backdrop-blur-md lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <img src="/icon.svg" alt="" className="h-8 w-8 shrink-0 rounded-lg" />
          <div className="min-w-0">
            <span className="font-display flex items-center gap-1 truncate text-base font-bold leading-tight text-ink">
              <span className="truncate">{family?.name ?? 'Family Planner'}</span>
              <BotanicalSprig variant="inline" className="h-5 w-5 shrink-0" />
            </span>
            <span className="flex items-center gap-1 text-[11px] text-muted">
              {isOnline ? (
                <>
                  <Wifi className="h-3 w-3 text-sage" /> Live
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 text-honey" /> Offline
                </>
              )}
              <span>· {isParent ? 'Eltern' : 'Kind'}</span>
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <NavLink
            to="/benachrichtigungen"
            className={({ isActive }) =>
              `btn-ghost p-2 ${isActive ? 'bg-accent-soft text-accent' : ''}`
            }
            aria-label="Benachrichtigungen"
            title="Benachrichtigungen"
          >
            <Bell className="h-4 w-4" />
          </NavLink>
          <button
            type="button"
            onClick={toggleTheme}
            className="btn-ghost p-2"
            aria-label="Darstellung wechseln"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <NavLink
            to="/familie"
            className={`rounded-xl p-1.5 transition-colors ${
              location.pathname === '/familie' ? 'bg-accent-soft' : 'hover:bg-subtle'
            }`}
            aria-label="Familie und Profil"
          >
            <MemberAvatar member={currentMember} size="sm" />
          </NavLink>
        </div>
      </header>

      {/* Main Content */}
      <main className="min-h-screen w-full min-w-0 pb-24 lg:pb-10 lg:pl-64">
        <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex w-full items-center justify-around border-t border-line bg-surface px-1 pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] lg:hidden"
        aria-label="Mobile Navigation"
      >
        {mobileBottomNav.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl px-0.5 py-1 text-[10px] leading-none font-medium transition-colors ${
                  isActive ? 'text-accent font-semibold' : 'text-muted'
                }`
              }
            >
              <Icon className="h-[19px] w-[19px] shrink-0" />
              <span className="max-w-full truncate">{item.shortLabel}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
