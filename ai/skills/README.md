# Genutzte Skills & KI-Arbeitsweisen

Bei der Konzeption und Umsetzung von **Family Planner** wurden folgende spezialisierte Skills/Workflows angewendet — inklusive der projektspezifischen Regeln, die bei zukünftigen Änderungen weiter eingehalten werden sollten:

1. **Strukturierte Anforderungsklärung (`/grill-me`):**
   - Vollständiger Design-Baum Schritt für Schritt geklärt und in [`../specs/01-product-spec.md`](../specs/01-product-spec.md) dokumentiert.
2. **`web-app-development`:**
   - Funktionsgetriebenes Design, harmonisches warmes Farb- und Typografie-System (`Fraunces` + `Plus Jakarta Sans`), konsequenter Hell-/Dunkelmodus, Verzicht auf typische AI-Design-Klischees, semantisches HTML und saubere Test-IDs.
3. **`firebase-hosting-basics`:**
   - Klassisches Firebase Hosting für SPAs (`public: "dist"`, `rewrites: ** -> /index.html`, `cleanUrls: true`, Cache-Header für `/assets/**` und `no-cache` für `/sw.js` & `/manifest.webmanifest`), GitHub-Actions-Deployment.
4. **`firebase-auth-basics`:**
   - Google Sign-In + E-Mail/Passwort, Profil-Synchronisation in `users/{uid}`, Auth-Emulator-Integration.
5. **`firebase-firestore` & `firestore-rules-creation` (via `firestore-rules-author`):**
   - Multi-Tenant-Schema unter `/families/{familyId}/...`, Offline-Persistenz (`persistentLocalCache`), dedizierte Collections zur Query-Sicherheit (`notes` vs. `parentNotes`), strikte `hasExactFields`-Validatoren, atomare Batch-Regeln (`existsAfter`/`getAfter`) und automatisierte Rules-Unit-Tests (`@firebase/rules-unit-testing`).

## Projekt-eigener Skill für die Weiterentwicklung

Unter [`firebase-family-planner/SKILL.md`](firebase-family-planner/SKILL.md) liegt ein kompakter, eigenständiger Skill für dieses Repository. Er kann direkt in andere KI-Tools (z. B. Antigravity, Claude Code, Cursor) übernommen oder als Arbeitsanweisung gelesen werden.
