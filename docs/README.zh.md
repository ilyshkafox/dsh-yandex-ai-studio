# dsh-yandex-ai-studio

[English](../README.md) | [Русский](README.ru.md) | 中文 | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | [Português](README.pt.md)

DSH 插件：在侧边栏左下角显示你的 Yandex 账户和 AI Studio 订阅限额。

![DSH 侧边栏左下角的插件面板](screenshot.png)

## 显示内容

- 账户名称、邮箱和组织。
- 两个 AI Studio 限额窗口（5 小时和每周）的剩余比例，以彩色条显示：
  50% 及以上为绿色，10%–50% 为黄色，低于 10% 为红色。限额用尽（剩余 0%）时，
  整条填充为红色。
- 每个窗口的重置时间（悬停 ⓘ 图标），以你的本地时区显示。
- 界面跟随 DSH 语言（设置 → 通用 → 语言）。提供 zh、en、ja、es、fr、de、ru、pt 词典。

## 安装

- 从本地目录：DSH 中 **Plugins → Add plugin** 并选择此文件夹。
- 从 npm（发布后）：`dsh plugin add dsh-yandex-ai-studio` 或 `pnpm add dsh-yandex-ai-studio`。

## 使用

1. 打开侧边栏左下角的插件面板，点击登录按钮（按钮文字跟随 DSH 语言）。
2. Yandex 登录页面会在默认浏览器的新窗口中打开；DSH 界面本身不会被替换。
3. 完成登录；面板会自动显示账户和限额。
4. 如果未知文件夹 id，面板会一次性请求你的 Yandex Cloud 文件夹 id。
   它保存在 DSH 配置目录的 `yandex-ai-studio.json` 中。
5. 使用账户名称旁的图标退出登录。

## 数据与网络流量

- 登录使用公开的 Yandex OAuth 客户端 `yc.oauth.ai-agents`（PKCE，回环回调
  `http://localhost:1455`）。
- OAuth 登录令牌持久保存在 DSH 的本地凭据存储中（仅你的操作系统用户可读），
  因此登录状态能挺过插件更新和 DSH 重启；退出登录会删除它。模型路由使用同一个
  令牌；插件在存储中保留其副本并在登录时刷新。所有令牌仅发送到 Yandex 端点：
  Cloud OAuth userinfo（账户名称和邮箱）、AI Studio 限额 API 和模型端点、
  Resource Manager / Organization Manager（云和名称，仅用于显示）。
- AI Studio 模型端点、限额 API 和组织查询都直接接受此 OAuth 登录令牌作为
  Bearer，因此无需令牌交换。当登录令牌本身过期时，只能重新登录替换：
  面板会显示刷新按钮（文字跟随 DSH 语言），插件不会自行重新认证。
  文件夹和云 id 仍可能在存在时从 Yandex Cloud 配置文件读取。
- 唯一保存的设置是文件夹 id。

## DSH 模型路由（自动）

插件为 `https://apps.ai.api.cloud.yandex.net/v1`（OpenAI Chat Completions）
注册自己的 pi-ai 提供商路由（`yandex-ai-studio`），因此你的 AI Studio 订阅模型
无需手动设置即出现在 DSH 模型选择器中。路由使用 `OpenAI-Project: <folder-id>`
头（来自面板或 `YC_FOLDER_ID` 的文件夹 id），插件将凭据 `YANDEX_AI_STUDIO_API_KEY`
保持为当前 OAuth 登录令牌（端点直接接受它）。当文件夹 id 变化或你登录时，
路由会重新注册。如果你之前手动添加过此路由，可以删除重复项。

## 限制

- 登录状态挺过 DSH 重启和插件更新（OAuth 令牌保存在本地凭据存储中）；
  要删除它请退出登录。
- 登录窗口由插件宿主进程打开；在 Windows 上会请求默认浏览器打开新窗口，
  使其出现在前景。
- 组织名称在登录后异步解析。重启后面板立即显示配置文件（`yandex-ai-studio.json`）中缓存的上一次值，并在后台刷新；首次运行且首次刷新到达前，账户名称下显示邮箱。
