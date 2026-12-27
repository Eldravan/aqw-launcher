# AQW Launcher: guia para outro agente

Resumo de como o projeto funciona, como foi feito e como criar plugins. Vale para a versão 1.0.0. A lista completa de funções e eventos fica no [README](README.md).

## 1. O que é

Launcher próprio para AdventureQuest Worlds, feito em Electron. Ele abre o launcher oficial da Artix (9.3.0, um Ruffle modificado) sem alterar o programa deles, e coloca plugins por cima.

**A regra principal do projeto:** tudo que é extra vira plugin, em uma pasta separada. O launcher só oferece a base (eventos, funções e opções).

## 2. Como funciona

```
Motor da Artix  ⇄  Launcher (espelho + ponte)  ⇄  Servidores da Artix
                          ⇅
                       Plugins
```

1. `mirror.js` entrega os arquivos do jogo por um endereço local e troca o endereço dos servidores pelo da ponte.
2. `bridge.js` repassa as mensagens entre o jogo e o servidor, e envia os pedidos dos plugins.
3. `game-state.js` lê as mensagens e mantém inventário, drops e quests. É dele que saem os eventos.
4. `plugins.js` valida as pastas, guarda as opções e confere as permissões.

| Arquivo em `src` | Papel |
| --- | --- |
| `main.js` | Liga tudo: janela, menu, teclas e o ambiente isolado dos plugins |
| `embed.js` | Windows: prende a janela do jogo sobre a do launcher, e o botão sobre o jogo |
| `engine.js` | Abre e fecha o motor da Artix |
| `protocol.js` | Separa e interpreta as mensagens |
| `resume.js` | Acerta a contagem de mensagens quando a conexão é retomada |
| `typing.js` | Windows: percebe `/join` no chat e escreve o nome escolhido com Tab |
| `suggest.js` | Escolhe os mapas que combinam com o texto |
| `wiki-maps.js` | Procura mapas novos na AQW Wiki, quando o jogador pede |
| `quest-log.js` | Registro para testes (`--quest-log`) |

As telas ficam em `ui`: a de abertura (`index.html` e `app.js`), a janela de plugins (`plugins.html` e `plugins.js`) e o botão que a abre (`button.html` e `button.js`). O jogo cobre a janela do launcher inteira, então as duas últimas são janelas próprias. `embed.js` mantém o botão sobre o jogo, no vão do retrato do personagem; o tamanho dele vem de `main.js`.

### Sugestões do /join

O chat fica dentro do programa da Artix, então `typing.js` usa um gancho de teclado do Windows. Limites que não podem mudar: só liga com a conta conectada (depois da senha), só vale com o jogo na frente, guarda o texto só se ele começa com `/j` (do resto, só a quantidade de letras) e nunca aperta Enter. O launcher não consegue ler o chat: ele acompanha as teclas e os cliques para saber o que está escrito lá. Por isso lembra o texto quando o jogador clica fora ou troca de janela, e uma `/` nova recomeça a conta. O plugin não recebe o que foi digitado, só fornece a lista. Antivírus podem desconfiar desse tipo de gancho; o Defender não reclamou nos testes.

### Ícone "sempre aceitar" nos drops

Aparece na lista Custom Drops do jogo, na linha com o mouse, se um plugin ligado tiver uma opção `list` com `"suggest": "drops"`. O jogo só desenha o ✓ e o ✗ nessa linha, então `embed.js` procura as cores dos dois na tela para saber se a lista está aberta e em que altura pôr o ícone. A janela dele deixa o mouse passar, senão o jogo esconderia os botões. O clique vira um clique no ✓ do jogo, e o `getDrop` que o jogo manda em seguida diz qual foi o item. Se a Artix mudar as cores ou o lugar dos botões, ajuste as medidas em `embed.js`.

### Mensagens

- O jogo envia texto separado por `%`: `%xt%zm%acceptQuest%<sala>%<quest>%`.
- O servidor responde quase sempre em JSON: `{"cmd":"ccqr","bSuccess":1,...}`.
- Úteis: `dropItem` (caiu), `getDrop` (aceitar e resposta), `addItems` (ganhou item), `getQuests` (dados), `tryQuestComplete` (entregar) e `ccqr` (resultado).
- Quem decide é o servidor. Enviar um comando é só um pedido.

### Regras das quests

- Diárias, semanais, mensais (`sField`) e únicas (`bOnce`) são entregues uma vez. As outras, até 250 de uma vez.
- Item equipado ou no banco não conta.
- Quests sem itens, com tempo mínimo (`iTime`) ou com escolha de recompensa ficam com o jogador.

## 3. Como criar um plugin

