# 02 — Firestore-Datenmodell & Security-Rules-Vertrag

Dieses Dokument beschreibt das verbindliche Schema in Cloud Firestore und die Sicherheitsinvarianten aus [`firestore.rules`](../../firestore.rules).

> **Wichtige Grundregel:** Alle `create`- und `update`-Regeln in `firestore.rules` prüfen `hasExactFields(...)` (sowohl `hasOnly` als auch `hasAll`). **Kein Feld darf beim Schreiben weggelassen werden** — optionale Felder müssen explizit als `null` geschrieben werden.

---

## 1. Collection-Übersicht & Zugriffsmatrix

| Pfad | Lesen | Schreiben | Besonderheiten |
|---|---|---|---|
| `users/{uid}` | Nur Owner (`get`), `list: false` | Nur Owner (`create`, `update`), `delete: false` | `uid`, `createdAt` unveränderlich; `familyIds` max. 10 Einträge |
| `invites/{code}` | `get`: jeder Eingeloggte; `list`: nur `parent` mit `where('familyId', '==', fid)` | `create`/`delete`: `parent`; `update`: `parent` ODER atomare Einlösung (`usedCount + 1`) | Einlösung prüft `existsAfter`/`getAfter` auf `members/{uid}` |
| `families/{familyId}` | `get`: `parent` & `child`; `list: false` | `create`: Gründer im Batch mit `members/{uid}`; `update`/`delete`: `parent` | `currency` ist fest `'EUR'` |
| `families/{familyId}/members/{memberId}` | `parent` & `child` | `create`: Gründer-Batch / `parent` für `managed_child` / Invite-Batch; `update`: `parent`, eigenes Profil oder Claim-Batch; `delete`: `parent` (nicht sich selbst) | `memberId == uid` für Accounts; `mc_*` für `managed_child` |
| `families/{familyId}/shoppingLists/{listId}` | `parent` & `child` | `create`/`update`: `parent` & `child`; `delete`: nur `parent` | Standardlisten werden erst im 2. Batch nach Familiengründung angelegt |
| `.../shoppingLists/{listId}/items/{itemId}` | `parent` & `child` | `parent` & `child` | `quantity > 0 && <= 9999` |
| `families/{familyId}/frequentItems/{itemId}` | `parent` & `child` | `parent` & `child` | `useCount >= 1` |
| `families/{familyId}/tasks/{taskId}` | `parent` & `child` | `parent`: voll; `child`: nur 0-Bonus-Tasks anlegen & eingeschränkte Status-Transitions | Kind darf Bonus-/Freigabe-Tasks nur `open <-> pending_approval` schalten (mit `completedAt: serverTimestamp()`), niemals `done`! |
| `families/{familyId}/notes/{noteId}` | `parent` & `child` | `create`: alle; `update`/`delete`: `parent` oder Autor (`createdBy`) | Allgemeine Familien-Pinnwand |
| `families/{familyId}/parentNotes/{noteId}` | **Nur `parent`** | **Nur `parent`** | Strikte Trennung verhindert Query-Leaks an Kinder |
| `families/{familyId}/financeTransactions/{txId}` | **Nur `parent`** | **Nur `parent`** | `amountCents` int `1..100000000`, `monthKey` = `YYYY-MM` |
| `families/{familyId}/financeBudgets/{monthKey}` | **Nur `parent`** | **Nur `parent`** | Dokument-ID == `monthKey` (`YYYY-MM`); speichert eigenständigen Monats-Snapshot `entries` (inkl. editier-/löschbarer Standard- & eigener Kategorien) + `limitsByCategory` |
| `families/{familyId}/financeRecurring/{templateId}` | **Nur `parent`** | **Nur `parent`** | `dayOfMonth` `1..31`, `lastAppliedMonth` (`YYYY-MM` oder `null`) |
| `families/{familyId}/allowanceAccounts/{accountId}` | `parent`: alle; `child`: nur `ownerUid == auth.uid` | `parent`: voll; `child`: nur Initialisierung/Claim im Invite-Batch | Finanzdaten bewusst getrennt von `members/{memberId}`, damit Geschwister keine fremden Stände sehen |
| `.../allowanceAccounts/{accountId}/transactions/{txId}` | `parent` oder Kontoinhaber (`child`) | `create`/`delete`: **nur `parent`**; **`update: false`** | Unveränderliches Buchungsjournal (Ledger) |
| `.../allowanceAccounts/{accountId}/goals/{goalId}` | `parent` oder Kontoinhaber (`child`) | `parent` oder Kontoinhaber (`child`) | Kinder dürfen eigene Sparziele erstellen, abhaken und löschen |

---

## 2. Kritische Atomare Batch- & Transaktions-Regeln

