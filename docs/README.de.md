# dsh-yandex-ai-studio

[English](../README.md) | [Русский](README.ru.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | Deutsch | [Português](README.pt.md)

DSH-Plugin, das dein Yandex-Konto und die Limits deines AI-Studio-Abonnements in der
linken unteren Ecke der Seitenleiste anzeigt.

![Das Plugin-Panel in der linken unteren Ecke der DSH-Seitenleiste](screenshot.png)

## Was es zeigt

- Kontoname, E-Mail-Adresse und Organisation.
- Der verbleibende Anteil der zwei AI-Studio-Limitfenster (5-Stunden- und Wochenfenster)
  als farbige Balken: grün ab 50 %, gelb von 10 % bis 50 %, rot unter 10 %. Wenn das
  Kontingent vollständig aufgebraucht ist (0 % übrig), ist der Balken komplett rot
  gefüllt.
- Die Zurücksetzzeit jedes Fensters (Fahre über das ⓘ-Symbol), in deiner lokalen Zeitzone.
- Die Oberfläche folgt der DSH-Sprache (Einstellungen → Allgemein → Sprache). Die
  Wörterbücher werden für zh, en, ja, es, fr, de, ru und pt mitgeliefert.

## Installation

- Aus einem lokalen Verzeichnis: **Plugins → Add plugin** in DSH und diesen Ordner
  auswählen.
- Aus npm (nach der Veröffentlichung): `dsh plugin add dsh-yandex-ai-studio` oder
  `pnpm add dsh-yandex-ai-studio`.

## Verwendung

1. Öffne das Plugin-Panel in der linken unteren Ecke der Seitenleiste und klicke auf
   die Anmeldeschaltfläche (ihre Beschriftung folgt der DSH-Sprache).
2. Die Yandex-Anmeldeseite öffnet sich in einem neuen Fenster deines Standardbrowsers.
   Die DSH-Oberfläche wird nie ersetzt.
3. Schließe die Anmeldung ab; das Panel zeigt Konto und Limits automatisch an.
4. Wenn keine Ordner-ID bekannt ist, fragt das Panel sie einmal ab. Sie wird in
   `yandex-ai-studio.json` im DSH-Profilverzeichnis gespeichert.
5. Über das Symbol neben dem Kontonamen meldest du dich ab.

## Daten und Netzwerkverkehr

- Die Anmeldung verwendet den öffentlichen Yandex-OAuth-Client `yc.oauth.ai-agents`
  (PKCE, Loopback-Weiterleitung `http://localhost:1455`).
- Das OAuth-Anmeldetoken wird im lokalen Anmeldeinformations-Tresor von DSH gespeichert
  (nur für deinen Betriebssystem-Benutzer lesbar), damit die Anmeldung Plugin-Updates
  und DSH-Neustarts übersteht; die Abmeldung entfernt es. Die Modellroute verwendet
  dasselbe Token; das Plugin behält eine Kopie im Tresor und aktualisiert sie bei der
  Anmeldung. Alle Token werden nur an Yandex-Endpunkte gesendet: Cloud-OAuth-userinfo
  (Kontoname und E-Mail), die AI-Studio-Limit-API und den Modell-Endpunkt sowie Resource
  Manager / Organization Manager (Cloud- und Organisationsnamen, nur zur Anzeige).
- Der AI-Studio-Modell-Endpunkt, die Limit-API und die Organisationssuche akzeptieren
  das OAuth-Anmeldetoken direkt als Bearer; ein Token-Austausch ist nicht erforderlich.
  Wenn das Anmeldetoken selbst abläuft, kann nur eine neue Anmeldung es ersetzen: Das
  Panel zeigt dann eine Aktualisieren-Schaltfläche (ihre Beschriftung folgt der
  DSH-Sprache), und das Plugin authentifiziert niemals selbstständig neu. Ordner- und
  Cloud-IDs können weiterhin aus der Yandex-Cloud-Konfigurationsdatei gelesen werden,
  wenn sie vorhanden ist.
- Die einzige dauerhafte Einstellung ist die Ordner-ID.

## DSH-Modellrouten (automatisch)

Das Plugin registriert seine eigene pi-ai-Anbieterroute (`yandex-ai-studio`) für
`https://apps.ai.api.cloud.yandex.net/v1` (OpenAI Chat Completions), sodass die Modelle
deines AI-Studio-Abonnements ohne manuelle Einrichtung in der DSH-Modellauswahl
erscheinen. Die Route verwendet den Header `OpenAI-Project: <folder-id>` (Ordner-ID aus
dem Panel oder `YC_FOLDER_ID`), und das Plugin hält die Anmeldeinformation
`YANDEX_AI_STUDIO_API_KEY` auf deinem aktuellen OAuth-Anmeldetoken (der Endpunkt
akzeptiert sie direkt). Sie wird neu registriert, wenn sich die Ordner-ID ändert oder
wenn du dich anmeldest. Wenn du diese Route zuvor manuell hinzugefügt hast, kannst du
das Duplikat entfernen.

## Einschränkungen

- Die Anmeldung übersteht DSH-Neustarts und Plugin-Updates (das OAuth-Token liegt im
  lokalen Anmeldeinformations-Tresor); zum Entfernen melde dich ab.
- Das Anmeldefenster wird vom Hostprozess des Plugins geöffnet; unter Windows wird der
  Standardbrowser nach einem neuen Fenster gefragt, damit es im Vordergrund erscheint.
- Der Organisationsname wird nach der Anmeldung asynchron aufgelöst. Unmittelbar nach
  einem Neustart zeigt das Panel den zuletzt in der Profildatei
  (`yandex-ai-studio.json`) zwischengespeicherten Wert und aktualisiert ihn im
  Hintergrund; beim allerersten Lauf, bevor die erste Aktualisierung eintrifft, wird
  die E-Mail-Adresse unter dem Kontonamen angezeigt.
