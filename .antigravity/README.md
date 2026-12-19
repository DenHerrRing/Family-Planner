# `.antigravity/` — Antigravity Workspace-Konfiguration (Family Planner)

Dieser Ordner enthält die projekt-spezifische **Antigravity**-Konfiguration (Regeln und Skills) für **Family Planner**, frei von lokalen Secrets oder Tokens und bereit zum Teilen über Git.

## Inhalt

- [`rules/family-planner.md`](rules/family-planner.md) — Verbindliche Projekt- & Architekturregeln (Spark-Plan, Region `europe-west3` Frankfurt, Schema-Synchronität, Rollenmodell).
- [`skills/firebase-family-planner/SKILL.md`](skills/firebase-family-planner/SKILL.md) — Projekt-Skill für Weiterentwicklung, Firestore-Schema-Änderungen und Pflicht-Verifikation.

## Automatische Erkennung in Antigravity

Über [`.agents/skills.json`](../.agents/skills.json) ist `.antigravity/skills` direkt als Workspace-Skill-Quelle registriert, sodass Antigravity beim lokalen Auschecken des Repositories den Projekt-Skill automatisch erkennt. Weitere ausführliche Spezifikationen liegen in [`../ai/specs/`](../ai/specs/).
