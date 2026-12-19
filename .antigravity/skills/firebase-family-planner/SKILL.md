---
name: firebase-family-planner
description: >-
  Projekt-Skill für die Weiterentwicklung der Family-Planner Firebase-Webapp
  (React 19, Vite, TypeScript, Tailwind v4, Firestore Spark-Plan in europe-west3,
  strikte Security Rules). Vor jeder Feature-Erweiterung, Schema-Änderung oder
  Fehlerbehebung im Family-Planner-Repository aktivieren.
---

# Family Planner — Entwicklungs-Skill

## 1. Kontext laden

Lies vor größeren Änderungen die Spezifikationen in:
- [`ai/specs/01-product-spec.md`](../../../ai/specs/01-product-spec.md)
- [`ai/specs/02-firestore-data-model.md`](../../../ai/specs/02-firestore-data-model.md)
- [`ai/specs/03-architecture-and-ui.md`](../../../ai/specs/03-architecture-and-ui.md)

## 2. Rahmenbedingungen

- **Region:** Verbindlich `europe-west3` (Frankfurt) für alle regionalen Firebase-/GCP-Ressourcen.
- **Plan:** Kostenloser Firebase Spark-Plan (Auth, Cloud Firestore, klassisches Hosting).
- **Deployment:** Jeder Push auf `main` triggert `.github/workflows/firebase-hosting-deploy.yml` (Tests, Build, Deploy von Hosting, `firestore.rules` und `firestore.indexes.json`).

## 3. Vorgehen bei Firestore-Schema-Änderungen

1. Interface in `src/types/models.ts` anpassen.
2. Service-Schicht in `src/services/*.ts` anpassen (alle Felder explizit schreiben, `null` statt Auslassen).
3. `firestore.rules` aktualisieren (bei verfügbarem `firestore-rules-author`-Subagenten an diesen delegieren; `hasExactFields` & CEL-Limit <= 1.000 Expressions beachten).
4. Positiv- und Negativtests in `tests/firestore.rules.test.ts` ergänzen.
5. `ai/specs/02-firestore-data-model.md` nachziehen.

## 4. UI- & Design-Standards

- Deutsche Texte (`de-DE`), Euro-Formatierung über `src/lib/format.ts` (`tabular-nums`).
- Design-Tokens aus `src/index.css` für Hell- und Dunkelmodus nutzen.
- Aktions-, Header- und Formular-Speichern-Buttons immer rechtsbündig ausrichten (`justify-end` / `self-end sm:self-auto`); Speichern-Buttons in Karten-Formularen am unteren Kartenende (`border-t border-line pt-4`).
- Modals ausschließlich über `src/components/ui/Modal.tsx` (React Portal mit Viewport-Safe-Area-Padding).

## 5. Pflicht-Verifikation vor jedem Commit

```bash
npm run build
npm run lint
npm test
npx -y firebase-tools@13 emulators:exec --only firestore --project demo-family-planner "npm run test:rules"
```
