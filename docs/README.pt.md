# dsh-yandex-ai-studio

[English](../README.md) | [Русский](README.ru.md) | [中文](README.zh.md) | [日本語](README.ja.md) | [Español](README.es.md) | [Français](README.fr.md) | [Deutsch](README.de.md) | Português

Plugin de DSH que mostra sua conta Yandex e os limites da sua assinatura AI Studio no
canto inferior esquerdo da barra lateral.

![O painel do plugin no canto inferior esquerdo da barra lateral do DSH](screenshot.png)

## O que mostra

- Nome da conta, e-mail e organização.
- A parcela restante das duas janelas de limites do AI Studio (5 horas e semanal) como
  barras coloridas: verde em 50% ou mais, amarelo de 10% a 50%, vermelho abaixo de 10%.
  Quando a cota esgota por completo (0% restante), a barra é preenchida inteira de
  vermelho.
- O horário de reinício de cada janela (passe o cursor sobre o ícone ⓘ), no seu fuso
  horário local.
- A interface segue o idioma do DSH (Configurações → Geral → Idioma). Os dicionários são
  fornecidos para zh, en, ja, es, fr, de, ru e pt.

## Instalação

- De um diretório local: **Plugins → Add plugin** no DSH e escolha esta pasta.
- Do npm (após a publicação): `dsh plugin add dsh-yandex-ai-studio` ou
  `pnpm add dsh-yandex-ai-studio`.

## Uso

1. Abra o painel do plugin no canto inferior esquerdo da barra lateral e clique no botão
   de entrar (seu rótulo segue o idioma do DSH).
2. A página de login do Yandex abre em uma nova janela do seu navegador padrão. A
   interface do DSH nunca é substituída.
3. Conclua o login; o painel mostra a conta e os limites automaticamente.
4. Se nenhum id de pasta for conhecido, o painel pede um uma vez. Ele é armazenado em
   `yandex-ai-studio.json` dentro do diretório de perfil do DSH.
5. Use o ícone ao lado do nome da conta para sair.

## Dados e tráfego de rede

- O login usa o cliente OAuth público do Yandex `yc.oauth.ai-agents` (PKCE, redirecionamento
  de loopback `http://localhost:1455`).
- O token de login OAuth é persistido no cofre local de credenciais do DSH (legível apenas
  pelo seu usuário do sistema) para que o login sobreviva a atualizações do plugin e
  reinícios do DSH; sair o remove. A rota de modelos usa o mesmo token; o plugin mantém
  uma cópia no cofre e a atualiza no login. Todos os tokens são enviados somente aos
  endpoints do Yandex: userinfo do Cloud OAuth (nome e e-mail da conta), a API de limites
  e o endpoint de modelos do AI Studio, e Resource Manager / Organization Manager (nomes
  da nuvem e da organização, apenas para exibição).
- O endpoint de modelos do AI Studio, a API de limites e a busca de organizações aceitam o
  token OAuth diretamente como Bearer, portanto nenhuma troca de token é necessária.
  Quando o token de login em si expira, apenas um novo login pode substituí-lo: o painel
  mostra então um botão de atualizar (seu rótulo segue o idioma do DSH), e o plugin nunca
  se reautentica sozinho. Os ids de pasta e de nuvem podem continuar sendo lidos do
  arquivo de configuração do Yandex Cloud quando ele está presente.
- A única configuração persistente é o id da pasta.

## Rotas de modelos do DSH (automático)

O plugin registra sua própria rota de provedor pi-ai (`yandex-ai-studio`) para
`https://apps.ai.api.cloud.yandex.net/v1` (OpenAI Chat Completions), portanto os modelos
da sua assinatura AI Studio aparecem no seletor de modelos do DSH sem configuração
manual. A rota usa o cabeçalho `OpenAI-Project: <folder-id>` (id da pasta do painel ou de
`YC_FOLDER_ID`), e o plugin mantém a credencial `YANDEX_AI_STUDIO_API_KEY` com seu token
OAuth de login atual (o endpoint o aceita diretamente). Ela é re-registrada quando o id
da pasta muda ou quando você entra. Se você adicionou esta rota manualmente antes, pode
remover o duplicado.

## Limitações

- O login persiste entre reinícios do DSH e atualizações do plugin (o token OAuth fica no
  cofre local de credenciais); use o ícone de sair para removê-lo.
- A janela de login é aberta pelo processo host do plugin; no Windows o navegador padrão
  é solicitado a abrir uma nova janela para que ela apareça em primeiro plano.
- O nome da organização é resolvido de forma assíncrona após o login. Logo após um
  reinício, o painel mostra o último valor em cache no arquivo de ajustes do perfil
  (`yandex-ai-studio.json`) e o atualiza em segundo plano; na primeira execução,
  antes de a primeira atualização chegar, o e-mail é mostrado abaixo do nome da conta.
