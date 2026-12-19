---
name: firebase-family-planner
description: Projekt-Skill für die Weiterentwicklung der Family-Planner Firebase-Webapp (React 19, Vite, TypeScript, Tailwind v4, Firestore Spark-Plan, strikte Security Rules). Vor jeder Feature-Erweiterung, Schema-Änderung oder Fehlerbehebung im Family-Planner-Repository laden.
---

# Family Planner — Entwicklungs-Skill

## 1. Vor dem Ändern von Code

1. Lies bei neuen Features oder Datenmodell-Änderungen zuerst:
   - `ai/specs/01-product-spec.md`
   - `ai/specs/02-firestore-data-model.md`
   - `ai/specs/03-architecture-and-ui.md`
2. Prüfe die **Spark-Plan- & Regions-Grenzen**:
   - **Region:** Alle regionalen Firebase-/GCP-Ressourcen (Cloud Firestore usw.) laufen verbindlich in **`europe-west3` (Frankfurt)**.
   - Nutze ausschließlich **Firebase Auth**, **Cloud Firestore** und **klassisches Firebase Hosting**.
   - Führe keine Cloud Functions, keinen Cloud Storage und kein App Hosting ohne ausdrückliche Freigabe des Nutzers ein.

## 2. Regeln für Firestore-Schema-Änderungen

Wenn ein Dokumentfeld hinzugefügt, umbenannt oder eine neue Collection ergänzt wird, **müssen immer alle 4 Stellen konsistent geändert werden**:

1. **TypeScript-Modelle:** `src/types/models.ts`
2. **Service-Schicht:** `src/services/*.ts` (immer alle Schema-Felder explizit setzen — optionale Felder als `null`, niemals weglassen!)
3. **Security Rules:** `firestore.rules` (alle Validatoren nutzen `hasExactFields(...)`, Typ-, Längen- und Bereichsgrenzen sowie Rollenprüfung `isFamilyParent` / `isFamilyChild` / `isFamilyMember`).
   - Sensible Daten nur für Eltern gehören immer in eine eigene Collection (wie `parentNotes`, `finance*`), niemals nur über ein Flag in einer Kinder-lesbaren Collection!
   - Geldbeträge immer als Ganzzahl in Euro-Cent (`*Cents`) speichern.
4. **Rules-Tests:** `tests/firestore.rules.test.ts` um Positiv- und Negativtests (inkl. Rollen- & Outsider-Schutz) erweitern.

## 3. UI- & Design-Konventionen

- Alle sichtbaren Texte, Fehler- und Erfolgsmeldungen auf **Deutsch** (`de-DE`, Währung `€`, deutsches Datumsformat via `src/lib/format.ts`).
- Bestehende Design-Tokens und Utility-Klassen aus `src/index.css` verwenden (`surface-card`, `surface-subtle`, `input-field`, `btn-primary`, `btn-secondary`, `btn-ghost`, `tabular-nums`).
- Immer **Hell- und Dunkelmodus** mitdenken (`bg-canvas`, `bg-surface`, `bg-subtle`, `text-ink`, `text-muted`, `border-line`).
- Mobile-First testen: Alle neuen Ansichten müssen sowohl mit Bottom-Nav (`< 1024px`) als auch Desktop-Sidebar (`>= 1024px`) ohne horizontales Überlaufen funktionieren.

## 4. Pflicht-Verifikation nach Änderungen

Führe vor jedem Commit aus:

```bash
npm run build
npm run lint
npm test
npx -y firebase-tools@13 emulators:exec --only firestore --project demo-family-planner "npm run test:rules"
```

Für manuelle oder automatisierte End-to-End-Prüfungen im Browser:

```bash
npm run emulators   # Auth :9099, Firestore :8080, Hosting :5000 (serviert dist/)
```

Hinweis: `.env.local` mit `VITE_USE_EMULATORS=true` nutzen; `src/lib/firebase.ts` aktiviert im Emulator-Modus automatisch `experimentalForceLongPolling: true`.
