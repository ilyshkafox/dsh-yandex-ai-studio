# Changelog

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