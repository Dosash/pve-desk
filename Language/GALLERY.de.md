# PVE Desk 1.0.9 – Screenshot-Galerie

[English](../docs/screenshots/README.md) · [Русский](GALLERY.ru.md) · **Deutsch** · [Español](GALLERY.es.md) · [简体中文](GALLERY.zh-CN.md)

[Projektübersicht](README.de.md)

Alle 23 Screenshots zeigen fiktive Daten. Der Knoten `demo-node-01`, das Konto `demo@pve`, die Adressen, der Zertifikatsfingerabdruck, die Messwerte und die Protokolleinträge wurden für diese Galerie erstellt. Auch die Ausgabe der Webkonsole ist simuliert. Klicken Sie auf einen Screenshot, um ihn in Originalgröße zu öffnen.

## Knotenübersicht

[![Knotenübersicht mit CPU- und RAM-Auslastung der letzten Stunde, Datenspeichern und Gästen](../docs/screenshots/overview.png)](../docs/screenshots/overview.png)

## VMs und Container

[![Liste der virtuellen Maschinen und Container](../docs/screenshots/guests.png)](../docs/screenshots/guests.png)

| Nur virtuelle Maschinen | Nur Container |
| --- | --- |
| [![Nach virtuellen Maschinen gefilterte Gästeliste](../docs/screenshots/filter-qemu.png)](../docs/screenshots/filter-qemu.png) | [![Nach Containern gefilterte Gästeliste](../docs/screenshots/filter-lxc.png)](../docs/screenshots/filter-lxc.png) |
| **VM-Details** | **Neustart bestätigen** |
| [![Ressourcenauslastung und Laufzeit einer virtuellen Maschine](../docs/screenshots/vm-detail.png)](../docs/screenshots/vm-detail.png) | [![Bestätigungsdialog vor dem Neustart einer virtuellen Maschine](../docs/screenshots/vm-power.png)](../docs/screenshots/vm-power.png) |

### LXC-Containerdetails

| Ressourcen und Systeminformationen | Netzwerkschnittstellen und Adressen |
| --- | --- |
| [![Containerübersicht mit Notizen und Ressourcenauslastung](../docs/screenshots/lxc-overview.png)](../docs/screenshots/lxc-overview.png) | [![Schnittstellen, IP-Adressen und Netzwerkeinstellungen des Containers](../docs/screenshots/lxc-network.png)](../docs/screenshots/lxc-network.png) |
| **LXC-Konfiguration** | **Proxmox-Messwerte** |
| [![Konfigurationsparameter des Containers](../docs/screenshots/lxc-config.png)](../docs/screenshots/lxc-config.png) | [![Von Proxmox gemeldete Messwerte des Containers](../docs/screenshots/lxc-metrics.png)](../docs/screenshots/lxc-metrics.png) |
| **Notizen bearbeiten** | **Webkonsole mit Beispielausgabe** |
| [![Editor für Containernotizen](../docs/screenshots/lxc-note.png)](../docs/screenshots/lxc-note.png) | [![Simulierte Ausgabe im Containerterminal](../docs/screenshots/lxc-terminal.png)](../docs/screenshots/lxc-terminal.png) |

### Container erstellen

| Einstellungen für den neuen Container | Betriebssystemvorlage herunterladen |
| --- | --- |
| [![Formular zum Erstellen eines Containers aus einer Vorlage](../docs/screenshots/lxc-create.png)](../docs/screenshots/lxc-create.png) | [![Katalog der Betriebssystemvorlagen](../docs/screenshots/lxc-templates.png)](../docs/screenshots/lxc-templates.png) |

## Datenspeicher

[![Speichertypen, Verfügbarkeit und belegter Speicherplatz](../docs/screenshots/storage.png)](../docs/screenshots/storage.png)

## Aufgabenprotokoll

| Aufgaben auf dem Knoten | Protokoll der ausgewählten Aufgabe |
| --- | --- |
| [![Aufgaben des Knotens mit Startzeit und Ergebnis](../docs/screenshots/tasks.png)](../docs/screenshots/tasks.png) | [![Protokollausgabe beim Start eines Containers](../docs/screenshots/task-detail.png)](../docs/screenshots/task-detail.png) |

## Verbindungen

[![Gespeicherte Server und Einstellungen der aktuellen Verbindung](../docs/screenshots/connections.png)](../docs/screenshots/connections.png)

| Server hinzufügen | Serveradresse ändern |
| --- | --- |
| [![Adressfeld für einen neuen Server](../docs/screenshots/connection-add.png)](../docs/screenshots/connection-add.png) | [![Ändern der Adresse eines gespeicherten Servers](../docs/screenshots/connection-edit.png)](../docs/screenshots/connection-edit.png) |

### Erster Start und Anmeldung

| Erster Start | Anmeldung bei einem gespeicherten Server |
| --- | --- |
| [![Eingabe der Serveradresse beim ersten Start](../docs/screenshots/first-run.png)](../docs/screenshots/first-run.png) | [![Anmeldeformular mit einem Demokonto](../docs/screenshots/login.png)](../docs/screenshots/login.png) |

[![Verwaltung gespeicherter Server vor der Anmeldung](../docs/screenshots/server-manager.png)](../docs/screenshots/server-manager.png)