O passo a passo, um exemplo pronto e as listas de opções, funções e eventos estão no [README](README.md#como-criar-um-plugin). Leia antes de escrever o código e use só o que está lá.

Entregue a pasta completa:

- `plugin.json` e `main.js`.
- `README.md`: o que faz, como usar, opções, o que não faz e permissões. Siga o modelo de [aceitar-drops](plugins/aceitar-drops/README.md).
- `icon.svg`: quadrado, simples e legível a 30 pixels, desenhado para o plugin. Não copie arte do jogo. Os que acompanham o launcher têm moldura dourada e fundo escuro; copie a moldura de um deles.

### Cuidados

- Peça só as permissões que usar: `drops`, `quests`, `chat` ou `maps`.
- Uma opção `key` só funciona com o jogo conectado e na frente.
- Se o plugin age sozinho, dê a opção de desligar o automático e usar só a tecla, como fazem `entregar-quest` e `aceitar-drops`.
- Escute `settings` para aplicar mudanças na hora.
- `drops.accept` e `quests.complete` podem falhar: use `try/catch`. O resultado real chega em `drop:result` e `quest:result`.
- O launcher espera entre os pedidos dos plugins, para não derrubar o FPS: 1 segundo, ou o valor da opção `delay` do plugin, se ele tiver uma. A cada pedido, soma também de 100 a 1000 ms sorteados, com os curtos mais comuns (`JITTER` em `bridge.js`). Ele aplica sozinho, não precisa pôr espera no plugin. Completar a mesma quest várias vezes é um pedido só.
- Os limites do jogo continuam valendo, qualquer que seja a espera: 400 ms entre drops e 1250 ms entre quests (`COOLDOWN` em `bridge.js`).
- Guarde o que já foi pedido, para não pedir duas vezes.
- O plugin pode ser ligado no meio do jogo: no início, confira também `drops.list()` ou `quests.list()`.
- Cada plugin roda isolado, sem internet, arquivos nem comandos livres.

### Se a função não existir

Aí muda a base, não o plugin: leia a mensagem em `game-state.js`, emita o evento, libere em `EVENT_PERMISSION` ou em `call()` (`plugins.js`), exponha em `plugin-preload.js`, escreva um teste e documente no README. Mantenha a função específica; não abra envio livre de comandos.

## 4. Como trabalhar

1. **Observe antes de programar.** Abra com `--quest-log`, faça a ação no jogo e leia `quests.log` no perfil. Não adivinhe o formato.
2. **Implemente o mínimo** e rode `npm test`. Os testes ficam em `test/core.test.js` e usam um servidor simulado. Os que começam com "teclas" rodam o `main.js` real de um plugin; use como modelo.
3. **Teste no jogo** com uma conta que possa ser perdida.
4. **Separe o que foi testado do que não foi** e diga isso com clareza.
5. **Publique só com autorização de quem mantém o projeto.**

Comandos:

```
npm install
npm start -- --plugins=plugins
npm test
npm run dist:win
```

| Opção | Para que serve |
| --- | --- |
| `--profile=<pasta>` | Usa outro perfil, bom para testes |
| `--plugins=<pasta>` | Usa outra pasta de plugins |
| `--quest-log` | Grava quests e itens em `quests.log` |
| `--chat-log` | Junto com a anterior, grava também o chat da sala |

### Pastas

| Pasta | O que é |
| --- | --- |
| `src/` | Código do launcher |
| `ui/` | Telas: abertura, janela de plugins e botão. `art/` tem os desenhos (feitos para o launcher, não copiados do jogo) e `fonts/`, a Black Chancery |
| `plugins/` | Plugins que acompanham o launcher. O `README.md` é o hub de download; cada plugin novo ganha uma linha lá |
| `test/` | Testes |

O perfil guarda opções, plugins instalados e login salvo. Nunca publique o conteúdo dele.

### Publicar uma versão

1. Aumente a versão no `package.json` e no `package-lock.json`.
2. Copie o projeto para uma pasta de caminho curto e rode `npm run dist:win` lá.
3. Teste o programa gerado com um perfil vazio.
4. Monte o zip com o instalador, `LEIA-ME.txt` e `plugins/`. Monte também um zip por plugin, com o nome da pasta (`aceitar-drops.zip`) e os arquivos direto na raiz, para o "Extrair Tudo" do Windows criar a pasta certa. Junte as pastas de todos em `todos-os-plugins.zip`. Os botões do [hub](plugins/README.md) apontam para a versão mais recente, então toda versão precisa ter todos esses zips.
5. Envie o código, crie a versão no GitHub e baixe sem login para comparar o arquivo.

## 5. Problemas já resolvidos

| Problema | Causa e solução |
| --- | --- |
| Dois chats sobrepostos no jogo | Usar `Loader4.swf`, como o launcher oficial, e não o `Loader3` |
| Motor trava ao prender a janela | Só mexer na janela com o jogo já carregando, e sem `SetParent` |
| Instalador falha com "could not open file" | Caminho longo demais; gerar em pasta curta |
| Não dá para substituir o programa | O launcher está aberto; feche antes |
| Botão sobre o jogo fica maior que o pedido | O Windows não aceita janela tão pequena; usar uma maior e recortar com `setShape` |
| Clique no botão não faz nada com o jogo na frente | O Windows só entrega o soltar do mouse; usar `mouseup`, não `click` |
| Alt+Enter desencaixa o jogo | O motor estica só a janela dele; o launcher captura a tecla e entra ele mesmo em tela cheia |
| Barra de tarefas aparece em tela cheia | O Chromium encolhe 1 pixel ao perder o foco; `KeepFullScreen` desfaz |

## 6. Limites

- As regras do AQW proíbem programas de terceiros e automação, e usar pode dar ban. Deixe isso claro e teste só com uma conta que possa ser perdida.
- Não digite senhas, não envie mensagens no chat pelo jogador e não feche o jogo dele sem avisar.
- Escreva os textos do launcher em português simples.

## 7. O que falta

- Confirmar o ícone "sempre aceitar" em tela cheia e com a lista cheia de drops. Ele já funcionou no jogo.
- Testar o gancho do `/join` com outros antivírus. As sugestões já funcionaram no jogo.
- Testar no jogo a tecla de coletar drops (F9), vários drops caindo juntos e uma espera (`delay`) diferente da padrão. A tecla de completar quests (F8), a coleta automática e a espera de 1 segundo com o atraso sorteado já funcionaram.
- Testar completar a mesma quest várias vezes, quests diárias e de member, e drops com o inventário cheio.
- Testar no Linux e no PC de outra pessoa.
