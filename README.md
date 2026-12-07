# AI Studio: sign-in and limits

DSH plugin that shows your Yandex account and AI Studio subscription limits in the
sidebar's bottom-left corner.

## What it shows

- Account name, e-mail, and organization.
- The remaining share of the two AI Studio rate-limit windows (5-hour and weekly)
  as colored bars: green at 50% and above, yellow from 10% to 50%, red below 10%.
  When the quota is fully used up (0% left), the bar is filled with red entirely.
- The reset time of each window (hover the ⓘ icon), rendered in your local time zone.
- The subscription models (GLM 5.4, DeepSeek V4.1 Flash, Qwen3.6 35B, Alice AI Flash);
  hovering a model name shows its `gpt://` URI. The list is maintained manually from
  the official documentation: the live model-listing endpoint is not available for
  subscription tokens.

## Usage

1. Open the plugin panel at the bottom-left of the sidebar and click **«Войти»**.
2. The Yandex login page opens in a new window of your default browser. The DSH
   interface itself is never navigated away.
3. Complete the sign-in; the panel picks up the account and limits automatically.
4. If no folder id is known, the panel asks for your Yandex Cloud folder id once.
5. Use the icon next to the account name to log out.

## Data and network traffic

- Sign-in uses the public Yandex OAuth client `yc.oauth.ai-agents` (PKCE, loopback
  redirect on `http://localhost:1455`).
- The OAuth sign-in token is persisted in DSH's local credential store
  (`~/.dsh/.credentials.yaml`, readable only by your OS user) so that signing in
  survives plugin updates and DSH restarts; logging out removes it. IAM tokens
  are minted on demand and kept in memory. All tokens are sent only to Yandex
  endpoints: Yandex ID (account info), the AI Studio usage API, and Resource
  Manager / Organization Manager (cloud and organization names, for display).
- If the Yandex Cloud CLI (`yc`) is installed and configured, it is used to mint a
  short-lived IAM token; folder and cloud ids may also be read from the yc config
  file. Otherwise the OAuth token is used directly.
- The only persisted setting is the folder id, stored in `yandex-ai-studio.json`
  inside the DSH profile directory.

## DSH model routes (optional)

The plugin can also feed your AI Studio subscription models into the DSH model
picker. In DSH Settings → Models, declare a custom pi-ai provider route for
`https://apps.ai.api.cloud.yandex.net/v1` (OpenAI Chat Completions) with the
`OpenAI-Project: <folder-id>` header and the subscription models as
`gpt://<folder-id>/<model>/latest` ids. Point the route's credential reference
at `YANDEX_AI_STUDIO_API_KEY`: the plugin then mints a fresh IAM token (via the
`yc` CLI when installed, otherwise by exchanging the panel sign-in token) and
keeps that credential updated every six hours, so model calls never fail on an
expired token.

## Limitations

- Sign-in persists across DSH restarts and plugin updates (the OAuth token is
  kept in the local credential store); use the logout icon to remove it.
- The login window is opened by the plugin host process; on Windows the default
  browser is asked for a new window so that it appears in the foreground.
- The panel interface is currently in Russian only.

---

# AI Studio: вход и лимиты

Плагин DSH: показывает учётную запись Яндекса и лимиты подписки AI Studio в нижнем
левом углу боковой панели.

## Что показывает

- Имя, адрес почты и организация.
- Остаток двух окон лимитов AI Studio (5-часового и недельного) цветными полосами:
  зелёный — от 50%, жёлтый — от 10% до 50%, красный — ниже 10%. Когда лимит
  исчерпан (осталось 0%), полоса заполняется красным целиком.
- Время сброса каждого окна (иконка ⓘ) в вашем часовом поясе.
- Модели подписки (GLM 5.4, DeepSeek V4.1 Flash, Qwen3.6 35B, Alice AI Flash); при
  наведении на название показывается его URI вида `gpt://`. Список ведётся вручную по
  официальной документации: живой эндпоинт списка моделей недоступен для подписочных
  токенов.

## Использование

1. Откройте панель плагина в нижнем левом углу боковой панели и нажмите **«Войти»**.
2. Страница входа Яндекса откроется новым окном браузера по умолчанию — интерфейс
   DSH при этом не заменяется.
3. Завершите вход: панель автоматически покажет аккаунт и лимиты.
4. Если identifier каталога неизвестен, панель один раз запросит identifier
   каталога Yandex Cloud.
5. Выход из аккаунта — иконка рядом с именем.

## Данные и сетевые запросы

- Вход выполняется через публичный OAuth-клиент Яндекса `yc.oauth.ai-agents`
  (PKCE, обратный адрес `http://localhost:1455`).
- OAuth-токен входа сохраняется в локальном хранилище учётных данных DSH
  (`~/.dsh/.credentials.yaml`, читается только вашим ОС-пользователем), чтобы
  вход переживал обновления плагина и перезапуски DSH; выход из аккаунта его
  удаляет. IAM-токены выпускаются по требованию и хранятся только в памяти.
  Все токены отправляются только в эндпоинты Яндекса: Yandex ID (данные
  аккаунта), API лимитов AI Studio, Resource Manager / Organization Manager
  (имена облака и организации — для отображения).
- Если установлен и настроен Yandex Cloud CLI (`yc`), он используется для выпуска
  короткоживущего IAM-токена; identifier'ы каталога и облака также могут читаться
  из его конфигурации. Иначе используется OAuth-токен напрямую.
- Единственная сохраняемая настройка — identifier каталога; она хранится в файле
  `yandex-ai-studio.json` в каталоге профиля DSH.

## Маршруты моделей DSH (опционально)

Плагин умеет подключать модели вашей подписки AI Studio к выбору моделей в DSH.
В настройках DSH (Models) создайте свой маршрут pi-ai для
`https://apps.ai.api.cloud.yandex.net/v1` (OpenAI Chat Completions) с заголовком
`OpenAI-Project: <folder-id>` и моделями подписки в виде id
`gpt://<folder-id>/<модель>/latest`. Укажите для маршрута учётную запись
`YANDEX_AI_STUDIO_API_KEY` — тогда плагин будет выпускать свежий IAM-токен (через
CLI `yc`, если он установлен, иначе обменом токеном входа из панели) и обновлять
эту учётную запись каждые шесть часов, чтобы запросы к моделям не падали из-за
истёкшего токена.

## Ограничения

- Вход переживает перезапуски DSH и обновления плагина (OAuth-токен хранится в
  локальном хранилище учётных данных); чтобы удалить его — выйдите из аккаунта.
- Окно входа открывает процесс-хост плагина; в Windows браузеру передаётся запрос
  на новое окно, чтобы оно появилось поверх остальных окон.
- Интерфейс панели пока на русском языке.