### A. Neue Familie gründen (`createFamily` in `src/services/familyService.ts`)
1. **Batch 1 (atomar erforderlich):**
   - `families/{familyId}` anlegen (`createdBy: uid`, `currency: 'EUR'`).
   - `families/{familyId}/members/{uid}` anlegen (`role: 'parent'`, `uid`, `allowanceAccountId: null`, `linkedUid: null`, `inviteCode: null`).
   - `users/{uid}` aktualisieren (`activeFamilyId`, `familyIds: arrayUnion(familyId)`) — falls das User-Dokument noch nicht existiert, per `batch.set(...)` vollständig anlegen.
2. **Batch 2 (erst nach Commit von Batch 1):**
   - Standard-Einkaufslisten (`shoppingLists`) anlegen (Subcollection-Regeln prüfen `exists(members/{uid})` auf Pre-Batch-Zustand).
3. **Batch 3 (optional bei `seedDemoData: true`):**
   - Beispiel-Kinder (`managed_child`), Taschengeld-Konten, Buchungen, Sparziele, Einkaufsartikel, Aufgaben, Notizen und Haushaltsbuch anlegen.

### B. Beitritt per Einladungscode (`joinFamilyByInvite` in `src/services/familyService.ts`)
Muss in **einem einzigen `writeBatch`** erfolgen:
1. `invites/{code}`: ausschließlich `usedCount: increment(1)`.
2. `families/{familyId}/members/{uid}`: `role == invite.role`, `inviteCode == code`, `allowanceAccountId == (targetMemberId ?? uid)` bei Kind bzw. `null` bei Elternteil.
3. Falls `invite.role == 'child'`:
   - **Ohne `targetMemberId`:** `allowanceAccounts/{uid}` mit Null-Startwerten (`balanceCents: 0`, `starsBalance: 0`, `regularAmountCents: 0`, `regularFrequency: 'none'`, `lastRegularPeriodKey: null`) anlegen.
   - **Mit `targetMemberId` (Übernahme eines `managed_child`):** `members/{targetMemberId}` (`linkedUid: uid`, `updatedAt`) **und** `allowanceAccounts/{targetMemberId}` (`ownerUid: uid`, `updatedAt`) im selben Batch aktualisieren.
4. `users/{uid}`: `activeFamilyId` und `familyIds` aktualisieren (oder vollständig erstellen).

### C. Aufgabe durch Kind zur Freigabe melden (`submitTaskByChild` in `src/services/taskService.ts`)
- Bei `requiresApproval || rewardCents > 0 || rewardStars > 0`:
  - `open` → `pending_approval`: muss exakt `{ status: 'pending_approval', completedBy: childUid, completedAt: serverTimestamp(), updatedAt: serverTimestamp() }` setzen (`completedAt` muss ein Timestamp sein!).
  - `pending_approval` → `open`: `{ status: 'open', completedBy: null, completedAt: null, updatedAt: serverTimestamp() }`.

### D. Eltern-Freigabe mit Bonus & Wiederholung (`approveOrCompleteTaskByParent`)
- Läuft in `runTransaction`:
  - Prüft, dass die Aufgabe noch nicht `done` ist (Schutz gegen Doppelgutschrift).
  - Setzt Aufgabe auf `done` (`approvedBy: parentUid`).
  - Erhöht `balanceCents` und `starsBalance` auf `allowanceAccounts/{allowanceAccountId}` per `increment(...)`.
  - Schreibt unveränderlichen Eintrag `type: 'task_bonus'` in `transactions`.
  - Legt bei `recurrence !== 'none'` die nächste Instanz mit berechnetem `dueDate` an.

---

## 3. Erforderliche Firestore-Indizes (`firestore.indexes.json`)

- `tasks`: `(status ASC, dueDate ASC)`
- `financeTransactions`: `(monthKey ASC, date DESC)`
- `invites`: `(familyId ASC, createdAt DESC)`

---

## 4. Security-Rules-Testsuite

Die Datei [`tests/firestore.rules.test.ts`](../../tests/firestore.rules.test.ts) verifiziert gegen den Firestore-Emulator:
1. Atomare Familiengründung (Gründer + Parent-Mitglied).
2. Ausschluss fremder Nutzer (Outsider).
3. Schutz von `parentNotes` und `financeTransactions` vor Kindern.
4. Geschwister-Isolation bei `allowanceAccounts` & Schutz gegen Selbst-Gutschrift.
5. Kinder-Workflow bei Bonus-Aufgaben (`pending_approval` erlaubt, direktes `done` geblockt).
6. Atomare Invite-Einlösung & Blockade von Privilege Escalation (`child`-Invite → `parent`-Rolle).
