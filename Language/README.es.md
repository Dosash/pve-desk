# PVE Desk

[English](../README.md) · [Русский](README.ru.md) · [Deutsch](README.de.md) · **Español** · [简体中文](README.zh-CN.md)

PVE Desk es un cliente de escritorio independiente para Proxmox VE en Windows x64. Desde una misma ventana puedes supervisar la carga del nodo, administrar máquinas virtuales y crear contenedores LXC. La interfaz está disponible en español, inglés, ruso, alemán y chino simplificado.

[![Resumen de un nodo de ejemplo con uso de CPU y memoria, almacenamiento y sistemas invitados](../docs/screenshots/es/pinned-guests.png)](GALLERY.es.md)

[Ver las 32 capturas de pantalla](GALLERY.es.md). Las direcciones, cuentas, métricas y entradas del registro que aparecen en la galería son ficticias. La galería indica la versión de cada grupo de capturas.

## Instalación

1. Descarga el instalador de Windows (`PVE-Desk-Setup-<versión>-x64.exe`) o el ZIP portátil (`PVE-Desk-Portable-<versión>-x64.zip`) y el archivo `SHA256SUMS.txt` desde la [última versión](https://github.com/Dosash/pve-desk/releases/latest).
2. Para verificar la descarga, ejecuta `Get-FileHash .\PVE-Desk-Setup-1.8.0-x64.exe -Algorithm SHA256` en PowerShell con el nombre del archivo que has descargado. Compara el resultado con la entrada correspondiente en `SHA256SUMS.txt`. El instalador de la versión 1.8.0 se distribuye sin firma digital.
3. Elige el idioma en el instalador. Para usar la versión portátil, extrae todo el ZIP en una carpeta con permiso de escritura y abre `PVE Desk.exe`. Elige tu idioma en el primer inicio. El perfil se guarda junto al ejecutable, en la carpeta `data/`. Al abrir la aplicación por primera vez, introduce el nombre de host o la dirección IP de tu nodo Proxmox VE. El puerto predeterminado es el 8006. También puedes indicar un puerto o introducir una URL HTTPS completa.
4. Inicia sesión con tu cuenta de Proxmox. Si omites el dominio de autenticación, PVE Desk añade `@pam` al nombre de usuario. Si tu cuenta usa TOTP, introduce el código actual de tu aplicación de autenticación cuando se te solicite. Para otros segundos factores, utiliza la interfaz web de Proxmox.

Para actualizar, abre la nueva versión desde **Actualización** y compara el SHA-256 del archivo descargado con su entrada en `SHA256SUMS.txt`. Cierra la copia que vas a actualizar. Si está minimizada, usa el menú de la bandeja. Para actualizar una copia instalada, ejecuta el nuevo instalador. Si vienes de la versión 1.6.0 o una anterior, antes de ejecutarlo cierra por esta vez todas las demás copias de PVE Desk, incluidas las portátiles en la bandeja. Así, el desinstalador anterior podrá terminar de forma segura. Para una copia portátil, extrae el ZIP en una carpeta nueva y vacía con permiso de escritura y copia toda la carpeta `data/` anterior junto al nuevo EXE. Inícialo con la misma cuenta de Windows y conserva la carpeta anterior hasta comprobar que aparecen tus servidores y ajustes guardados.

[![Cinco idiomas disponibles en el primer inicio de la versión portátil](../docs/screenshots/es/portable-language.png)](../docs/screenshots/es/portable-language.png)

## Resumen del nodo y de los sistemas invitados

El resumen muestra las métricas del nodo, el uso del almacenamiento y los invitados fijados. Pulsa la estrella para fijar un invitado. Si no has fijado ninguno, verás los cinco primeros. En un clúster puedes cambiar de nodo desde la cabecera sin salir de la vista actual.

Pasa el puntero por el gráfico de la última hora para ver la hora de cada medición y el uso de CPU y RAM. Con `Tab` seleccionas el gráfico, con las flechas recorres las mediciones y con `Inicio` y `Fin` saltas a la primera y a la última. Las mediciones en tiempo real completan el historial de Proxmox entre actualizaciones.

La mayoría de las vistas, las fichas abiertas y los registros de tareas en curso se actualizan cada segundo, la lista de copias cada minuto y los ajustes al abrirlos o manualmente. **Actualizar** solicita datos al instante. Cada consulta espera a que termine la anterior. Al ocultar la ventana en la bandeja del sistema, se pausan las consultas de la página y del diálogo. Ambas se reanudan al abrirla. Si se pierde la conexión, la aplicación reintenta las consultas hasta recuperar el ritmo habitual.

En las listas de invitados, copias y tareas, `Ctrl+F` lleva al campo de búsqueda y `Esc` lo vacía.

- En **Máquinas virtuales y contenedores**, busca por nombre, ID o etiqueta, filtra por estado o muestra solo los invitados fijados. Pulsa el encabezado para ordenar por nombre, ID, uso de CPU o cantidad de RAM utilizada.
- En **Copias de seguridad** verás el último archivo disponible y el último intento de cada invitado. Filtra los intentos fallidos y abre su registro. Hay filtros separados para **Sin copias visibles** y **Datos incompletos**.
- En **Registro de tareas** puedes consultar la duración, buscar por operación, ID o usuario y filtrar por resultado. Si pulsas una notificación mientras rellenas un formulario, el registro se abrirá al cerrar el diálogo.

Desde la ficha del invitado puedes iniciarlo, apagarlo de forma ordenada o reiniciarlo. Al confirmar, se abre el registro. **Abrir en Proxmox** abre el invitado en tu navegador predeterminado. En una VM QEMU en ejecución, **Consola** abre noVNC en otra ventana con tu sesión actual. Necesitas el permiso `VM.Console` para esa VM.

### Máquinas virtuales y contenedores

[![Máquinas virtuales y contenedores con sus ID, estado y consumo de memoria](../docs/screenshots/es/guests.png)](../docs/screenshots/es/guests.png)

### Almacenamiento

[![Tipo, disponibilidad y espacio ocupado en cada almacenamiento](../docs/screenshots/es/storage.png)](../docs/screenshots/es/storage.png)

### Registro de tareas

[![Tareas del nodo con la hora de inicio, el usuario y el resultado](../docs/screenshots/es/tasks.png)](../docs/screenshots/es/tasks.png)

## Ficha del contenedor LXC

En **Máquinas virtuales y contenedores**, selecciona **Contenedores** y abre un contenedor LXC. En **Resumen** se muestran el uso de recursos y las notas. Pulsa **Editar** para modificar o borrar las notas en Proxmox. En **Red** puedes ver la configuración de red y las direcciones IP actuales del contenedor cuando está en ejecución.

| Resumen | Red |
| --- | --- |
| [![Notas, uso de recursos y datos del sistema del contenedor LXC](../docs/screenshots/es/lxc-overview.png)](../docs/screenshots/es/lxc-overview.png) | [![Interfaces, direcciones IP y configuración de red del contenedor LXC](../docs/screenshots/es/lxc-network.png)](../docs/screenshots/es/lxc-network.png) |

En **Configuración del contenedor** aparecen los parámetros LXC y las métricas a los que tiene acceso tu cuenta. **Consola** abre un terminal para el contenedor en ejecución en otra ventana de PVE Desk y utiliza tu sesión actual de Proxmox.

Para crear un contenedor, pulsa **Crear contenedor**. Selecciona una plantilla de sistema operativo y el almacenamiento, introduce un nombre de host y configura los recursos y la red. PVE Desk propone un ID libre y crea un contenedor LXC sin privilegios. Marca **Iniciar después de crear** para arrancarlo de inmediato. El registro de la tarea muestra el progreso y el resultado. Si el nodo aún no tiene plantillas, el formulario ofrece descargar una del catálogo de Proxmox.

## Configuración

[![Configuración de las notificaciones con la ventana minimizada](../docs/screenshots/es/notification-settings.png)](../docs/screenshots/es/notification-settings.png)

Al añadir un servidor con un certificado autofirmado, PVE Desk muestra su huella digital SHA-256. Compárala con la huella del nodo antes de confirmar. El cliente guarda la huella por separado para cada dirección y la verifica antes de enviar las credenciales. Si cambia el certificado, selecciona **Añadir servidor** en la pantalla de inicio de sesión, introduce la misma dirección y verifica la nueva huella.

PVE Desk utiliza la contraseña para iniciar sesión. Para recuperar la sesión, guarda un ticket de sesión cifrado del servidor seleccionado en el perfil de la aplicación para tu cuenta de Windows. Al cerrar sesión desde la esquina inferior izquierda, se elimina el ticket y vuelves a la pantalla de acceso. En la parte superior puedes elegir un servidor guardado o añadir otro.

En **Configuración** puedes cambiar el idioma y administrar los servidores y el comportamiento de la ventana.

- Para añadir un servidor, introduce su dirección y pulsa **Guardar**. Estará disponible la próxima vez que inicies sesión. La sesión actual seguirá abierta.
- Para cambiar de servidor, pulsa **Conectar**. PVE Desk cierra la sesión actual y abre el formulario de acceso del servidor seleccionado.
- Puedes cambiar una dirección y verificar su certificado o eliminar un servidor guardado de este equipo. Cambiar o eliminar el servidor de la sesión actual te devuelve a la pantalla de acceso. Si la dirección antigua ya no responde, elige **Configuración** en la lista de servidores de esa pantalla.
- Por defecto, al cerrar la ventana, PVE Desk pregunta si quieres minimizar la aplicación a la bandeja del sistema o salir. Aquí puedes fijar una de las dos opciones. Haz clic en el icono de la bandeja para recuperar la ventana o utiliza su menú para salir de la aplicación.
- Con la ventana minimizada u oculta en la bandeja, Windows avisa si falla una operación de encendido, apagado o reinicio, la creación de un contenedor o la descarga de una plantilla iniciada desde PVE Desk. Haz clic en el aviso para abrir el registro de esa tarea. En los ajustes puedes incluir los resultados satisfactorios o desactivar las notificaciones.

## 💖 Apoyar al desarrollador

Si PVE Desk te ha resultado útil, puedes enviarme una propina como agradecimiento.

[CloudTips](https://pay.cloudtips.ru/p/894f4248) (tarjeta)

## Compilar desde el código fuente

[Guía de contribución](../CONTRIBUTING.md)

En Windows, instala Node.js 24 y npm. Ejecuta estos comandos desde la raíz del proyecto.

```powershell
npm ci
npm start
```

Ejecuta `npm run dist` para crear el instalador y el ZIP portátil en `dist/` y la aplicación desempaquetada en `dist/win-unpacked`. Tanto la primera ejecución desde el código fuente como la primera compilación requieren conexión a Internet para descargar Electron y las herramientas de empaquetado.

## Licencia

El código fuente de PVE Desk se distribuye bajo la [licencia MIT](../LICENSE). Electron, Lucide, Inter y morphdom se distribuyen con sus respectivas licencias. PVE Desk se desarrolla de forma independiente del equipo de Proxmox.
