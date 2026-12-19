# 01 — Produkt- & Design-Spezifikation (Family Planner)

Dieses Dokument hält alle im Design-Interview (`/grill-me`) getroffenen Produktentscheidungen fest.

## 1. Produktziel & Rahmenbedingungen

- **Produkt:** **Family Planner** — digitale Familienorganisation als moderne, installierbare Webapp (PWA).
- **Plattform & Kostenmodell:** Läuft auf **Firebase** (Region fest: **`europe-west3` / Frankfurt**) und ist vollständig im kostenlosen **Spark-Plan** betreibbar (Firebase Auth, Cloud Firestore, klassisches Firebase Hosting).
  - Kein Cloud Storage (Pinnwand bleibt bewusst text-/strukturdatenbasiert).
  - Keine Cloud Functions (Wiederholungen, Fixkosten und regelmäßiges Taschengeld werden über clientseitige, idempotente Transaktionen/Batches und Sicherheitsregeln gelöst).
- **Mandantenmodell:** **Multi-Family** mit Einladungs-Code und Einladungslink (`/login?invite=CODE`). Ein Nutzer kann Mitglied in mehreren Familien sein und zwischen ihnen wechseln.
- **Sprache & Lokalisierung:** Deutsch (`de-DE`), Währung Euro (`€`), deutsches Datumsformat (`TT.MM.JJJJ`).
- **Geräte & Offline-Fähigkeit:**
  - Mobile-First Responsive Layout (feste Bottom-Navigation mobil) + Desktop-Sidebar.
  - Installierbare PWA (`manifest.webmanifest`, Service Worker für App-Shell-Caching).
  - Cloud Firestore Offline-Persistenz (`persistentLocalCache` + Multi-Tab), insbesondere für das Abhaken auf der Einkaufsliste im Supermarkt ohne Netzempfang.

---

## 2. Authentifizierung & Rollenmodell

- **Anmeldeverfahren (Firebase Auth):**
  - Google-Login (`GoogleAuthProvider`)
  - E-Mail & Passwort (inkl. Registrierung und Passwort-Zurücksetzen)
- **Drei Mitgliedstypen pro Familie:**
  1. **Elternteil (`parent`, Admin):**
     - Vollzugriff auf alle Module (inkl. Haushaltsbuch, „Nur Eltern“-Pinnwand, alle Taschengeld-Konten).
     - Kann Familiennamen ändern, Mitglieder entfernen, Einladungen erstellen/deaktivieren, verwaltete Kinder-Profile anlegen und Aufgaben mit Bonus freigeben.
  2. **Kind mit eigenem Login (`child`):**
     - Zugriff auf Dashboard, Einkaufsliste, allgemeine Pinnwand-Karten (`notes`), Aufgaben und **ausschließlich das eigene Taschengeld-Konto** (inkl. eigener Sparziele).
     - Kein Zugriff auf das Eltern-Haushaltsbuch (`finance*`), `parentNotes` oder Taschengeld-Konten von Geschwistern.
     - Kann Bonus-/Freigabe-Aufgaben nur auf `pending_approval` setzen, niemals selbst auf `done`.
  3. **Verwaltetes Kinder-Profil (`managed_child`, ohne eigenen Account):**
     - Für jüngere Kinder ohne E-Mail/Login.
     - Besitzt Name, Farbe, Emoji, Aufgaben-Zuweisbarkeit, eigenes Taschengeld-Konto & Sparziele.
     - Kann später über einen zielgerichteten Einladungscode (`targetMemberId`) nahtlos mit einem echten Kinder-Login verknüpft werden, ohne Buchungsverlauf oder Sparziele zu verlieren.

---

## 3. Kernmodule (MVP-Umfang)

### 3.1 Start-Dashboard („Heute“)
- Persönliche Begrüßung mit aktuellem Datum und Familienname.
- Kennzahlen-Karten: offene Einkäufe (Hauptliste), offene Aufgaben + Freigabe-Zähler, angepinnte Pinnwand-Karten, sowie rollenabhängig aktuelle Monatsbilanz (Eltern) oder eigenes Taschengeld & Sterne (Kind).
- Direkte **Eltern-Freigabe-Warteschlange** mit 1-Klick-Button („Freigeben & gutschreiben“).
- Für Kinder: Fortschrittsbalken für das nächste aktive Sparziel.
- Vorschau der nächsten Aufgaben und angepinnten Pinnwand-Karten.

### 3.2 Echtzeit-Einkaufsliste
- Mehrere Listen (Standard-Vorlagen bei Familiengründung: *Supermarkt*, *Drogerie*, *Baumarkt*; eigene Listen mit Emoji anlegbar; Löschen ganzer Listen nur für Eltern).
- Artikel mit Name, Menge, Einheit (`Stk.`, `Packung`, `g`, `kg`, `ml`, `l`, `Bund`, `Dose`, `Flasche`) und Kategorie (9 vordefinierte Kategorien mit Emoji).
- Gruppierung offener Artikel nach Kategorie; abgehakte Artikel wandern in einen separaten Bereich unten und können gebündelt aufgeräumt werden.
- Automatisch gepflegte **häufige Artikel** (`frequentItems`) für schnelles 1-Klick-Wiederhinzufügen.

