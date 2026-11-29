# PVE Desk 1.7.0 – Screenshot-Galerie

[English](../docs/screenshots/README.md) · [Русский](GALLERY.ru.md) · **Deutsch** · [Español](GALLERY.es.md) · [简体中文](GALLERY.zh-CN.md)

[Projektübersicht](README.de.md)

Alle 32 Screenshots zeigen fiktive Daten. Die ersten sechs stammen aus PVE Desk 1.7.0 mit einem lokalen Testserver. Ein Klick öffnet das Bild in Originalgröße.

## Angeheftete Gäste in der Knotenübersicht

Die Sterne neben dns-lab und files-lab halten diese beiden Gäste in der Übersicht.

[![Angeheftete Gäste in der Knotenübersicht](../docs/screenshots/de/pinned-guests.png)](../docs/screenshots/de/pinned-guests.png)

## Sicherungen auf dem ausgewählten Knoten

Das letzte Archiv von files-lab ist nach einem fehlgeschlagenen Sicherungsversuch weiterhin verfügbar. Die Meldung nennt den Speicher, auf den das Konto keinen Zugriff hat.

[![Sicherungen auf dem ausgewählten Knoten](../docs/screenshots/de/backups.png)](../docs/screenshots/de/backups.png)

## VM-Konsole öffnen

| Konsolenschaltfläche für die laufende VM 105 | Simulierte Gastausgabe im separaten VM-Konsolenfenster |
| --- | --- |
| [![Konsolenschaltfläche für die laufende VM 105](../docs/screenshots/de/vm-console-action.png)](../docs/screenshots/de/vm-console-action.png) | [![Simulierte Gastausgabe im separaten VM-Konsolenfenster](../docs/screenshots/en/vm-console.png)](../docs/screenshots/en/vm-console.png) |

## Aufgabenbenachrichtigungen

> **Vorgang fehlgeschlagen**
>
> Neu starten · VM 105<br>
> Knoten pve-lab-01

| Bei minimiertem Fenster über Fehler benachrichtigen | Über die Benachrichtigung zum fehlgeschlagenen VM-Neustart geöffnetes Protokoll |
| --- | --- |
| [![Bei minimiertem Fenster über Fehler benachrichtigen](../docs/screenshots/de/notification-settings.png)](../docs/screenshots/de/notification-settings.png) | [![Über die Benachrichtigung zum fehlgeschlagenen VM-Neustart geöffnetes Protokoll](../docs/screenshots/de/notification-log.png)](../docs/screenshots/de/notification-log.png) |

## Sicherungsergebnisse in 1.2.0

| Erfolgreiche Sicherung einer Demo-VM | Fehlgeschlagener Versuch bei weiterhin verfügbarem Archiv |
| --- | --- |
| [![Erfolgreiche Sicherung einer Demo-VM](../docs/screenshots/vm-backup-success.png)](../docs/screenshots/vm-backup-success.png) | [![Fehlgeschlagener Versuch bei weiterhin verfügbarem Archiv](../docs/screenshots/vm-backup-error.png)](../docs/screenshots/vm-backup-error.png) |

## Ansichten aus Version 1.1.0

### Erster Start und Anmeldung

Wählen Sie beim ersten Start der portablen Version die Sprache der Benutzeroberfläche.

[![Fünf Sprachen zur Auswahl beim ersten Start der portablen Version](../docs/screenshots/de/portable-language.png)](../docs/screenshots/de/portable-language.png)

| Ersten Server hinzufügen | Anmeldung bei einem gespeicherten Server |
| --- | --- |
| [![Eingabe der Serveradresse beim ersten Start](../docs/screenshots/de/first-run.png)](../docs/screenshots/de/first-run.png) | [![Anmeldeformular mit einem Demokonto](../docs/screenshots/de/login.png)](../docs/screenshots/de/login.png) |

### Knotenübersicht

[![Knotenübersicht mit CPU- und RAM-Auslastung der letzten Stunde, Datenspeichern und Gästen](../docs/screenshots/de/overview.png)](../docs/screenshots/de/overview.png)

### VMs und Container

