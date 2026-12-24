# dsh-yandex-ai-studio

English | [Русский](docs/README.ru.md) | [中文](docs/README.zh.md) | [日本語](docs/README.ja.md) | [Español](docs/README.es.md) | [Français](docs/README.fr.md) | [Deutsch](docs/README.de.md) | [Português](docs/README.pt.md)

DSH plugin that shows your Yandex account and AI Studio subscription limits in the
sidebar's bottom-left corner.

![The plugin panel in the DSH sidebar](docs/screenshot.png)

## What it shows

- Account name, e-mail, and organization.
- The remaining share of the two AI Studio rate-limit windows (5-hour and weekly)
  as colored bars: green at 50% and above, yellow from 10% to 50%, red below 10%.
  When the quota is fully used up (0% left), the bar is filled with red entirely.
- The reset time of each window (hover the ⓘ icon), rendered in your local time zone.
- The interface follows the DSH language (Settings → General → Language). Dictionaries
  ship for zh, en, ja, es, fr, de, ru, and pt.

## Installation

- From a local directory: **Plugins → Add plugin** in DSH and pick this folder.
- From npm (once published): `dsh plugin add dsh-yandex-ai-studio` or `pnpm add dsh-yandex-ai-studio`.

## Usage

1. Open the plugin panel at the bottom-left of the sidebar and click the sign-in
   button (its label follows the DSH language).
2. The Yandex login page opens in a new window of your default browser. The DSH
   interface itself is never navigated away.
3. Complete the sign-in; the panel picks up the account and limits automatically.
4. If no folder id is known, the panel asks for your Yandex Cloud folder id once.
   It is stored in `yandex-ai-studio.json` inside the DSH profile directory.
5. Use the icon next to the account name to log out.

## Data and network traffic

- Sign-in uses the public Yandex OAuth client `yc.oauth.ai-agents` (PKCE, loopback
  redirect on `http://localhost:1455`).
- The OAuth sign-in token is persisted in DSH's local credential store
  (readable only by your OS user) so that signing in survives plugin updates
  and DSH restarts; logging out removes it. The same token is what the model
  route uses; the plugin keeps a copy for it in the store and refreshes it on
  sign-in. All tokens are sent only to Yandex endpoints: the Cloud OAuth
  userinfo endpoint (account name and email), the AI Studio usage API and models
  endpoint, and Resource Manager / Organization Manager (cloud and organization
  names, for display).
- The AI Studio models endpoint, the usage API, and the org lookup all accept
  the OAuth sign-in token directly as a Bearer, so no token exchange is
  required. When the sign-in token itself expires, only a fresh sign-in can
  replace it: the panel then shows a Refresh button (label follows the DSH
  language), and the plugin never re-authenticates on its own. Folder and cloud
  ids may still be read from the Yandex Cloud config file when present.
- The only persisted setting is the folder id.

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
- The organization name is resolved asynchronously after sign-in. Right after a
  restart the panel shows the last value cached in the profile settings file
  (`yandex-ai-studio.json`) and refreshes it in the background; on the very first
  run, before the first refresh lands, the e-mail is shown under the account name.