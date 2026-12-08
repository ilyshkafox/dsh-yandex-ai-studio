# AI Studio: sign-in and limits

DSH plugin that shows your Yandex account and AI Studio subscription limits in the
sidebar's bottom-left corner.

## What it shows

- Account name, e-mail, and organization.
- The remaining share of the two AI Studio rate-limit windows (5-hour and weekly)
  as colored bars: green at 50% and above, yellow from 10% to 50%, red below 10%.
  When the quota is fully used up (0% left), the bar is filled with red entirely.
- The reset time of each window (hover the ⓘ icon), rendered in your local time zone.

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
  (readable only by your OS user) so that signing in survives plugin updates
  and DSH restarts; logging out removes it. The same token is what the model
  route uses; the plugin keeps a copy for it in the store and refreshes it on
  sign-in. All tokens are sent only to Yandex endpoints: Yandex ID (account
  info), the AI Studio usage API and models endpoint, and Resource Manager /
  Organization Manager (cloud and organization names, for display).
- The AI Studio models endpoint and the usage API both accept the OAuth
  sign-in token directly as a Bearer, so no token exchange is required. An IAM
  token is still exchanged via the Yandex IAM API (no external CLI is invoked),
  but only as a best-effort for the optional org lookup. When the sign-in token
  itself expires, only a fresh sign-in can replace it: the panel then shows a
  «Обновить» (Refresh) button, and the plugin never re-authenticates on its own. Folder and
  cloud ids may still be read from the Yandex Cloud config file when present.
- The only persisted setting is the folder id, stored in `yandex-ai-studio.json`
  inside the DSH profile directory.

## DSH model routes (automatic)

The plugin registers its own pi-ai provider route (`yandex-ai-studio`) for
`https://apps.ai.api.cloud.yandex.net/v1` (OpenAI Chat Completions), so your AI
Studio subscription models appear in the DSH model picker with no manual setup.
The route uses the `OpenAI-Project: <folder-id>` header (folder id from the panel
or `YC_FOLDER_ID`), and the plugin keeps the credential `YANDEX_AI_STUDIO_API_KEY`
set to your current OAuth sign-in token (the endpoint accepts it directly). It is
re-registered when the folder id changes or when you sign in. If you added this
route by hand earlier, you can remove the duplicate.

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
  (читается только вашим ОС-пользователем), чтобы вход переживал обновления
  плагина и перезапуски DSH; выход из аккаунта его удаляет. Тот же токен
  используется и маршрутом моделей; плагин держит его копию в этом хранилище и
  обновляет при входе. Все токены отправляются только в эндпоинты
  Яндекса: Yandex ID (данные аккаунта), API лимитов и эндпоинт моделей AI Studio,
  Resource Manager / Organization Manager (имена облака и организации — для отображения).
- Эндпоинт моделей и API лимитов AI Studio принимают OAuth-токен входа напрямую
  как Bearer, поэтому обмен токенов не требуется. IAM-токен по-прежнему
  выпускается через API IAM Яндекса (внешние CLI не вызываются), но только как
  резерв для необязательного определения организации. Когда истекает срок самого
  токена входа, заменить его можно только новым входом: в панели появляется
  кнопка «Обновить», сам плагин авторизоваться заново не пытается.
  Identifier'ы каталога и облака могут также читаться из конфигурации Yandex
  Cloud, если она присутствует.
- Единственная сохраняемая настройка — identifier каталога; она хранится в файле
  `yandex-ai-studio.json` в каталоге профиля DSH.

## Маршруты моделей DSH (автоматически)

Плагин сам регистрирует свой маршрут pi-ai (`yandex-ai-studio`) для
`https://apps.ai.api.cloud.yandex.net/v1` (OpenAI Chat Completions) — модели
подписки AI Studio появляются в выборе моделей DSH без ручной настройки. Маршрут
использует заголовок `OpenAI-Project: <folder-id>` (identifier каталога из панели
или `YC_FOLDER_ID`), а плагин держит учётную запись `YANDEX_AI_STUDIO_API_KEY` в
актуальном OAuth-токене входа (эндпоинт принимает его напрямую). Маршрут
перерегистрируется при смене identifier каталога или входе. Если ранее добавляли
этот маршрут вручную — дубликат можно удалить.

## Ограничения

- Вход переживает перезапуски DSH и обновления плагина (OAuth-токен хранится в
  локальном хранилище учётных данных); чтобы удалить его — выйдите из аккаунта.
- Окно входа открывает процесс-хост плагина; в Windows браузеру передаётся запрос
  на новое окно, чтобы оно появилось поверх остальных окон.
- Интерфейс панели пока на русском языке.