[![Liste der virtuellen Maschinen und Container](../docs/screenshots/de/guests.png)](../docs/screenshots/de/guests.png)

| Nur virtuelle Maschinen | Nur Container |
| --- | --- |
| [![Nach virtuellen Maschinen gefilterte Gästeliste](../docs/screenshots/de/filter-qemu.png)](../docs/screenshots/de/filter-qemu.png) | [![Nach Containern gefilterte Gästeliste](../docs/screenshots/de/filter-lxc.png)](../docs/screenshots/de/filter-lxc.png) |
| **VM-Details** | **Neustart bestätigen** |
| [![Ressourcenauslastung und Laufzeit einer virtuellen Maschine](../docs/screenshots/de/vm-detail.png)](../docs/screenshots/de/vm-detail.png) | [![Bestätigungsdialog vor dem Neustart einer virtuellen Maschine](../docs/screenshots/de/vm-power.png)](../docs/screenshots/de/vm-power.png) |

#### LXC-Containerdetails

| Ressourcen und Systeminformationen | Netzwerkschnittstellen und Adressen |
| --- | --- |
| [![Containerübersicht mit Notizen und Ressourcenauslastung](../docs/screenshots/de/lxc-overview.png)](../docs/screenshots/de/lxc-overview.png) | [![Schnittstellen, IP-Adressen und Netzwerkeinstellungen des Containers](../docs/screenshots/de/lxc-network.png)](../docs/screenshots/de/lxc-network.png) |
| **LXC-Konfiguration** | **Proxmox-Messwerte** |
| [![Konfigurationsparameter des Containers](../docs/screenshots/de/lxc-config.png)](../docs/screenshots/de/lxc-config.png) | [![Von Proxmox gemeldete Messwerte des Containers](../docs/screenshots/de/lxc-metrics.png)](../docs/screenshots/de/lxc-metrics.png) |
| **Notizen bearbeiten** | **Webkonsole mit Beispielausgabe** |
| [![Editor für Containernotizen](../docs/screenshots/de/lxc-note.png)](../docs/screenshots/de/lxc-note.png) | [![Simulierte Ausgabe im Containerterminal](../docs/screenshots/de/lxc-terminal.png)](../docs/screenshots/de/lxc-terminal.png) |

#### Container erstellen

| Einstellungen für den neuen Container | Betriebssystemvorlage herunterladen |
| --- | --- |
| [![Formular zum Erstellen eines Containers aus einer Vorlage](../docs/screenshots/de/lxc-create.png)](../docs/screenshots/de/lxc-create.png) | [![Katalog der Betriebssystemvorlagen](../docs/screenshots/de/lxc-templates.png)](../docs/screenshots/de/lxc-templates.png) |

### Datenspeicher

[![Speichertypen, Verfügbarkeit und belegter Speicherplatz](../docs/screenshots/de/storage.png)](../docs/screenshots/de/storage.png)

### Aufgabenprotokoll

| Aufgaben auf dem Knoten | Protokoll der ausgewählten Aufgabe |
| --- | --- |
| [![Aufgaben des Knotens mit Startzeit und Ergebnis](../docs/screenshots/de/tasks.png)](../docs/screenshots/de/tasks.png) | [![Protokollausgabe beim Start eines Containers](../docs/screenshots/de/task-detail.png)](../docs/screenshots/de/task-detail.png) |

### Einstellungen

[![Einstellungen mit Sprachauswahl, gespeicherten Servern und aktueller Sitzung](../docs/screenshots/de/settings.png)](../docs/screenshots/de/settings.png)

| Server hinzufügen | Serveradresse ändern |
| --- | --- |
| [![Adressfeld für einen neuen Server](../docs/screenshots/de/connection-add.png)](../docs/screenshots/de/connection-add.png) | [![Ändern der Adresse eines gespeicherten Servers](../docs/screenshots/de/connection-edit.png)](../docs/screenshots/de/connection-edit.png) |

[![Verwaltung gespeicherter Server vor der Anmeldung](../docs/screenshots/de/server-manager.png)](../docs/screenshots/de/server-manager.png)
