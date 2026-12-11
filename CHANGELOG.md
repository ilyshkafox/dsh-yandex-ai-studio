# Changelog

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