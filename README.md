# Family Planner

Digitale Familienorganisation als installierbare Webapp (PWA) auf **Firebase** — vollständig lauffähig im kostenlosen **Firebase Spark-Plan** (Auth, Cloud Firestore & Hosting, ohne Cloud Functions oder Cloud Storage).

## Funktionen

- **Multi-Family & Rollenmodell:** Mehrere unabhängige Familien mit Einladungscode/-link. Drei Mitgliedstypen: **Elternteil (Admin)**, **Kind mit eigenem Login** und **verwaltetes Kinder-Profil (ohne Account, später per Einladung verknüpfbar)**.
- **Echtzeit-Einkaufsliste:** Mehrere Listen (Supermarkt, Drogerie, Baumarkt, eigene), Kategorien, Mengen/Einheiten, häufige Artikel per 1-Klick und Firestore Offline-Modus für den Supermarkt.
- **Aufgaben & Haushaltsplan:** Zuweisung, Fälligkeit, Wiederholungen (täglich/wöchentlich/monatlich) sowie optionale **Taschengeld-Boni & Sterne** mit Eltern-Freigabe und atomarer Gutschrift.
- **Familien-Pinnwand:** Strukturierte Karten (Notiz, wichtiger Kontakt mit `tel:`-Link, Erinnerung), Anpinnen, Farbakzente und geschützter **„Nur für Eltern“**-Bereich.
- **Haushaltsbuch (nur Eltern):** Einnahmen & Ausgaben in €, Kategorien-Diagramm, Monatsbudgets mit Fortschrittsbalken und wiederkehrende Fixkosten-Vorlagen.
- **Taschengeld & Sparziele:** Virtuelle Spardose pro Kind, Buchungsverlauf, regelmäßiges Taschengeld (wöchentlich/monatlich) und individuelle Sparziele. Kinder sehen ausschließlich ihr eigenes Konto.
- **PWA & Theme:** Mobile-First-Navigation + Desktop-Sidebar, umschaltbarer Hell-/Dunkelmodus, Offline-Persistenz.

## Spezifikationen & Weiterarbeit mit KI

Alle abgestimmten Spezifikationen, das Firestore-Datenmodell, Architektur-Hinweise und projekt-spezifische Skills liegen im Ordner [`ai/`](ai/README.md) (mit Einstiegspunkt in [`AGENTS.md`](AGENTS.md)).

---

## Lokale Entwicklung (mit Firebase Emulatoren)

Voraussetzungen: Node.js 22+, Java (für den lokalen Firestore Emulator).

```bash
npm install
cp .env.example .env.local
```

1. **Firebase Emulatoren starten** (Auth auf `:9099`, Firestore auf `:8080`, UI auf `:4000`):
   ```bash
   npm run emulators
   ```
2. **Entwicklungsserver starten** (in einem zweiten Terminal):
   ```bash
   npm run dev
   ```
3. Im Browser öffnen und mit einer beliebigen E-Mail-Adresse registrieren. Auf der Willkommensseite kannst du **„Mit realistischen Beispieldaten starten“** aktiviert lassen, um alle Module direkt mit Testdaten zu erkunden.

## Tests

- **Unit-Tests:**
  ```bash
  npm test
  ```
- **Firestore Security Rules Tests** (erfordert laufenden Firestore Emulator oder `firebase emulators:exec`):
  ```bash
  npx -y firebase-tools@latest emulators:exec --only firestore --project demo-family-planner "npm run test:rules"
  ```

---

## Eigenes Firebase-Projekt verbinden & deployen

1. Lege in der [Firebase Console](https://console.firebase.google.com/) ein Projekt im **Spark-Plan** an.
2. Aktiviere dort:
   - **Authentication** → Anmeldemethoden: **E-Mail/Passwort** und **Google** aktivieren.
   - **Cloud Firestore** → Datenbank erstellen (Region: **`europe-west3` / Frankfurt**).
   - **Hosting** → Einrichten.
3. Registriere eine Web-App im Firebase-Projekt und kopiere die Konfigurationswerte in `.env.local` (mit `VITE_USE_EMULATORS=false`).
4. Trage deine Projekt-ID in `.firebaserc` ein:
   ```json
   {
     "projects": {
       "default": "deine-firebase-projekt-id"
     }
   }
   ```
5. Deploye Hosting, Firestore Security Rules und Indizes:
   ```bash
   npm run build
   npx -y firebase-tools@latest deploy --only hosting,firestore
   ```

### Automatisches Deployment über GitHub Actions

Der Workflow [`.github/workflows/firebase-hosting-deploy.yml`](.github/workflows/firebase-hosting-deploy.yml) baut und deployt automatisch bei jedem Push auf `main`. Hinterlege dazu in deinem GitHub-Repository unter **Settings → Secrets and variables → Actions** folgende Secrets:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `FIREBASE_SERVICE_ACCOUNT` (JSON-Schlüssel eines Firebase Hosting Service Accounts)
