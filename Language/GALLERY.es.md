# Galería de capturas de PVE Desk 1.7.0

[English](../docs/screenshots/README.md) · [Русский](GALLERY.ru.md) · [Deutsch](GALLERY.de.md) · **Español** · [简体中文](GALLERY.zh-CN.md)

[Guía del proyecto](README.es.md)

Las 32 capturas muestran datos ficticios. Las seis primeras corresponden a PVE Desk 1.7.0 conectado a un servidor de pruebas local. Haz clic en una imagen para verla a tamaño completo.

## Invitados fijados en el resumen del nodo

Las estrellas junto a dns-lab y files-lab mantienen estos dos invitados en el resumen.

[![Invitados fijados en el resumen del nodo](../docs/screenshots/es/pinned-guests.png)](../docs/screenshots/es/pinned-guests.png)

## Copias de seguridad del nodo seleccionado

El último archivo de files-lab sigue disponible tras un intento fallido. El aviso indica a qué almacenamiento no puede acceder la cuenta.

[![Copias de seguridad del nodo seleccionado](../docs/screenshots/es/backups.png)](../docs/screenshots/es/backups.png)

## Abrir la consola de una VM

| Botón de consola en la ficha de la VM 105 en ejecución | Salida simulada del invitado en la ventana de consola de la VM |
| --- | --- |
| [![Botón de consola en la ficha de la VM 105 en ejecución](../docs/screenshots/es/vm-console-action.png)](../docs/screenshots/es/vm-console-action.png) | [![Salida simulada del invitado en la ventana de consola de la VM](../docs/screenshots/en/vm-console.png)](../docs/screenshots/en/vm-console.png) |

## Notificaciones de tareas

> **Error en la operación**
>
> Reiniciar · VM 105<br>
> Nodo pve-lab-01

| Recibir avisos de errores con la ventana minimizada | Registro abierto desde la notificación del reinicio fallido de la VM |
| --- | --- |
| [![Recibir avisos de errores con la ventana minimizada](../docs/screenshots/es/notification-settings.png)](../docs/screenshots/es/notification-settings.png) | [![Registro abierto desde la notificación del reinicio fallido de la VM](../docs/screenshots/es/notification-log.png)](../docs/screenshots/es/notification-log.png) |

## Resultados de las copias en 1.2.0

| Copia correcta de una VM de prueba | Intento fallido con el archivo anterior aún disponible |
| --- | --- |
| [![Copia correcta de una VM de prueba](../docs/screenshots/vm-backup-success.png)](../docs/screenshots/vm-backup-success.png) | [![Intento fallido con el archivo anterior aún disponible](../docs/screenshots/vm-backup-error.png)](../docs/screenshots/vm-backup-error.png) |

## Pantallas de la versión 1.1.0

### Primer inicio y acceso

Elige el idioma de la interfaz al abrir la versión portátil por primera vez.

[![Cinco idiomas disponibles en el primer inicio de la versión portátil](../docs/screenshots/es/portable-language.png)](../docs/screenshots/es/portable-language.png)

| Añadir el primer servidor | Acceso a un servidor guardado |
| --- | --- |
| [![Introducción de la dirección del servidor en el primer inicio](../docs/screenshots/es/first-run.png)](../docs/screenshots/es/first-run.png) | [![Formulario de acceso con una cuenta de demostración](../docs/screenshots/es/login.png)](../docs/screenshots/es/login.png) |

### Resumen del nodo

[![Resumen del nodo con el uso de CPU y RAM de la última hora, el almacenamiento y los sistemas invitados](../docs/screenshots/es/overview.png)](../docs/screenshots/es/overview.png)

### Máquinas virtuales y contenedores

[![Lista de máquinas virtuales y contenedores](../docs/screenshots/es/guests.png)](../docs/screenshots/es/guests.png)

| Solo máquinas virtuales | Solo contenedores |
| --- | --- |
| [![Lista de invitados filtrada por máquinas virtuales](../docs/screenshots/es/filter-qemu.png)](../docs/screenshots/es/filter-qemu.png) | [![Lista de invitados filtrada por contenedores](../docs/screenshots/es/filter-lxc.png)](../docs/screenshots/es/filter-lxc.png) |
| **Ficha de la máquina virtual** | **Confirmación del reinicio** |
| [![Uso de recursos y tiempo de actividad de una máquina virtual](../docs/screenshots/es/vm-detail.png)](../docs/screenshots/es/vm-detail.png) | [![Cuadro de confirmación antes de reiniciar una máquina virtual](../docs/screenshots/es/vm-power.png)](../docs/screenshots/es/vm-power.png) |

#### Ficha del contenedor LXC

| Recursos e información del sistema | Interfaces y direcciones de red |
| --- | --- |
| [![Resumen del contenedor con notas y uso de recursos](../docs/screenshots/es/lxc-overview.png)](../docs/screenshots/es/lxc-overview.png) | [![Interfaces, direcciones IP y configuración de red del contenedor](../docs/screenshots/es/lxc-network.png)](../docs/screenshots/es/lxc-network.png) |
| **Configuración de LXC** | **Métricas de Proxmox** |
| [![Parámetros de configuración del contenedor](../docs/screenshots/es/lxc-config.png)](../docs/screenshots/es/lxc-config.png) | [![Métricas del contenedor que muestra Proxmox](../docs/screenshots/es/lxc-metrics.png)](../docs/screenshots/es/lxc-metrics.png) |
| **Editar notas** | **Consola web con salida de ejemplo** |
| [![Editor de notas del contenedor](../docs/screenshots/es/lxc-note.png)](../docs/screenshots/es/lxc-note.png) | [![Salida simulada del terminal del contenedor](../docs/screenshots/es/lxc-terminal.png)](../docs/screenshots/es/lxc-terminal.png) |

#### Crear un contenedor

| Parámetros del nuevo contenedor | Descargar una plantilla de sistema operativo |
| --- | --- |
| [![Formulario para crear un contenedor a partir de una plantilla](../docs/screenshots/es/lxc-create.png)](../docs/screenshots/es/lxc-create.png) | [![Catálogo de plantillas de sistemas operativos](../docs/screenshots/es/lxc-templates.png)](../docs/screenshots/es/lxc-templates.png) |

### Almacenamiento

[![Tipos de almacenamiento, disponibilidad y espacio ocupado](../docs/screenshots/es/storage.png)](../docs/screenshots/es/storage.png)

### Registro de tareas

| Tareas del nodo | Registro de la tarea seleccionada |
| --- | --- |
| [![Tareas del nodo con la hora de inicio y el resultado](../docs/screenshots/es/tasks.png)](../docs/screenshots/es/tasks.png) | [![Registro del arranque de un contenedor](../docs/screenshots/es/task-detail.png)](../docs/screenshots/es/task-detail.png) |

### Configuración

[![Configuración con el selector de idioma, los servidores guardados y la sesión actual](../docs/screenshots/es/settings.png)](../docs/screenshots/es/settings.png)

| Añadir un servidor | Cambiar la dirección de un servidor |
| --- | --- |
| [![Campo de dirección de un servidor nuevo](../docs/screenshots/es/connection-add.png)](../docs/screenshots/es/connection-add.png) | [![Edición de la dirección de un servidor guardado](../docs/screenshots/es/connection-edit.png)](../docs/screenshots/es/connection-edit.png) |

[![Gestión de servidores guardados antes de iniciar sesión](../docs/screenshots/es/server-manager.png)](../docs/screenshots/es/server-manager.png)
