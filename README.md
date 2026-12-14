# Hofapotheke Arbeitszeit

Persönliche Arbeitszeiterfassung mit 15 € Stundenlohn. Die App startet mit dem aktuellen Monat und einer leeren Liste. Schichten bleiben in der lokalen Datenbank des Geräts. Die App verwendet keine externen Dienste.

## Windows-Vorschau

Entpacke das ZIP vollständig und starte bei installiertem Node.js die Datei `Vorschau.cmd`. Die App öffnet sich unter `http://127.0.0.1:8765/`. Das Konsolenfenster kann nach der Nutzung geschlossen werden. Daten aus dieser Vorschau lassen sich per JSON auf das iPhone mitnehmen.

## Kostenlos mit GitHub Pages veröffentlichen

1. Erstelle ein öffentliches GitHub-Repository und lade den Inhalt dieses Ordners in dessen Hauptverzeichnis, einschließlich der leeren Datei `.nojekyll`. Die Datei `index.html` muss direkt auf der obersten Ebene liegen.
2. Wähle im Repository unter **Settings → Pages → Build and deployment** die Option **Deploy from a branch**, dann **main** und **/ (root)**. Speichere die Einstellung.
3. Öffne die dort angezeigte Website über HTTPS, normalerweise unter `https://<konto>.github.io/<repository>/`. Die App verarbeitet Arbeitseinträge lokal. Persönliche Exportdateien gehören in deine Dateien-App und bleiben aus dem öffentlichen Repository heraus.

Bei einer späteren Änderung an App-Dateien die Cache-Version in `sw.js` erhöhen. Die App übernimmt Aktualisierungen beim Öffnen mit Internetverbindung. Falls ein älterer Browser-Cache noch das frühere Design zeigt, öffne die direkte App-Seite `aktuell.html` unter derselben HTTPS-Adresse.

[GitHub-Dokumentation zur Veröffentlichung](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Auf dem iPhone installieren

1. Öffne die veröffentlichte HTTPS-Adresse in Safari.
2. Tippe auf **Teilen → Zu Home-Bildschirm hinzufügen**. Wenn Safari **Als Web-App öffnen** anbietet, aktiviere die Option und tippe auf **Hinzufügen**.
3. Öffne das neue Symbol einmal mit Internetverbindung. Sobald oben **Offline bereit** erscheint, funktioniert die App auch im Flugmodus. Erfasse deine Schichten am besten direkt in der installierten App.

[Apple-Anleitung zur Installation](https://support.apple.com/de-de/guide/iphone/iphea86e5236/ios)

## Schichten und Backups

- Mit **Schicht hinzufügen** Datum und Zeiten erfassen. Eine vorhandene Schicht antippen, um sie zu ändern oder zu löschen. Ende vor Beginn steht für den Folgetag. Die App rechnet mit der Differenz der eingegebenen Uhrzeiten abzüglich der Pause und ordnet die Schicht dem Startdatum zu.
- Auf den Monatsnamen tippen, um Monat und Jahr direkt auszuwählen. Ein Datum mit mehreren Schichten zählt als ein Arbeitstag.
- **CSV** speichert alle Schichten als Excel-taugliche Tabelle. **JSON** sichert alle Schichten für den späteren Import. Wenn die Teilen-Ansicht erscheint, nutze **In Dateien sichern**.
- Der Import ergänzt Schichten und lässt Einträge mit derselben Kennung unverändert. Damit lässt sich dieselbe Sicherung wiederholt importieren, ohne sie zu verdoppeln.
- Beim Wechsel des Geräts oder der App-Adresse einen JSON-Export mitnehmen. Beim Löschen der App oder ihrer Websitedaten können die lokal gespeicherten Einträge verloren gehen.

## Berechnungen prüfen

`node --test tests/model.test.mjs`
