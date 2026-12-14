# PVE Desk

[English](../README.md) · [Русский](README.ru.md) · **Deutsch** · [Español](README.es.md) · [简体中文](README.zh-CN.md)

PVE Desk ist ein unabhängiger Desktop-Client für Proxmox VE unter Windows x64. In einem Fenster können Sie die Auslastung eines Knotens überwachen, virtuelle Maschinen verwalten und LXC-Container erstellen. Die Oberfläche ist auf Deutsch, Englisch, Russisch, Spanisch und vereinfachtem Chinesisch verfügbar.

[![Übersicht eines Beispielknotens mit CPU- und Speicherauslastung, Datenspeichern und Gästen](../docs/screenshots/de/pinned-guests.png)](GALLERY.de.md)

[Alle 32 Screenshots ansehen](GALLERY.de.md). Serveradressen, Benutzerkonten, Messwerte und Protokolle in der Galerie sind frei erfunden. Die Galerie nennt die Version zu jeder Bildgruppe.

## Installation

1. Laden Sie das Windows-Installationsprogramm (`PVE-Desk-Setup-<Version>-x64.exe`) oder das portable ZIP-Archiv (`PVE-Desk-Portable-<Version>-x64.zip`) und `SHA256SUMS.txt` von der [Release-Seite](https://github.com/Dosash/pve-desk/releases/latest) herunter.
2. Um den Download zu prüfen, führen Sie in PowerShell `Get-FileHash .\PVE-Desk-Setup-1.8.0-x64.exe -Algorithm SHA256` mit dem tatsächlichen Dateinamen aus. Vergleichen Sie die Prüfsumme mit dem Eintrag in `SHA256SUMS.txt`. Das Installationsprogramm für Version 1.8.0 ist nicht digital signiert.
3. Wählen Sie die Sprache im Installationsprogramm. Für die portable Version entpacken Sie das gesamte ZIP-Archiv in einen beschreibbaren Ordner und öffnen `PVE Desk.exe`. Wählen Sie beim ersten Start die Sprache. Das Profil liegt im Unterordner `data/` neben der Anwendung. Geben Sie beim ersten Start den Hostnamen oder die IP-Adresse Ihres Proxmox-VE-Knotens ein. Der Standardport ist 8006. Sie können auch einen Port angeben oder eine vollständige HTTPS-URL eingeben.
4. Melden Sie sich mit Ihrem Proxmox-Konto an. Fehlt der Authentifizierungsrealm im Benutzernamen, ergänzt PVE Desk `@pam`. Wenn Ihr Konto TOTP verwendet, geben Sie nach dem Passwort den aktuellen Code aus Ihrer Authenticator-App ein. Für andere zweite Faktoren verwenden Sie die Proxmox-Weboberfläche.

Öffnen Sie über **Update verfügbar** die neue Version und vergleichen Sie den SHA-256-Wert des Downloads mit seinem Eintrag in `SHA256SUMS.txt`. Beenden Sie die zu aktualisierende Kopie, gegebenenfalls über das Menü im Infobereich. Führen Sie bei einer installierten Kopie das neue Installationsprogramm aus. Ist Version 1.6.0 oder früher installiert, beenden Sie vorher einmalig alle anderen Kopien von PVE Desk, auch portable Kopien im Infobereich. So kann das alte Deinstallationsprogramm sicher durchlaufen. Entpacken Sie für die portable Version das ZIP-Archiv in einen neuen, leeren, beschreibbaren Ordner und kopieren Sie den gesamten bisherigen Ordner `data/` neben die neue EXE-Datei. Starten Sie sie mit demselben Windows-Konto. Behalten Sie den alten Ordner, bis Ihre gespeicherten Server und Einstellungen in der neuen Kopie sichtbar sind.

[![Fünf Sprachen zur Auswahl beim ersten Start der portablen Version](../docs/screenshots/de/portable-language.png)](../docs/screenshots/de/portable-language.png)

## Übersicht über Knoten und Gäste

Die Übersicht zeigt die Kennzahlen des Knotens, die Speicherbelegung und angeheftete Gäste. Mit dem Stern heften Sie einen Gast an. Ohne angeheftete Gäste sehen Sie die ersten fünf. In einem Cluster wechseln Sie den Knoten in der Kopfzeile und bleiben in der aktuellen Ansicht.

Bewegen Sie den Mauszeiger über das Diagramm der letzten Stunde, um Uhrzeit, CPU- und RAM-Auslastung abzulesen. Mit `Tab` wählen Sie das Diagramm aus, mit den Pfeiltasten wechseln Sie den Messwert. `Pos1` und `Ende` springen zum ersten und letzten Wert. Aktuelle Messwerte ergänzen die Daten aus dem Proxmox-Archiv.

Die meisten Ansichten, Gastdetails und Protokolle laufender Aufgaben werden sekündlich aktualisiert, die Sicherungsliste jede Minute und Einstellungen beim Öffnen oder manuell. **Aktualisieren** fordert sofort neue Daten an. Jede Abfrage wartet auf die vorherige. Im Infobereich pausieren die Abfragen für Seite und Dialog. Beim erneuten Öffnen werden beide sofort aktualisiert. Nach Verbindungsabbrüchen versucht der Client es erneut, bis er wieder im gewohnten Takt abfragen kann.

In den Listen für Gäste, Sicherungen und Aufgaben gelangen Sie mit `Strg+F` zum Suchfeld. `Esc` leert es.

- Unter **VMs und Container** suchen Sie nach Name, ID oder Tag, filtern nach Status oder zeigen nur angeheftete Gäste an. Ein Klick auf die Spaltenüberschrift sortiert nach Name, ID, CPU-Auslastung oder belegtem Arbeitsspeicher.
- Unter **Sicherungen** sehen Sie für jeden Gast das letzte verfügbare Archiv und den letzten Sicherungsversuch. Filtern Sie nach Fehlern und öffnen Sie das jeweilige Protokoll. Für fehlende Archive und unvollständige Daten gibt es eigene Filter.
- Im **Aufgabenprotokoll** sehen Sie die Dauer, suchen nach Vorgang, ID oder Benutzer und filtern nach Ergebnis. Wenn Sie beim Ausfüllen eines Formulars auf eine Benachrichtigung klicken, öffnet sich das Protokoll nach dem Schließen des Dialogs.

In den Gastdetails starten Sie den Gast, fahren ihn geordnet herunter oder starten ihn neu. Nach Bestätigung erscheint das Protokoll. **In Proxmox öffnen** öffnet den Gast im Standardbrowser. Bei laufenden QEMU-VMs startet **Konsole** noVNC in einem eigenen Fenster. Dafür benötigen Sie `VM.Console` für die VM.

### VMs und Container

[![Virtuelle Maschinen und Container mit ID, Status und Speicherverbrauch](../docs/screenshots/de/guests.png)](../docs/screenshots/de/guests.png)

### Datenspeicher

[![Datenspeicher mit Typ, Verfügbarkeit und belegtem Speicherplatz](../docs/screenshots/de/storage.png)](../docs/screenshots/de/storage.png)

### Aufgabenprotokoll

[![Aufgaben des Knotens mit Startzeit, Benutzer und Ergebnis](../docs/screenshots/de/tasks.png)](../docs/screenshots/de/tasks.png)

## LXC-Containerdetails

Wählen Sie unter **VMs und Container** den Filter **Container** und öffnen Sie einen LXC-Container. Die **Übersicht** zeigt den Ressourcenverbrauch und die Notizen. Mit **Bearbeiten** können Sie die Notizen in Proxmox ändern oder löschen. Unter **Netzwerk** sehen Sie die Netzwerkeinstellungen und bei laufendem Container die aktuellen IP-Adressen.

| Übersicht | Netzwerk |
| --- | --- |
| [![Notizen, Ressourcenverbrauch und Systemdaten des LXC-Containers](../docs/screenshots/de/lxc-overview.png)](../docs/screenshots/de/lxc-overview.png) | [![Netzwerkschnittstellen, IP-Adressen und Einstellungen des LXC-Containers](../docs/screenshots/de/lxc-network.png)](../docs/screenshots/de/lxc-network.png) |

Unter **Konfiguration** finden Sie die LXC-Parameter und Messwerte, die Ihr Konto einsehen darf. **Konsole** öffnet für einen laufenden Container ein Terminal in einem eigenen PVE-Desk-Fenster und verwendet Ihre aktuelle Proxmox-Sitzung.

Über **Container erstellen** legen Sie einen neuen Container an. Wählen Sie eine Betriebssystemvorlage und einen Datenspeicher, geben Sie einen Hostnamen an und konfigurieren Sie Ressourcen und Netzwerk. PVE Desk schlägt eine freie ID vor und erstellt einen unprivilegierten LXC-Container. Aktivieren Sie **Nach dem Erstellen starten**, wenn er sofort starten soll. Das Aufgabenprotokoll zeigt Fortschritt und Ergebnis. Wenn auf dem Knoten noch keine Vorlagen liegen, können Sie im Formular eine aus dem Proxmox-Katalog herunterladen.

## Einstellungen

[![Benachrichtigungseinstellungen bei minimiertem Fenster](../docs/screenshots/de/notification-settings.png)](../docs/screenshots/de/notification-settings.png)

Wenn Sie einen Server mit selbstsigniertem Zertifikat hinzufügen, zeigt PVE Desk dessen SHA-256-Fingerabdruck an. Vergleichen Sie ihn vor dem Bestätigen mit dem Fingerabdruck auf dem Knoten. Der Client speichert den Fingerabdruck für jede Adresse separat und prüft ihn vor der Übertragung der Zugangsdaten. Wählen Sie nach einem Zertifikatswechsel auf dem Anmeldebildschirm **Server hinzufügen**, geben Sie dieselbe Adresse ein und prüfen Sie den neuen Fingerabdruck.

PVE Desk verwendet das Passwort zur Anmeldung. Um die Sitzung wiederherzustellen, speichert der Client ein verschlüsseltes Sitzungsticket für den ausgewählten Server im Anwendungsprofil für Ihr Windows-Konto. Wenn Sie sich unten links abmelden, wird das Ticket gelöscht und der Anmeldebildschirm erscheint. Dort können Sie oben einen gespeicherten Server auswählen oder einen weiteren hinzufügen.

Unter **Einstellungen** ändern Sie die Sprache und verwalten die Server und das Verhalten beim Schließen des Fensters.

- Geben Sie beim Hinzufügen die Adresse ein und wählen Sie **Speichern**. Der Server steht bei der nächsten Anmeldung zur Auswahl. Ihre aktuelle Sitzung bleibt aktiv.
- Mit **Verbinden** wechseln Sie zu einem anderen gespeicherten Server. PVE Desk beendet die aktuelle Sitzung und öffnet das Anmeldeformular für den ausgewählten Server.
- Sie können eine Adresse ändern und das Zertifikat prüfen oder einen Server von diesem Computer entfernen. Ändern oder entfernen Sie den Server der aktuellen Sitzung, gelangen Sie zurück zur Anmeldung. Ist die alte Adresse nicht mehr erreichbar, wählen Sie **Einstellungen** in der Serverliste auf dem Anmeldebildschirm.
- Beim Schließen des Fensters fragt PVE Desk standardmäßig, ob es in den Infobereich der Taskleiste minimiert oder beendet werden soll. Sie können hier eine feste Aktion wählen. Ein Klick auf das Symbol im Infobereich öffnet das Fenster wieder. Über das Symbolmenü können Sie die Anwendung beenden.
- Bei minimiertem oder im Infobereich verborgenem Fenster meldet Windows fehlgeschlagene Start-, Abschalt- und Neustartvorgänge sowie Fehler beim Erstellen von Containern und Herunterladen von Vorlagen, die Sie in PVE Desk gestartet haben. Ein Klick öffnet das Aufgabenprotokoll. In den Einstellungen können Sie erfolgreiche Aufgaben einbeziehen oder die Benachrichtigungen ausschalten.

## 💖 Den Entwickler unterstützen

Wenn Ihnen PVE Desk hilft, können Sie mir als Dankeschön ein Trinkgeld geben.

[CloudTips](https://pay.cloudtips.ru/p/894f4248) (Kartenzahlung)

## Aus dem Quellcode bauen

[Leitfaden für Beiträge](../CONTRIBUTING.md)

Installieren Sie unter Windows Node.js 24 und npm. Führen Sie anschließend im Projektstamm diese Befehle aus.

```powershell
npm ci
npm start
```

Mit `npm run dist` erstellen Sie das Installationsprogramm und das portable ZIP-Archiv in `dist/` und die entpackte Anwendung in `dist/win-unpacked`. Für den ersten Start aus dem Quellcode und den ersten Build ist eine Internetverbindung erforderlich, um Electron und die Paketierungswerkzeuge herunterzuladen.

## Lizenz

Der Quellcode von PVE Desk steht unter der [MIT-Lizenz](../LICENSE). Für Electron, Lucide, Inter und morphdom gelten die jeweiligen Lizenzen. PVE Desk wird unabhängig vom Proxmox-Team entwickelt.
