# Интерфейс PVE Desk 1.1.0

[English](../docs/screenshots/README.md) · **Русский** · [Deutsch](GALLERY.de.md) · [Español](GALLERY.es.md) · [简体中文](GALLERY.zh-CN.md)

[О проекте](README.ru.md)

Все 24 снимка сделаны на вымышленных данных. Узел `demo-node-01`, учётная запись `demo@pve`, адреса, отпечаток сертификата, показатели нагрузки и записи журналов заданы специально для галереи. Вывод веб-консоли также смоделирован. Щёлкните по изображению, чтобы открыть его в исходном размере.

## Первый запуск и вход

При первом запуске портативной версии выберите язык интерфейса.

[![Первый запуск портативной версии с выбором одного из пяти языков](../docs/screenshots/portable-language.png)](../docs/screenshots/portable-language.png)

| Добавление первого сервера | Вход на выбранный сервер |
| --- | --- |
| [![Выбор адреса при первом запуске](../docs/screenshots/first-run.png)](../docs/screenshots/first-run.png) | [![Форма входа с демонстрационной учётной записью](../docs/screenshots/login.png)](../docs/screenshots/login.png) |

## Обзор узла

[![Обзор узла, часовой график нагрузки, хранилища и список гостей](../docs/screenshots/overview.png)](../docs/screenshots/overview.png)

## VM и контейнеры

[![Список виртуальных машин и контейнеров](../docs/screenshots/guests.png)](../docs/screenshots/guests.png)

| Фильтр виртуальных машин | Фильтр контейнеров |
| --- | --- |
| [![Список виртуальных машин](../docs/screenshots/filter-qemu.png)](../docs/screenshots/filter-qemu.png) | [![Список контейнеров](../docs/screenshots/filter-lxc.png)](../docs/screenshots/filter-lxc.png) |
| **Карточка VM** | **Подтверждение перезагрузки** |
| [![Ресурсы виртуальной машины](../docs/screenshots/vm-detail.png)](../docs/screenshots/vm-detail.png) | [![Подтверждение перезагрузки виртуальной машины](../docs/screenshots/vm-power.png)](../docs/screenshots/vm-power.png) |

### Карточка контейнера LXC

| Обзор ресурсов и системы | Сетевые интерфейсы и адреса |
| --- | --- |
| [![Обзор контейнера](../docs/screenshots/lxc-overview.png)](../docs/screenshots/lxc-overview.png) | [![Сеть контейнера](../docs/screenshots/lxc-network.png)](../docs/screenshots/lxc-network.png) |
| **Конфигурация LXC** | **Показатели Proxmox** |
| [![Параметры LXC](../docs/screenshots/lxc-config.png)](../docs/screenshots/lxc-config.png) | [![Показатели контейнера](../docs/screenshots/lxc-metrics.png)](../docs/screenshots/lxc-metrics.png) |
| **Редактирование примечания** | **Веб-консоль с примером вывода** |
| [![Редактор примечания](../docs/screenshots/lxc-note.png)](../docs/screenshots/lxc-note.png) | [![Смоделированный вывод терминала контейнера](../docs/screenshots/lxc-terminal.png)](../docs/screenshots/lxc-terminal.png) |

### Создание контейнера

| Параметры нового контейнера | Загрузка шаблона ОС |
| --- | --- |
| [![Создание контейнера из шаблона](../docs/screenshots/lxc-create.png)](../docs/screenshots/lxc-create.png) | [![Каталог шаблонов ОС](../docs/screenshots/lxc-templates.png)](../docs/screenshots/lxc-templates.png) |

## Хранилища

[![Типы хранилищ, доступность и заполнение](../docs/screenshots/storage.png)](../docs/screenshots/storage.png)

## Журнал задач

| Операции на узле | Журнал выбранной операции |
| --- | --- |
| [![Журнал задач](../docs/screenshots/tasks.png)](../docs/screenshots/tasks.png) | [![Вывод операции запуска контейнера](../docs/screenshots/task-detail.png)](../docs/screenshots/task-detail.png) |

## Настройки

[![Настройки с выбором языка интерфейса, сохранёнными серверами и текущим сеансом](../docs/screenshots/connections.png)](../docs/screenshots/connections.png)

| Добавление сервера | Изменение адреса |
| --- | --- |
| [![Адрес нового сервера](../docs/screenshots/connection-add.png)](../docs/screenshots/connection-add.png) | [![Изменение адреса сервера](../docs/screenshots/connection-edit.png)](../docs/screenshots/connection-edit.png) |

[![Управление сохранёнными серверами до входа в учётную запись](../docs/screenshots/server-manager.png)](../docs/screenshots/server-manager.png)
