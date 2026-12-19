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

## 3. Design-System („Scandi Botanical Home“)

Definiert in [`src/index.css`](../../src/index.css):

- **Typografie:** `Outfit` (Display/Wordmark/Überschriften, moderne geometrische Sans-Serif ohne Serifen) + `Plus Jakarta Sans` (UI, Formulare, Tabellen mit `tabular-nums` für Beträge).
- **Farbsystem:**
  - **Hellmodus:** Luftiges Scandi-Weiß (`#F5F8F6`), reinweiße weich abgerundete Karten (`#FFFFFF`, `border-radius: 1.25rem`), sanfte Nebelflächen (`#EDF3EF`), tiefes Tannen-Anthrazit (`#14221D`).
  - **Cozy Dunkelmodus:** Ruhiges Tannen-Schiefer (`#0F1513`), erhöhte Karten (`#161F1C`), sanfte Kontrastflächen (`#1F2B27`), klares Hellweiß (`#EFF5F2`) und hellgrauer Sekundärtext (`#98ADA4`).
  - **Semantik:** Eukalyptus-Grün (`#2D8A68` / `#3FB98C`) als Primärakzent, Salbei-Grün (`#25855A` / `#44C48E`) für Erfolg/Im-Budget/Online, Sonnengelb (`#D98218` / `#F2B146`) für Freigaben/Sterne/Warnungen, Himmelblau (`#1D8CC4` / `#4AB4E8`) für Sparziele/Kontakte, Korall-Beere (`#E05263` / `#F06D7D`) für Budgetüberschreitung/Löschen/Eltern-Badge.
- **Gestaltungsprinzipien:** Modern & familiär, freundliche runde Karten, kompakte Familien-Mitglieder-Avatare in der Desktop-Sidebar, rechtsbündige Primär- und Speicher-Buttons, konsistente Fokus-Ringe und responsive 1-Spalten-Grids (`grid-cols-1`) auf Mobilgeräten.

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
