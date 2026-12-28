# Changelog

## v1.3.1

### Изменения

- **Поддержка DSH 0.4.** Плагин больше не блокируется на DSH 0.4:
  `engines.dsh` расширен до `^0.2.2-rc.5 || ^0.3.0-rc.1 || ^0.4.0-rc.1`.
  Все поверхности DSH, которые использует плагин (`webServer`,
  `credentials`, `configEditor`, `profileContext`, схема `providers` у
  `dsh-llm-pi-ai`, слот `sidebar.footer.action`), сверены с 0.4.0-rc.1 и не
  изменились — код плагина не менялся; обновлены только объявление
  совместимости и матрица поддержки в тестах.

### English

- **DSH 0.4 support.** The plugin no longer gets blocked on DSH 0.4:
  `engines.dsh` is widened to `^0.2.2-rc.5 || ^0.3.0-rc.1 || ^0.4.0-rc.1`.
  Every DSH surface the plugin uses (`webServer`, `credentials`,
  `configEditor`, `profileContext`, the `dsh-llm-pi-ai` providers schema, the
  `sidebar.footer.action` slot) was verified against 0.4.0-rc.1 and is
  unchanged — no plugin code changed; only the compatibility declaration and
  the test support matrix were updated.

## v1.3.0

### Изменения

- **Изображения в мультимодельных моделях.** Для **Qwen4 35B A3B** и
  **Qwen3.6 35B** в каталоге включён приём изображений
  (`input: ['text', 'image']`): документация AI Studio и Model Gallery
  описывают их как модели «текст + картинки» (Qwen4 35B A3B — с
  vision-энкодером). GLM 5.4 и DeepSeek V4.1 Flash уже поддерживали
  картинки; Alice AI LLM и YandexGPT Pro — только текст. Новый список
  применяется после перезапуска DSH.
- **Скриншот в README.** Изображение панели плагина добавлено во все 8
  языковых версий README (видно и на странице npm).

### English

- **Image input for multimodal models.** **Qwen4 35B A3B** and **Qwen3.6
  35B** now accept images (`input: ['text', 'image']`): the AI Studio docs
  and the Model Gallery describe them as text+image models (Qwen4 35B A3B
  ships a vision encoder). GLM 5.4 and DeepSeek V4.1 Flash already took
  images; Alice AI LLM and YandexGPT Pro are text-only. The new list
  applies after a DSH restart.
- **Screenshot in the README.** A screenshot of the plugin panel is added
  to all 8 language READMEs (also visible on the npm page).

## v1.2.3

### Изменения

- **Исправлено: выбор папки не сохранялся между перезапусками DSH.**
  Плагин записывал настройки в файл внутри `$DSH_PROFILE_DIR`, но этой
  переменной окружения в хост-процессе DSH не существует — DSH подмешивает
  её только в окружение shell-инструментов модели. В результате путь к файлу
  настроек всегда оказывался пустым, выбранный папка жил только в памяти и
  после перезапуска плагин снова просил выбрать папку. Теперь каталог
  профиля определяется через сервис `profileContext` (штатный способ внутри
  хост-процесса), а загрузка настроек перенесена в `apply()`, где хост-контекст
  уже доступен. На машинах с установленным yc CLI
  (`~/.config/yandex-cloud/config.yaml`) баг был незаметен: folder-id
  подхватывался оттуда как fallback.

### English

- **Fixed: the folder choice was not kept across DSH restarts.** The plugin
  wrote its settings to a file under `$DSH_PROFILE_DIR`, but that environment
  variable does not exist in the DSH host process — DSH injects it only into
  model shell executions. The settings path was therefore always empty, the
  selected folder lived in memory only, and after a restart the plugin asked
  for the folder again. The profile directory is now resolved through the
  `profileContext` service (the standard in-process way), and settings loading
  moved into `apply()`, where the host context is already available. The bug
  was invisible on machines with the yc CLI installed: the folder id was
  picked up from `~/.config/yandex-cloud/config.yaml` as a fallback.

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