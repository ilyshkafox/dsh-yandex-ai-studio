# dsh-yandex-ai-studio

[English](../README.md) | [Русский](README.ru.md) | [中文](README.zh.md) | [日本語](README.ja.md) | Español | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md)

Plugin de DSH que muestra tu cuenta de Yandex y los límites de tu suscripción de AI
Studio en la esquina inferior izquierda de la barra lateral.

![El panel del plugin en la esquina inferior izquierda de la barra lateral de DSH](screenshot.png)

## Qué muestra

- Nombre de la cuenta, correo electrónico y organización.
- La parte restante de las dos ventanas de límite de AI Studio (5 horas y semanal)
  como barras de color: verde por encima del 50%, amarillo del 10% al 50%, rojo por
  debajo del 10%. Cuando la cuota se agota por completo (0% restante), la barra se
  rellena de rojo entero.
- La hora de restablecimiento de cada ventana (pasa el cursor por el icono ⓘ), en tu
  zona horaria local.
- La interfaz sigue el idioma de DSH (Configuración → General → Idioma). Los
  diccionarios se incluyen para zh, en, ja, es, fr, de, ru y pt.

## Instalación

- Desde un directorio local: **Plugins → Add plugin** en DSH y elige esta carpeta.
- Desde npm (una vez publicado): `dsh plugin add dsh-yandex-ai-studio` o
  `pnpm add dsh-yandex-ai-studio`.

## Uso

1. Abre el panel del plugin en la esquina inferior izquierda de la barra lateral y
   pulsa el botón de inicio de sesión (su etiqueta sigue el idioma de DSH).
2. La página de inicio de sesión de Yandex se abre en una ventana nueva de tu
   navegador predeterminado. La interfaz de DSH nunca se reemplaza.
3. Completa el inicio de sesión; el panel muestra la cuenta y los límites
   automáticamente.
4. Si no se conoce el id de la carpeta, el panel lo pide una vez. Se guarda en
   `yandex-ai-studio.json` dentro del directorio de perfil de DSH.
5. Usa el icono junto al nombre de la cuenta para cerrar sesión.

## Datos y tráfico de red

- El inicio de sesión usa el cliente OAuth público de Yandex `yc.oauth.ai-agents`
  (PKCE, redirección de bucle `http://localhost:1455`).
- El token de inicio de sesión OAuth se conserva en el almacén local de credenciales
  de DSH (legible solo para tu usuario del sistema) para que el inicio de sesión
  sobreviva a las actualizaciones del plugin y a los reinicios de DSH; cerrar sesión
  lo elimina. La ruta de modelos usa el mismo token; el plugin guarda una copia en el
  almacén y la refresca al iniciar sesión. Todos los tokens se envían solo a endpoints
  de Yandex: userinfo de Cloud OAuth (nombre y correo de la cuenta), la API de límites
  y el endpoint de modelos de AI Studio, y Resource Manager / Organization Manager
  (nombres de la nube y de la organización, solo para mostrar).
- El endpoint de modelos de AI Studio, la API de límites y la búsqueda de organizaciones
  aceptan el token OAuth directamente como Bearer, por lo que no se requiere intercambio
  de tokens. Cuando el token de inicio de sesión mismo caduca, solo un inicio de sesión
  nuevo puede reemplazarlo: el panel muestra entonces un botón de actualizar (su etiqueta
  sigue el idioma de DSH), y el plugin nunca se reautentica por su cuenta. Los ids de
  carpeta y de nube pueden seguir leyéndose del archivo de configuración de Yandex Cloud
  cuando está presente.
- El único ajuste persistente es el id de la carpeta.

## Rutas de modelos de DSH (automático)

El plugin registra su propia ruta de proveedor pi-ai (`yandex-ai-studio`) para
`https://apps.ai.api.cloud.yandex.net/v1` (OpenAI Chat Completions), por lo que los
modelos de tu suscripción de AI Studio aparecen en el selector de modelos de DSH sin
configuración manual. La ruta usa la cabecera `OpenAI-Project: <folder-id>` (id de
carpeta del panel o de `YC_FOLDER_ID`), y el plugin mantiene la credencial
`YANDEX_AI_STUDIO_API_KEY` con tu token OAuth de inicio de sesión actual (el endpoint
la acepta directamente). Se vuelve a registrar cuando cambia el id de la carpeta o cuando
inicias sesión. Si añadiste esta ruta a mano antes, puedes eliminar el duplicado.

## Limitaciones

- El inicio de sesión persiste entre reinicios de DSH y actualizaciones del plugin (el
  token OAuth se guarda en el almacén local de credenciales); usa el icono de cerrar
  sesión para eliminarlo.
- La ventana de inicio de sesión la abre el proceso host del plugin; en Windows se pide
  al navegador predeterminado una ventana nueva para que aparezca en primer plano.
- El nombre de la organización se resuelve de forma asíncrona después del inicio de
  sesión. Justo después de un reinicio el panel muestra el último valor guardado en
  caché en el archivo de ajustes del perfil (`yandex-ai-studio.json`) y lo refresca
  en segundo plano; en la primera ejecución, antes de que llegue el primer refresco,
  se muestra el correo electrónico bajo el nombre de la cuenta.
