# Инструкция по запуску проекта

Ниже пошаговая инструкция, которая повторяет путь, по которому мы запустили проект.

## 1) Перейти в директорию проекта

```bash
cd /Users/andreymorkovin/experiments/hotkey-translator-electron
```

## 2) Проверить версию Node из `.nvmrc`

В проекте зафиксирована версия Node в файле `.nvmrc`:

```bash
cat .nvmrc
```

Ожидаемое значение:

```text
v23.7.0
```

## 3) Убедиться, что `nvm` доступен и переключиться на нужную версию

Если `nvm` не доступен как команда в текущей shell-сессии, его нужно подгрузить:

```bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
```

Переключение на версию из `.nvmrc`:

```bash
nvm use
```

Проверка:

```bash
node -v
npm -v
```

Ожидается `node v23.7.0`.

## 4) Установить зависимости

```bash
npm ci
```

Важно: `npm ci` устанавливает зависимости строго по `package-lock.json` и дает воспроизводимую установку.

## 5) Запустить приложение

```bash
npm start
```

После запуска должна появиться иконка в системном трее (macOS menu bar).

## 6) Выдать права macOS (обязательно при разработке)

Эмуляция нажатий клавиш выполняется через AppleScript (`osascript` + `System Events`).
`osascript` запускается из процесса **Electron**, поэтому macOS проверяет права именно у него — права у терминала не помогут.

Без этого при нажатии хоткея возникнет ошибка:
```
osascript is not allowed to send keystrokes. (1002)
```

> **Только при разработке.** В production-сборке (`npm run dist`) macOS сама покажет системный диалог с запросом прав при первом запуске.

**Как добавить `Electron.app` в Accessibility (один раз после `npm ci`):**

1. Открой `System Settings → Privacy & Security → Accessibility`
2. Нажми кнопку `+`
3. В Finder нажми `Cmd+Shift+G` и введи путь:
   ```
   <путь-к-проекту>/node_modules/electron/dist
   ```
   Например:
   ```
   /Users/your_name/experiments/hotkey-translator-electron/node_modules/electron/dist
   ```
4. Выбери `Electron.app` и нажми **Open**
5. Убедись, что переключатель напротив `Electron.app` **включён**
6. Перезапусти приложение (`npm start`)

Это нужно сделать один раз. Если переустановить зависимости (`npm ci`), шаги придётся повторить — `node_modules` пересоздаётся и macOS теряет ссылку на старый бинарник.

### Проблема: разрешение сбрасывается при каждом запуске

Если переключатель Accessibility для `Electron.app` приходится включать заново при каждом перезапуске приложения — это вызвано флагом карантина (`com.apple.quarantine`), который macOS автоматически проставляет на файлы, установленные через npm.

Из-за этого флага macOS считает бинарник «подозрительным» и сбрасывает TCC-разрешения (Transparency, Consent, and Control) при каждом запуске.

**Решение — снять флаг карантина с `Electron.app`:**

```bash
xattr -dr com.apple.quarantine /path/to/project/node_modules/electron/dist/Electron.app
```

Например:

```bash
xattr -dr com.apple.quarantine /Users/your_name/experiments/hotkey-translator-electron/node_modules/electron/dist/Electron.app
```

После этого:
1. Переключи флажок Accessibility для `Electron.app`: выключи и снова включи (один раз)
2. Перезапусти приложение

Разрешение больше не будет сбрасываться. Если выполнить `npm ci`, команду нужно повторить — `node_modules` пересоздаётся и флаг карантина появляется снова.

## 7) Остановка приложения

Если приложение запущено из терминала, остановить можно `Ctrl+C` в том же окне терминала.
