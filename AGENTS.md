# PVE Desk · работа с проектом

Настольный клиент Proxmox VE для Windows x64. Для новой задачи выбери строку в карте ниже. Имена файлов и функций подходят для точечного поиска, например `rg -n 'vmBackupAttempt' app test`. Пользовательские сценарии описаны в [русском README](Language/README.ru.md).

## Команды из корня

| Команда | Когда использовать |
| --- | --- |
| `npm ci` | Установка зависимостей по `package-lock.json`. Используй Node.js 24 и версию npm из поля `packageManager` в `package.json`. |
| `npm start` | Подготовить ресурсы и открыть Electron. Для проверки экранов с данными нужен доступный тестовый Proxmox VE. |
| `npm run check` | Запустить ESLint (`lint`), проверить типы main/preload (`typecheck`), ключи и подстановки четырёх словарей (`check:i18n`). |
| `npm test` | Запустить тесты в `test/` с фиктивными ответами. Они покрывают адреса серверов, настройки, вход и TOTP, сеанс в трее, опрос страниц, чтение API, бэкапы, LXC, консоль, уведомления, IPC, диагностику, переводы, обновления и упаковку. Для одного файла подойдёт `node --test test/console.test.cjs`. |
| `npm run audit:deps` | Проверить зависимости по данным npm audit. Уровни high и critical приводят к ошибке CI. |
| `npm run dist` | Собрать NSIS, portable ZIP и распакованное приложение в `dist/`, проверить файлы ASAR и флаги Electron. |
| `node scripts/check-sign-in.cjs` | В Windows с PowerShell 7 после `dist` пройти вход, работу с диалогами и возврат из трея в EXE из ZIP с фиктивным HTTPS-сервером. |
| `./scripts/check-first-screen.ps1` | В PowerShell 7 после `dist` проверить первые экраны portable и установленного EXE. Запускай в чистой учётной записи Windows, поскольку проверка ставит и удаляет тестовую копию. |

## Где менять

| Задача | С чего начать |
| --- | --- |
| Обзор узла, ВМ, хранилища, задачи | `app/ui/renderer.js` — состояние, страницы, действия и опрос в `refresh()`. В `app/proxmox.cjs` функция `snapshot()` собирает данные для выбранной страницы. |
| Поиск, фильтры и сортировка | `app/ui/lists.js` — общие элементы списков и таблица гостей. Условия отбора копий задаёт `backupPage()` в renderer, задач — `taskPage()` в `app/ui/task-log.js`. Проверки — `test/lists.test.cjs`. |
| Журнал задачи и уведомления | `app/ui/task-log.js` — вывод журнала операции. `app/task-result.js` определяет исход, `app/task-notifications.cjs` следит за задачей и открывает её журнал по щелчку на уведомлении. Проверки — `test/task-notifications.test.cjs` и `test/tray-session.test.cjs`. |
| Адреса серверов, вход, доверие сертификату | `app/ui/connections.js` — список серверов. Форма входа — `loginView()` в renderer. `app/main.cjs` ведёт сеанс, `app/preferences.cjs` хранит настройки, `app/proxmox.cjs` выполняет HTTPS-запросы и проверяет сертификат. |
| Бэкап ВМ | `latestVmBackup()` в `app/proxmox.cjs` ищет доступный архив. `latestBackupAttempt()` в `app/backup-attempt.cjs` определяет результат попытки по задачам vzdump. Отображение — `showGuest()` в renderer, тесты — `test/backup.test.cjs`. |
| Контейнеры LXC | `app/ui/container.js` — карточка, интерфейсы и заметки. Создание и шаблоны — `app/ui/create-container.js` (форма) и `app/create-container.cjs` (параметры и запросы). Окно терминала — `app/console.cjs`. |
| Оформление, иконки | `app/ui/style.css` и `app/ui/index.html`. Список иконок и генерация ресурсов — `scripts/assets.cjs`. Команда `npm run assets` пересоздаёт `app/assets/generated/` и `app/assets/desk.ico`. |
| Переводы | Английский текст служит ключом `tr()`. Словари — `app/i18n/{ru,de,es,zh-CN}.json`. Выбор языка — `app/ui/language.js`, загрузка словаря — `app/language.cjs`. |
| Обновления и выпуск | Проверка версии — `app/releases.cjs` и `test/releases.test.cjs`. Упаковка — `package.json` и `build/installer.nsh`. Для релиза тег `v<версия>` должен совпасть с версией пакета. Шаги CI — `.github/workflows/release.yml`, заметки — `releases/`. |

Для переводов используй `tr('…')` или `tr(condition ? '…' : '…')`. У таблицы, из которой ключ выбирается во время работы, поставь метку перед литералом, как в `const pages = /* i18n-keys */ { overview: ['Node overview', 'layout-dashboard'] }`. Проверка читает строку, первый элемент пары или поле `title` в таблице уведомлений.

## Как проходит действие из интерфейса

Проследи один вызов, например `guestStatus`. В renderer вызов `call('guestStatus', id)` идёт через `window.desk`. Метод объявлен в `app/preload.cjs`, одноимённый обработчик `handle()` в `app/main.cjs` проверяет источник и вызывает API. При добавлении операции сохрани этот путь. UI-скрипты используют общие функции и загружаются в порядке из `app/ui/index.html`. Для нового файла приложения проверь список `build.files` в `package.json`, чтобы файл попал в сборку.

## Что остаётся локально

Для личных заметок используй каталог `.local/` в корне проекта. Он исключён из Git. В профиле Electron (`userData`) файл `connections.json` содержит адреса серверов и отпечатки сертификатов, а `session.bin` — зашифрованный билет сеанса. У portable-версии весь профиль лежит в `data/` рядом с EXE. Для пробы внутри рабочей копии распакуй ZIP в `.local/`.

Для примеров, тестов и скриншотов используй вымышленные данные. Адреса реальных узлов, логины, пароли, билеты, токены и пути пользовательского профиля оставляй за пределами репозитория. Перед коммитом проверь `git diff --cached`, новые изображения просмотри отдельно.
