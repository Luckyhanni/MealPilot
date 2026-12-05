# MealPilot

Web-App für deinen HelloFresh-/Essens-Wochenplan. In der lokalen Entwicklung nutzt MealPilot JSON-Dateien unter `backend/data/`. Online kann dieselbe App auf Railway laufen und ihre Daten in Neon Postgres speichern.

## iPhone und iPad

Das installierbare iOS-Projekt liegt in [`ios/MealPilot`](ios/MealPilot). Es öffnet `https://www.mealpilots.de/` in einem eingebetteten WebKit-Fenster und nutzt die vorhandene Anmeldung, Rezepte und Wochenpläne. Beim ersten Start ist eine eigene Anmeldung in der App nötig. Die App braucht eine Internetverbindung. Der Druckknopf in der Wochenübersicht öffnet den iOS-Druckdialog.

Schließe dein entsperrtes iPhone per USB an. In PowerShell aus dem Repository baut und signiert das Skript die App mit xtool in WSL. `pymobiledevice3` installiert das Paket über USB und öffnet die App auf dem Gerät.

```powershell
.\ios\MealPilot\Install-MealPilot.ps1 -LauncherPath '<Pfad zur pymobiledevice3.exe>'
```

Der Befehl verwendet die eingerichtete Weiterleitung des Windows-Dienstes Apple Mobile Device Service. Der Start wurde mit `pymobiledevice3` 11.69.1 aus einer separaten Windows-Python-Umgebung geprüft. Wenn `pymobiledevice3.exe` im PATH liegt, kannst du `-LauncherPath` weglassen. [pymobiledevice3 auf PyPI](https://pypi.org/project/pymobiledevice3/)

Falls iOS beim ersten Start nach Vertrauen fragt, findest du dein Entwicklungsteam unter **Einstellungen → Allgemein → VPN & Geräteverwaltung**. Mit einem kostenlosen Personal Team erneuerst du die Installation nach Ablauf des Sieben-Tage-Profils mit demselben Befehl.

## Start

1. ZIP entpacken.
2. `Start.bat` doppelklicken.
3. Browser öffnen: `http://localhost:5173`

Alternativ:

```bash
npm run install:all
npm run dev
```

Beim ersten Start werden die Node-Abhängigkeiten installiert. Dafür brauchst du einmal Internet und Node.js LTS.

## Handy/iPad im gleichen WLAN

1. App am PC starten.
2. In Windows `cmd` öffnen.
3. `ipconfig` eingeben.
4. IPv4-Adresse suchen, z. B. `192.168.178.35`.
5. Am Handy/iPad öffnen: `http://192.168.178.35:5173`

## Funktionen

- Wochenplan mit 7 Tagen und 2 Mahlzeiten pro Tag
- Remix pro Gericht mit Slot-Historie
- gezielt ändern: eigenes Rezept aus der Datenbank suchen und in einen Slot einsetzen
- Gerichte per Drag-and-drop tauschen
- Rezept anklicken und Kochansicht öffnen
- Import von HelloFresh-Bildern, Zutaten und Kochschritten
- Einkaufsliste als Gesamtwoche, Mo-Do und Fr-So
- Einkaufsliste mit groben Preis-Schätzungen
- Habe-ich-zuhause-Liste
- gespeicherter Verlauf
- Druckansicht mit Hochkant-/Querformat-Umschalter

## Daten

Ohne konfigurierte Online-Datenbank nutzt das Backend lokale Dateien:

```txt
backend/data/recipes.json
backend/data/history.json
backend/data/settings.json
backend/data/pantry.json
backend/data/shoppingState.json
```

Mit `DATABASE_URL` speichert das Backend in der Postgres-Tabelle `public.mealpilot_data`. Für bestehende Deployments unterstützt es auch Supabase über `SUPABASE_URL` und `SUPABASE_SERVICE_ROLE_KEY`, solange `DATABASE_URL` leer ist. Der Rezeptkatalog wird aus den Rezeptdateien im Repository gebaut. Verbindungsdaten bleiben ausschließlich im Backend-Environment.

HelloFresh-Bilder werden standardmäßig als externe URLs gespeichert. Nur wenn `USE_LOCAL_IMAGE_DOWNLOAD=true` gesetzt ist, lädt das Backend importierte Bilder lokal nach `frontend/public/images/hellofresh/`.

## Produktion lokal testen

```bash
npm run build
npm start
```

Danach läuft das Express-Backend auf `http://localhost:3001` und liefert das gebaute Frontend aus `frontend/dist` aus.

Hinweis: Browser und mobile Homescreen-Verknüpfungen können App-Icons cachen. Nach Icon-Änderungen zum Testen ggf. die Homescreen-Verknüpfung löschen und neu hinzufügen oder den Browser-Cache leeren.

## Online-Hosting auf Railway mit Neon

1. Ein Neon-Projekt anlegen. Für ein leeres Projekt `docs/postgres-schema.sql` im Neon SQL Editor ausführen. Für eine bestehende Supabase-Installation zuerst die [Migration](#bestehende-supabase-daten-migrieren) durchführen.
2. In Railway einen Service für dieses Repo einrichten oder das bestehende Deployment verwenden.
3. Die Build- und Startbefehle hinterlegen.

```txt
Build Command: npm run build
Start Command: npm start
```

4. Die Railway-Variablen setzen. Die Postgres-Verbindungszeichenfolge bleibt ein Secret. Für Neon TLS mit `sslmode=verify-full` verwenden.

```env
DATABASE_URL=<Postgres-Verbindungszeichenfolge>
NODE_ENV=production
USE_LOCAL_IMAGE_DOWNLOAD=false
MEALPILOT_ADMIN_PIN=
MEALPILOT_DEMO_ENABLED=true
MEALPILOT_DEMO_PATH=<geheimer-portfolio-pfad>
MEALPILOT_SESSION_SECRET=<langes-zufaelliges-secret>
```

`MEALPILOT_ADMIN_PIN` ist optional. Wenn ein Wert gesetzt ist, zeigt das Frontend eine PIN-Abfrage. Nach erfolgreicher Prüfung verwendet die App eine serverseitig signierte Sitzung. Für Produktion sollte `MEALPILOT_SESSION_SECRET` als langes, zufälliges Secret gesetzt werden.

Mit `MEALPILOT_DEMO_ENABLED=true` und `MEALPILOT_DEMO_PATH` wird eine separate, nicht verlinkte Portfolio-Demo aktiviert. Die normale MealPilot-Anmeldung zeigt keinen Demo-Button. Der Portfolio-Link besteht aus der Railway-Domain und dem geheimen Pfad, beispielsweise `https://deine-app.up.railway.app/<geheimer-portfolio-pfad>`. Jeder Aufruf erstellt einen eigenen Demo-Bereich mit einem fertigen Wochenplan. Planen, Remixen, Einkauf, Verlauf, Einstellungen und Kochansicht funktionieren normal. Globale Rezeptimporte sind im Demo-Zugang gesperrt, damit Besucher den gemeinsamen Rezeptbestand nicht verändern. Demo-Sitzungen laufen nach 24 Stunden ab; ältere Demo-Daten werden automatisch bereinigt.

Für mehrere PIN-Profile kann stattdessen `MEALPILOT_USERS_JSON` als Environment Variable beim Hoster gesetzt werden. Echte Werte gehören als Secret in Railway.

Format:

```json
[
  { "id": "demo-family", "name": "Demo Familie", "pin": "0000" },
  { "id": "demo-user", "name": "Demo User", "pin": "1111" }
]
```

Lokale Entwicklung kann weiterhin `backend/data/users.local.json` verwenden. Eine Vorlage mit Fake-PINs liegt in `backend/data/users.example.json`.

## Bestehende Supabase-Daten migrieren

1. Falls Supabase pausiert ist, das Projekt reaktivieren. Die Anwendungsdaten liegen in `public.mealpilot_data`.
2. Für den letzten Export den alten App-Server anhalten, damit während der Umstellung keine Änderungen mehr in Supabase geschrieben werden. Die bestehende PIN- und Sitzungskonfiguration in Railway für das neue Deployment beibehalten.
3. `SUPABASE_DATABASE_URL` für die lokale Shell aus dem Supabase-Dialog **Connect** setzen. Bei einer IPv4-Verbindung den Session Pooler wählen. `DATABASE_URL` auf die neue Neon-Datenbank setzen. Die Befehle im Projektstamm ausführen.

```bash
npm install --prefix backend
npm run migrate:neon --prefix backend -- export ../tmp/mealpilot-supabase.json
npm run migrate:neon --prefix backend -- import ../tmp/mealpilot-supabase.json
```

Die Sicherung liegt im von Git ignorierten Verzeichnis `tmp/` und enthält private App-Daten. Das Exportkommando verlangt einen neuen Dateinamen. Der Import legt die Tabelle an, prüft jeden Inhalt und Zeitstempel und lehnt ein Ziel mit abweichenden Daten ab. Dieselbe Sicherung lässt sich erneut prüfen, indem der Importbefehl wiederholt wird.

Falls der Zugang über **Connect** fehlt, kann dieselbe Sicherung im Supabase SQL Editor als JSON exportiert werden. Als Datei für den Import wird die Ergebnisliste dieser Abfrage verwendet.

```sql
select key, value::text as value, updated_at::text as updated_at
from public.mealpilot_data
order by key;
```

4. Nach dem erfolgreichen Vergleich `DATABASE_URL` im Railway-Service setzen und das neue Deployment starten. `/api/health` prüft die Verbindung zur neuen Tabelle. Anschließend den bisherigen Wochenplan, den Verlauf und die Häkchen in der App prüfen.

## Wichtig

Die Preise sind grobe Standard-/REWE-Schätzwerte, keine Live-Preise. Fleisch wird in der Kostenlogik auf 0 EUR gesetzt. HelloFresh-Seiten können ihren Aufbau ändern; falls ein Import für ein Rezept scheitert, bleibt der Original-Link in der Kochansicht verfügbar.
