# Changelog

## v1.2.2

### Изменения

- **Обновлён список моделей Yandex AI Studio.** Каталог плагина приведён в
  соответствие со страницей документации «Доступные генеративные модели»
  (aistudio.yandex.ru → Документация → Генеративные модели):
  - добавлены **Alice AI LLM**, **YandexGPT Pro 5.1**, **YandexGPT Pro 5** и
    **Qwen4 35B A3B** (контекст 1M);
  - контекст **DeepSeek V4.1 Flash** уточнён до 524 288 токенов — временное
    ограничение из документации (было 512 000);
  - «Alice AI Flash» переименована в **«Alice AI LLM Flash»** — как в
    документации.
  - модели Images API (Alice AI ART) и Realtime API (Speech …) в список не
    входят: плагин регистрирует только чат-модели с OpenAI-совместимым API;
  - Qwen3.6 35B остаётся в списке, но будет отключён 29 января 2027 года.

  Новый список применяется после перезапуска DSH: плагин перезаписывает
  маршрут pi-ai из обновлённого каталога.

### English

- **Refreshed the Yandex AI Studio model list.** The plugin catalogue now
  mirrors the "Available generative models" documentation page:
  - added **Alice AI LLM**, **YandexGPT Pro 5.1**, **YandexGPT Pro 5** and
    **Qwen4 35B A3B** (1M context);
  - **DeepSeek V4.1 Flash** context corrected to 524 288 tokens — the
    documentation's temporary limit (was 512 000);
  - "Alice AI Flash" renamed to **"Alice AI LLM Flash"** to match the docs.
  - Images-API (Alice AI ART) and Realtime-API (Speech …) models are not
    listed: the plugin registers only chat models with an OpenAI-compatible
    API;
  - Qwen3.6 35B stays in the list but is scheduled for deprecation on
    29 January 2027.

  The new list applies after a DSH restart: the plugin rewrites the pi-ai
  route from the updated catalogue.

## v1.2.1

### Изменения

- **Совместимость с DSH 0.3.** `engines.dsh` расширен до
  `^0.2.2-rc.5 || ^0.3.0-rc.1`: плагин снова загружается в DSH 0.3.0-rc.1 и
  продолжает работать на прежних версиях ветки 0.2.x. Код плагина не менялся —
  все используемые поверхности DSH (webServer, credentials, configEditor,
  slots, locale) в версии 0.3.0 остались прежними.

### English

- **DSH 0.3 compatibility.** `engines.dsh` widened to
  `^0.2.2-rc.5 || ^0.3.0-rc.1`: the plugin loads again on DSH 0.3.0-rc.1 and
  keeps working on the earlier 0.2.x releases. No plugin code changed — every
  DSH surface it uses (webServer, credentials, configEditor, slots, locale) is
  unchanged in DSH 0.3.0.

## v1.2.0

### Изменения

- **Вход через уже открытый браузер.** Страница авторизации Яндекса больше не
  открывает новое окно: если браузер уже запущен, она откроется вкладкой в его
  существующем окне (новое окно поднимется, только если инстанса браузера нет).
- **Кнопка входа помечена как авторизация Яндекса.** Подпись — «Войти через
  Яндекс» (и переводы на всех поддерживаемых языках); иконка-кнопка в футере
  сайдбара теперь показывает фирменную красную «Я».
- **Вкладка обратного вызова на языке DSH.** Страница «Вход выполнен»
  рендерится на языке интерфейса DSH (панель передаёт его при запуске входа),
  а не на языке браузера.
- **Автозакрытие вкладки обратного вызова.** После успешного входа вкладка
  пробует закрыться сама (`window.close()`); подсказка «Можно закрыть эту
  вкладку…» показывается, только если браузер запретил автозакрытие.

### English

- Sign-in reuses the already-running browser: the authorize page opens as a
  tab in the existing window instead of a new one.
- The sign-in button is marked as Yandex authentication («Войти через Яндекс»,
  localized in all 8 languages); the sidebar icon button shows the red Yandex «Я».
- The OAuth callback tab renders in the DSH interface language instead of the
  browser's.
- The callback tab now tries to close itself after sign-in; the manual-close
  hint only appears when the browser blocks auto-close.