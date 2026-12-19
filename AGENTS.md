# AGENTS.md — Leitfaden für KI-Assistenten (Family Planner)

Dieses Repository enthält **Family Planner**, eine digitale Familien-Webapp (PWA) auf Firebase (Spark-Plan).

## Einstiegspunkte

- **Antigravity-Konfiguration:** [`.antigravity/`](.antigravity/README.md) — enthält die Workspace-Regeln ([`.antigravity/rules/family-planner.md`](.antigravity/rules/family-planner.md)) und den Projekt-Skill ([`.antigravity/skills/firebase-family-planner/SKILL.md`](.antigravity/skills/firebase-family-planner/SKILL.md)), automatisch registriert über [`.agents/skills.json`](.agents/skills.json).
- **Projekt-Kontext & Handoff:** [`ai/README.md`](ai/README.md)
- **Abgestimmte Spezifikationen:**
  - [`ai/specs/01-product-spec.md`](ai/specs/01-product-spec.md) — Produktumfang, Rollenmodell, Design-Entscheidungen & Roadmap
  - [`ai/specs/02-firestore-data-model.md`](ai/specs/02-firestore-data-model.md) — Exaktes Firestore-Schema, Security-Rules-Vertrag & Batch-Invarianten
  - [`ai/specs/03-architecture-and-ui.md`](ai/specs/03-architecture-and-ui.md) — Frontend-Architektur, Design-System, bekannte Besonderheiten
- **Projekt-Skills & Workflows:** [`ai/skills/README.md`](ai/skills/README.md) und [`ai/skills/firebase-family-planner/SKILL.md`](ai/skills/firebase-family-planner/SKILL.md)

## Verbindliche Projektregeln

1. **Firebase Spark-Plan (kostenlos) beibehalten:** Keine Cloud Functions, kein Cloud Storage und kein Firebase App Hosting einführen, sofern der Nutzer nicht ausdrücklich ein Upgrade auf den Blaze-Plan wünscht.
2. **Region fest auf `europe-west3` (Frankfurt):** Alle regionalen Firebase-/Google-Cloud-Ressourcen (insbesondere Cloud Firestore und ggf. künftige Dienste) sollen immer in **`europe-west3` (Frankfurt)** betrieben werden.
3. **Strenge Firestore-Validierung beachten:** Alle Regeln in `firestore.rules` nutzen `hasExactFields(...)`. Bei jeder Schema-Änderung müssen TypeScript-Typen (`src/types/models.ts`), Services (`src/services/*`), `firestore.rules` und `tests/firestore.rules.test.ts` gemeinsam aktualisiert werden.
4. **Rollen- & Mandantentrennung wahren:** Kinder (`role == 'child'`) dürfen niemals `parentNotes`, `financeTransactions`, `financeBudgets`, `financeRecurring` oder fremde `allowanceAccounts` lesen oder Bonus-Aufgaben selbst auf `done` setzen.
5. **Sprache & Währung:** UI-Texte auf Deutsch (`de-DE`), Beträge intern immer als Ganzzahl in Euro-Cent (`amountCents`, `balanceCents`, `rewardCents`).
6. **Verifikation vor Abschluss:**
   - `npm run build` (`tsc -b && vite build`)
   - `npm run lint`
   - `npm test`
   - `npx -y firebase-tools@13 emulators:exec --only firestore --project demo-family-planner "npm run test:rules"`
