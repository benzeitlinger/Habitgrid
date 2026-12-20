# Gym

Bens Gym-Tabelle als Web-App (PWA): dieselbe Tabelle wie in Apple Notes, nur
mit fixierter Gerätespalte und der Heute-Spalte direkt daneben.

- **Technik:** Vite + React + TypeScript, Daten lokal in IndexedDB (Dexie), Service Worker
  (vite-plugin-pwa) → läuft offline. Kein Login, kein Server.
- **Hosting:** derselbe GitHub-Pages-Workflow wie Habit Grid (`.github/workflows/deploy.yml`)
  baut die App bei jedem Push auf `main` mit und legt sie unter `<pages-url>/gym/` ab.
- **Aufs iPhone:** `https://benzeitlinger.github.io/Habitgrid/gym/` in Safari öffnen →
  Teilen → „Zum Home-Bildschirm".

## Entwickeln

```bash
cd gym
npm install
npm run dev      # lokaler Server
npm test         # Startdaten, Challenges, Backup-Roundtrip
npm run build    # Typecheck + Build nach dist/
```

## Wo was liegt

| Datei | Inhalt |
|---|---|
| `src/lib/seed.ts` | Startdaten aus der Notes-Tabelle (werden beim allerersten Start eingespielt) |
| `src/lib/db.ts` | Dexie-Schema, Backup-Export/-Import (Import ersetzt alles, prüft streng) |
| `src/lib/logic.ts` | Spalten, letztes Gewicht, Verlauf, Markdown für Claude |
| `src/lib/rewards.ts` | Pflanze + Challenges. Neue Challenge = neuer Eintrag in `CHALLENGES` |
| `src/screens/` | Start, Tabelle, More, Einstellungen, Rewards |

Rewards werden nur aus den Trainingsdaten berechnet und nicht gespeichert. Deshalb verfällt nichts,
und ein Backup enthält automatisch alles.

## Übersicht, Wochenplan, Kurse, Gestalten

- **Übersicht** (Wisch vom Startscreen, Rewards liegt eine Seite weiter):
  - nächstes Training und nächster Max-Test
  - Streak mit den Wochen-Balken
  - Kalender mit A/B-Markern
  - Kurse mit Live-Anzeige
- **Wochenplan** (`src/lib/plan.ts`):
  - feste Trainingstage (Standard Mo/Mi/Fr)
  - ein Doppeltipp auf einen Tag verschiebt den nächsten offenen Termin der Woche dorthin
  - ein Doppeltipp auf einen verschobenen Termin nimmt die Verschiebung zurück
- **Kurse** (`src/lib/classes.ts`, Dexie v4):
  - eigener Wochenplan
  - Ben startet mit Beispielkursen, alle anderen mit einer leeren Liste
- **Gestalten** (`src/components/DesignSheet.tsx`):
  - Tabellendichte, Veränderungen anzeigen, Anzahl der alten Spalten, Trainingstage
  - Home-Designs, die sich durch Trainingstage, Streak und Bestgewichte freischalten (`src/lib/unlocks.ts`)

Das Update auf Datenbank-Version 4 legt nur die Tabelle `classes` an. Vorhandene Daten bleiben unverändert (siehe Upgrade-Test in `src/lib/beta.spec.ts`).

## Testversion (Beta)

Unter `<pages-url>/gym-beta/` läuft eine Testversion mit eigener Datenbank (`gym-beta`), also getrennt von den Daten der echten App.
Neue Ideen können dort hinter `BETA` (`src/lib/beta.ts`, gesetzt über `VITE_BETA=1`) zuerst ausprobiert werden.
Lokal: `VITE_BETA=1 VITE_DB_NAME=gym-beta npm run dev`.

### Themes (gerade in der Beta)

Sieben Themes verändern die ganze App: Farben, Schrift, Ecken, Knöpfe und die Pflanze. Es gibt Sand, Papier, Gummi, Garten, Terminal, Neon und Eisen.

- **Freischalten** wird aus den Daten berechnet (`src/lib/unlocks.ts`): Trainingstage, Streak, Bäume im Garten und Bestgewichte. Für die Freundin gelten „+5 kg“-Ziele.
- **Aussehen** steht in `src/styles.css` unter `[data-skin='…']`. Dieselben Regeln gelten für die Vorschau-Kacheln (`.skin-scope`).
- **Anprobieren** (`src/lib/skin.ts`) zeigt ein gesperrtes Theme 10 Sekunden lang. Dabei wird nichts gespeichert.
