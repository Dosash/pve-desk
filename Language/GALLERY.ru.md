# Интерфейс PVE Desk 1.7.0

[English](../docs/screenshots/README.md) · **Русский** · [Deutsch](GALLERY.de.md) · [Español](GALLERY.es.md) · [简体中文](GALLERY.zh-CN.md)

[О проекте](README.ru.md)

Все 32 снимка сделаны на вымышленных данных. На первых шести показан PVE Desk 1.7.0 с локальным тестовым сервером. Нажмите на снимок, чтобы открыть его в полном размере.

## Закреплённые гости в обзоре узла

Звёзды рядом с dns-lab и files-lab закрепляют этих гостей в обзоре.

[![Закреплённые гости в обзоре узла](../docs/screenshots/pinned-guests.png)](../docs/screenshots/pinned-guests.png)

## Резервные копии на выбранном узле

Последний архив files-lab сохранился после ошибки следующего задания. Предупреждение указывает хранилище, к которому у пользователя нет доступа.

[![Резервные копии на выбранном узле](../docs/screenshots/backups.png)](../docs/screenshots/backups.png)

## Открытие консоли ВМ

| Кнопка «Консоль» в карточке работающей ВМ 105 | Смоделированный вывод гостя в отдельном окне консоли ВМ |
| --- | --- |
| [![Кнопка «Консоль» в карточке работающей ВМ 105](../docs/screenshots/vm-console-action.png)](../docs/screenshots/vm-console-action.png) | [![Смоделированный вывод гостя в отдельном окне консоли ВМ](../docs/screenshots/en/vm-console.png)](../docs/screenshots/en/vm-console.png) |

## Уведомления о задачах

> **Операция завершилась ошибкой**
>
> Перезагрузить · VM 105<br>
> Узел pve-lab-01

| Сообщать об ошибках при свёрнутом окне | Журнал, открытый из уведомления об ошибке перезагрузки ВМ |
| --- | --- |
| [![Сообщать об ошибках при свёрнутом окне](../docs/screenshots/notification-settings.png)](../docs/screenshots/notification-settings.png) | [![Журнал, открытый из уведомления об ошибке перезагрузки ВМ](../docs/screenshots/notification-log.png)](../docs/screenshots/notification-log.png) |

## Результаты резервного копирования в 1.2.0

| Успешная копия тестовой ВМ | Ошибка записи при сохранённом предыдущем архиве |
| --- | --- |
| [![Успешная копия тестовой ВМ](../docs/screenshots/vm-backup-success.png)](../docs/screenshots/vm-backup-success.png) | [![Ошибка записи при сохранённом предыдущем архиве](../docs/screenshots/vm-backup-error.png)](../docs/screenshots/vm-backup-error.png) |

## Экраны версии 1.1.0

### Первый запуск и вход

При первом запуске портативной версии выберите язык интерфейса.

[![Первый запуск портативной версии с выбором одного из пяти языков](../docs/screenshots/portable-language.png)](../docs/screenshots/portable-language.png)

| Добавление первого сервера | Вход на выбранный сервер |
| --- | --- |
| [![Выбор адреса при первом запуске](../docs/screenshots/first-run.png)](../docs/screenshots/first-run.png) | [![Форма входа с демонстрационной учётной записью](../docs/screenshots/login.png)](../docs/screenshots/login.png) |

### Обзор узла

[![Обзор узла, часовой график нагрузки, хранилища и список гостей](../docs/screenshots/overview.png)](../docs/screenshots/overview.png)

### VM и контейнеры

[![Список виртуальных машин и контейнеров](../docs/screenshots/guests.png)](../docs/screenshots/guests.png)

| Фильтр виртуальных машин | Фильтр контейнеров |
| --- | --- |
| [![Список виртуальных машин](../docs/screenshots/filter-qemu.png)](../docs/screenshots/filter-qemu.png) | [![Список контейнеров](../docs/screenshots/filter-lxc.png)](../docs/screenshots/filter-lxc.png) |
| **Карточка VM** | **Подтверждение перезагрузки** |
| [![Ресурсы виртуальной машины](../docs/screenshots/vm-detail.png)](../docs/screenshots/vm-detail.png) | [![Подтверждение перезагрузки виртуальной машины](../docs/screenshots/vm-power.png)](../docs/screenshots/vm-power.png) |

#### Карточка контейнера LXC

| Обзор ресурсов и системы | Сетевые интерфейсы и адреса |
| --- | --- |
| [![Обзор контейнера](../docs/screenshots/lxc-overview.png)](../docs/screenshots/lxc-overview.png) | [![Сеть контейнера](../docs/screenshots/lxc-network.png)](../docs/screenshots/lxc-network.png) |
| **Конфигурация LXC** | **Показатели Proxmox** |
| [![Параметры LXC](../docs/screenshots/lxc-config.png)](../docs/screenshots/lxc-config.png) | [![Показатели контейнера](../docs/screenshots/lxc-metrics.png)](../docs/screenshots/lxc-metrics.png) |
| **Редактирование примечания** | **Веб-консоль с примером вывода** |
| [![Редактор примечания](../docs/screenshots/lxc-note.png)](../docs/screenshots/lxc-note.png) | [![Смоделированный вывод терминала контейнера](../docs/screenshots/lxc-terminal.png)](../docs/screenshots/lxc-terminal.png) |

#### Создание контейнера

| Параметры нового контейнера | Загрузка шаблона ОС |
| --- | --- |
| [![Создание контейнера из шаблона](../docs/screenshots/lxc-create.png)](../docs/screenshots/lxc-create.png) | [![Каталог шаблонов ОС](../docs/screenshots/lxc-templates.png)](../docs/screenshots/lxc-templates.png) |

### Хранилища

[![Типы хранилищ, доступность и заполнение](../docs/screenshots/storage.png)](../docs/screenshots/storage.png)

### Журнал задач

| Операции на узле | Журнал выбранной операции |
| --- | --- |
| [![Журнал задач](../docs/screenshots/tasks.png)](../docs/screenshots/tasks.png) | [![Вывод операции запуска контейнера](../docs/screenshots/task-detail.png)](../docs/screenshots/task-detail.png) |

### Настройки

[![Настройки с выбором языка интерфейса, сохранёнными серверами и текущим сеансом](../docs/screenshots/connections.png)](../docs/screenshots/connections.png)

| Добавление сервера | Изменение адреса |
| --- | --- |
| [![Адрес нового сервера](../docs/screenshots/connection-add.png)](../docs/screenshots/connection-add.png) | [![Изменение адреса сервера](../docs/screenshots/connection-edit.png)](../docs/screenshots/connection-edit.png) |

[![Управление сохранёнными серверами до входа в учётную запись](../docs/screenshots/server-manager.png)](../docs/screenshots/server-manager.png)
