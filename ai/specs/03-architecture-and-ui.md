# 03 — Frontend-Architektur, Design-System & Betriebs-Hinweise

## 1. Tech-Stack

- **Framework:** React 19 + TypeScript + Vite 8
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`, Custom-Variant `.dark`)
- **Routing:** `react-router-dom` v7 (SPA mit Fallback-Rewrite auf `/index.html` in `firebase.json`)
- **Charts & Icons:** `recharts`, `lucide-react`
- **Firebase SDK:** `firebase@^12` (bewusst auf v12 gepinnt wegen Node-22-Kompatibilität und `@firebase/rules-unit-testing@5` Peer-Dependency)
- **Qualität & Tests:** `tsc -b`, `oxlint`, `vitest`, `@firebase/rules-unit-testing`

## 2. Verzeichnisstruktur (`src/`)

```text
src/
├── App.tsx                       # Router, Auth- & Onboarding-Guards, Provider-Hierarchie
├── main.tsx                      # React Root + Service-Worker-Registrierung (nur PROD)
├── index.css                     # Tailwind v4 Theme-Tokens (Light & Dark) & UI-Primitives
├── types/
│   └── models.ts                 # TypeScript-Interfaces exakt passend zu firestore.rules
├── lib/
│   ├── firebase.ts               # Firebase Init, Persistent Cache, Long-Polling, Emulators
│   ├── constants.ts              # Deutsche Kategorien, Farben, Emojis, Standardlisten
│   ├── format.ts                 # EUR-Formatierung, Cent-Parser, Datum/Wiederholungen, Invite-Code
│   └── format.test.ts            # Vitest Unit-Tests für Format/Recurrence-Logik
├── contexts/
│   ├── ThemeContext.tsx          # Hell-/Dunkelmodus mit localStorage + prefers-color-scheme
│   ├── AuthContext.tsx           # Firebase Auth State + users/{uid} Echtzeit-Sync
│   └── FamilyContext.tsx         # Aktive Familie, Multi-Family-Switcher, Rollen, Online-Status
├── services/
│   ├── familyService.ts          # Gründung, Demo-Seed, Invites, managed_child
│   ├── shoppingService.ts        # Listen, Artikel, häufige Artikel, Aufräumen
│   ├── taskService.ts            # CRUD, Kinder-Einreichung, atomare Eltern-Freigabe
│   ├── noteService.ts            # Familie- & Eltern-Pinnwand
│   ├── financeService.ts         # Buchungen, Monatsbudgets, idempotente Fixkosten
│   └── allowanceService.ts       # Ein-/Auszahlung, regelmäßiges Taschengeld, Sparziele
├── components/
│   ├── layout/AppShell.tsx       # Desktop-Sidebar, Mobile-Header & Bottom-Nav
│   └── ui/                       # MemberAvatar, Modal, EmptyState
└── pages/
    ├── AuthPage.tsx              # Login / Registrierung / Passwort-Reset + Invite-Erkennung
    ├── OnboardingPage.tsx        # Familie gründen (mit optionalem Demo-Seed) oder Code einlösen
    ├── DashboardPage.tsx         # „Heute“-Übersicht
    ├── ShoppingPage.tsx          # Echtzeit-Einkaufsliste
    ├── TasksPage.tsx             # Aufgaben & Haushaltsplan
    ├── PinboardPage.tsx          # Familien-Pinnwand & Eltern-Notizen
    ├── FinancesPage.tsx          # Haushaltsbuch (nur Eltern; Kinder werden auf /taschengeld umgeleitet)
    ├── AllowancePage.tsx         # Taschengeld & Sparziele
    └── FamilySettingsPage.tsx    # Eigenes Profil, Mitglieder, Kinder-Profile & Einladungen
```

## 3. Design-System („Warm Nordic Family Hearth“)

Definiert in [`src/index.css`](../../src/index.css):

- **Typografie:** `Fraunces` (Display/Wordmark/Begrüßung) + `Plus Jakarta Sans` (UI, Formulare, Tabellen mit `tabular-nums` für Beträge).
- **Farbsystem:**
  - **Hellmodus:** Alabaster-Leinen (`#FAF8F5`), warme weiße Karten (`#FFFFFF`), Sand-Subtle (`#F3EFE9`), Espresso-Ink (`#1F1D1A`).
  - **Dunkelmodus:** Warmes Anthrazit (`#141311`), erhöhte Carbon-Karten (`#1E1C19`), warmes Cremeweiß (`#F5F2EC`). Bewusst **kein** Violett/Lila auf Dunkel.
  - **Semantik:** Terrakotta (`#D96B43` / `#E8815B`) als Primärakzent, Salbei (`#2F7D5B` / `#4EB285`) für Erfolg/Einnahmen/Online, Honig (`#B87C14` / `#E5AD45`) für Freigaben/Sterne/Warnungen, Ozean (`#2E6F8E` / `#5CA7C9`) für Sparziele/Kontakte, Beere (`#C4453E` / `#E66E67`) für Budgetüberschreitung/Löschen/Eltern-Badge.
- **Gestaltungsprinzipien:** Klare Hierarchie, keine überverschachtelten Karten, keine dekorativen Verlaufstexte oder Gitter-Hintergründe, konsistente Fokus-Ringe und responsive Abstände.

## 4. Technische Besonderheiten & bekannte Hinweise

1. **Firestore Long-Polling (`src/lib/firebase.ts`):**
   - Im Emulator-Modus (`VITE_USE_EMULATORS=true`) ist `experimentalForceLongPolling: true` aktiviert, in Produktion `experimentalAutoDetectLongPolling: true`. Das verhindert Hänger bei WebChannel-Streams hinter HTTP/1.1-Proxys oder eingeschränkten Mobilfunknetzen.
   - Der Emulator-Host wird dynamisch aus `window.location.hostname` (Fallback `localhost`) abgeleitet, sodass Hosting (`localhost:5000`), Auth (`localhost:9099`) und Firestore (`localhost:8080`) denselben Host nutzen.
2. **Firebase CLI Version:**
   - In Umgebungen mit Node 22 läuft `npx -y firebase-tools@13` stabil für Emulatoren; lokal mit Node 24+ funktioniert auch `@latest`.
3. **Verknüpfte `managed_child`-Profile:**
   - Sobald ein verwaltetes Kind seinen Account per Invite übernimmt (`linkedUid != null`), filtert `FamilyContext.activeMembers` das alte `managed_child`-Dokument aus der Anzeige, während `getMemberById` alte Aufgaben-Zuweisungen transparent auf das neue Kinder-Konto auflöst.
4. **Oxlint-Warnungen:**
   - `npm run lint` meldet aktuell 0 Fehler und 19 `react(set-state-in-effect)`-Warnungen (frühe State-Resets in `useEffect` bei leerer `familyId`/`selectedListId`). Funktional unkritisch, aber ein gutes Ziel für ein zukünftiges Refactoring.
