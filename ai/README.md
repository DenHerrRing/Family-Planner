# AI-Handoff & Projektkontext — Family Planner

Dieser Ordner bündelt alle abgestimmten Spezifikationen, Architektur-Entscheidungen, genutzten Skills und Weiterarbeits-Hinweise, damit eine KI nach dem lokalen Auschecken sofort mit vollem Kontext weiterentwickeln kann.

## Ordnerstruktur in `ai/`

```text
ai/
├── README.md                                  # Dieser Überblick & Statusbericht
├── specs/
│   ├── 01-product-spec.md                     # Abgestimmte Produkt- & Design-Spezifikation (MVP + v2-Ideen)
│   ├── 02-firestore-data-model.md             # Firestore-Schema, Security-Rules-Vertrag & Batch-Regeln
│   └── 03-architecture-and-ui.md              # Tech-Stack, Modulstruktur, Design-System & bekannte Hinweise
└── skills/
    ├── README.md                              # Verwendete Skills & Arbeitsweisen während der Entwicklung
    └── firebase-family-planner/
        └── SKILL.md                           # Projekt-spezifischer Skill für nahtlose Weiterentwicklung
```

## Aktueller Umsetzungsstand (MVP vollständig implementiert & verifiziert)

| Bereich | Status | Dateien |
|---|---|---|
| Firebase-Konfiguration & CI/CD | Umgesetzt | `firebase.json`, `.firebaserc`, `firestore.indexes.json`, `.github/workflows/firebase-hosting-deploy.yml` |
| Firestore Security Rules & Tests | Umgesetzt & getestet (6/6) | `firestore.rules`, `tests/firestore.rules.test.ts` |
| Auth (Google + E-Mail/Passwort) & Onboarding | Umgesetzt | `src/contexts/AuthContext.tsx`, `src/pages/AuthPage.tsx`, `src/pages/OnboardingPage.tsx` |
| Multi-Family, Rollen & verwaltete Kinder-Profile | Umgesetzt | `src/contexts/FamilyContext.tsx`, `src/services/familyService.ts`, `src/pages/FamilySettingsPage.tsx` |
| Start-Dashboard („Heute“) | Umgesetzt | `src/pages/DashboardPage.tsx` |
| Echtzeit-Einkaufsliste (Listen, Kategorien, Häufige) | Umgesetzt | `src/pages/ShoppingPage.tsx`, `src/services/shoppingService.ts` |
| Aufgaben & Haushaltsplan (Wiederholung, Bonus, Freigabe) | Umgesetzt | `src/pages/TasksPage.tsx`, `src/services/taskService.ts` |
| Familien-Pinnwand (Notizen, Kontakte, Erinnerungen, Eltern) | Umgesetzt | `src/pages/PinboardPage.tsx`, `src/services/noteService.ts` |
| Haushaltsbuch (nur Eltern, Charts, Budgets, Fixkosten) | Umgesetzt | `src/pages/FinancesPage.tsx`, `src/services/financeService.ts` |
| Taschengeld & Sparziele (pro Kind, Ledger, Rhythmus) | Umgesetzt | `src/pages/AllowancePage.tsx`, `src/services/allowanceService.ts` |
| PWA & Offline-Persistenz + Hell-/Dunkelmodus | Umgesetzt | `public/manifest.webmanifest`, `public/sw.js`, `src/lib/firebase.ts`, `src/contexts/ThemeContext.tsx` |

## Lokaler Schnellstart für Entwicklung & Tests

```bash
npm install
cp .env.example .env.local

# Terminal 1: Firebase Emulatoren (Auth :9099, Firestore :8080, Hosting :5000, UI :4000)
npm run emulators

# Terminal 2: Vite Dev-Server
npm run dev

# Build, Lint & Tests
npm run build
npm run lint
npm test
npx -y firebase-tools@13 emulators:exec --only firestore --project demo-family-planner "npm run test:rules"
```

## Mögliche nächste Ausbaustufen (v2-Backlog)

Diese Punkte waren bewusst nicht Teil des MVP, passen aber nahtlos in die bestehende Architektur:

1. **Gemeinsamer Familienkalender** (Termine, Mitgliedsfarben, Wiederholungen, optional iCal-Export).
2. **Wochen-Essensplan & Rezepte** inkl. 1-Klick-Übernahme der Zutaten in die Einkaufsliste.
3. **Code-Splitting (Vite/React `lazy`)** für `FinancesPage` (Recharts), um die initiale Bundle-Größe (< 500 kB) zu reduzieren.
4. **Oxlint Cleanup:** Die 19 `react(set-state-in-effect)`-Warnungen (rein kosmetische/React-Compiler-Hinweise in `useEffect`-Reset-Zweigen) refaktorieren.
5. **Aufgaben-Bearbeitungsdialog:** Bestehende Aufgaben direkt in `TasksPage.tsx` editierbar machen (`updateTask` existiert bereits in `src/services/taskService.ts`).
6. **Erweiterte E2E-/Komponenten-Tests:** Kinder-Login-Flow per Einladungslink (inkl. Übernahme eines `managed_child`-Profils) automatisiert testen.
