---
description: Verbindliche Projektregeln für Family Planner (Firebase Spark-Plan, europe-west3 Frankfurt, Firestore Rules & Deutsch).
---

# Family Planner — Antigravity Workspace Rules

1. **Firebase-Umfang (Blaze-Plan für FCM Push):** Firebase Auth, Cloud Firestore, klassisches Firebase Hosting, Firebase Cloud Messaging (FCM) und Cloud Functions v2 (`functions/`, explizit freigegeben für Android-PWA Push-Benachrichtigungen). Kein Cloud Storage und kein App Hosting ohne ausdrückliche Zustimmung.
2. **Region fest auf `europe-west3` (Frankfurt):** Alle regionalen Firebase-/Google-Cloud-Ressourcen (Cloud Firestore, Cloud Functions v2, Cloud Scheduler) laufen verbindlich in `europe-west3` (Frankfurt).
3. **Strenge Schema-Synchronität (`hasExactFields`):** Jede Änderung an Firestore-Dokumentfeldern muss gemeinsam aktualisiert werden in:
   - `src/types/models.ts`
   - `src/services/*.ts` (optionale Felder explizit als `null` schreiben, niemals weglassen)
   - `firestore.rules`
   - `tests/firestore.rules.test.ts`
   - `ai/specs/02-firestore-data-model.md`
4. **Rollen- & Mandantentrennung:** Kinder (`role == 'child'`) dürfen niemals `parentNotes`, `financeTransactions`, `financeBudgets`, `financeRecurring` oder fremde `allowanceAccounts` lesen oder Bonus-Aufgaben selbst auf `done` setzen. Push-Benachrichtigungen zu `parentNotes` gehen strikt nur an Eltern.
5. **Monatshistorie im Haushaltsbuch:** `financeBudgets/{YYYY-MM}` speichert je Monat einen unabhängigen Snapshot (`entries` + `limitsByCategory`); Bearbeiten oder Löschen in einem Monat darf niemals frühere Monate verändern.
6. **Sprache, Währung & UI-Konsistenz:** Alle UI-Texte auf Deutsch (`de-DE`), Geldbeträge intern immer als Ganzzahl in Euro-Cent (`*Cents`). Primäre Aktions-, Seitenheader- und Formular-Speichern-Buttons sind immer **rechtsbündig** (`justify-end` / `self-end sm:self-auto`); Speichern-Buttons in Karten-Formularen stehen immer rechtsbündig am unteren Kartenende (`border-t border-line pt-4`).
7. **Verifikation vor Push auf `main`:**
   - `npm run build`
   - `npm run lint`
   - `npm test`
   - `npm --prefix functions run build && node --test functions/lib/helpers.test.js`
   - `npx -y firebase-tools@13 emulators:exec --only firestore --project demo-family-planner "npm run test:rules"`