### 3.3 Aufgaben & Haushaltsplan
- Felder: Titel, Beschreibung, Zuständigkeit (einzelnes Mitglied inkl. verwalteter Kinder oder „Alle“), Fälligkeitsdatum, Wiederholung (`none`, `daily`, `weekly`, `monthly`), optionaler **Taschengeld-Bonus (€)** und **Sterne (⭐)**, Flag `requiresApproval`.
- Filter nach Status (`Offen`, `Freigabe`, `Erledigt`) und Person (`Alle`, `Meine`, einzelnes Mitglied).
- **Workflow bei Bonus/Freigabe:**
  1. Kind meldet Aufgabe als erledigt → Status `pending_approval`.
  2. Elternteil prüft und klickt **Freigeben** (oder **Zurück**).
  3. Bei Freigabe werden in einer **atomaren Firestore-Transaktion**:
     - die Aufgabe auf `done` gesetzt,
     - der €-Bonus und die Sterne dem Taschengeld-Konto des Kindes gutgeschrieben,
     - ein unveränderlicher Buchungseintrag (`type: 'task_bonus'`) im Verlauf angelegt,
     - und bei wiederkehrenden Aufgaben direkt die nächste Fälligkeit erzeugt.

### 3.4 Familien-Pinnwand / Notizen
- Drei strukturierte Kartentypen: **Notiz**, **Wichtiger Kontakt** (inkl. klickbarer `tel:`-Telefonnummer und Adresse) und **Erinnerung** (mit Datum).
- Anpinnen (erscheint oben und auf dem Dashboard), 5 warme Kartenfarben.
- Sichtbarkeit: **Familie** (`notes`) vs. **Nur für Eltern** (`parentNotes`, strikt per Security Rules getrennt).
- Reiner Text/Strukturdaten ohne Datei-Uploads.

### 3.5 Haushaltsbuch (budgetgetrieben) & Taschengeld
- **Haushaltsbuch (streng nur für Eltern — konsequent budgetgetrieben):**
  - Fokus auf **Monatsbudgets definieren & Ausgaben dagegen tracken** (keine Einnahmenverwaltung): Man sieht sofort, ob man im Budget liegt oder darüber.
  - Monats-KPIs (**Monatsbudget**, **Ausgaben**, **Noch verfügbar / Über Budget**) + Gesamtbudget-Fortschrittsbalken und Status-Karten je Budget (mit 1-Klick-„+ Ausgabe“ direkt auf das jeweilige Budget).
  - **Monatsbudgets pro Monat (`YYYY-MM`):** Eigenständige Snapshots pro Monat — alle Budgets (inkl. Standard-Kategorien) sind pro Monat frei anleg-, bearbeit- und löschbar, ohne frühere Monate zu verändern; 1-Klick-Übernahme aus dem Vormonat.
  - **Fixkosten-Vorlagen** (monatliche feste Ausgaben wie Miete, Kita, Internet) mit idempotenter 1-Klick-Übernahme pro Monat (`rec_{templateId}_{monthKey}`).
  - Ausgaben-Diagramm (Recharts) & nach Budget filterbare Ausgabenliste.
- **Taschengeld-Konten (pro Kind — Login-Kind & verwaltetes Kind):**
  - Kontostand (€) + Sterne-Zähler (⭐).
  - Unveränderlicher Buchungsverlauf (`deposit`, `withdrawal`, `task_bonus`, `regular_allowance`).
  - Konfigurierbares **regelmäßiges Taschengeld** (wöchentlich / monatlich) mit Eltern-Banner und idempotenter Gutschrift pro Kalenderwoche bzw. Monat (`reg_{periodKey}`).
  - **Sparziele** pro Kind (Emoji, Titel, Zielbetrag, Fortschrittsbalken); sowohl Eltern als auch das jeweilige Kind können eigene Sparziele pflegen.

---

## 4. Bewusste Ausschlüsse im MVP (für spätere Versionen vorgemerkt)

- Familienkalender (nicht im MVP gewählt)
- Wochen-Essensplan & Rezepte (nicht im MVP gewählt)
- Foto-/PDF-Anhänge über Firebase Storage (bewusst ausgeschlossen wegen Spark-Plan)
- Browser-Push-Benachrichtigungen über FCM/Cloud Functions (bewusst ausgeschlossen wegen Spark-Plan)
- Wand-Tablet-/Kiosk-PIN-Modus (nicht im MVP gewählt)
