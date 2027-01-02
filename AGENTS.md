# Doomgate: guia para outro agente

Resumo de como o projeto funciona, como foi feito e como criar plugins. Vale para a versão 1.0.25. A lista completa de funções e eventos fica no [README](README.md).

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
| `translation.js` | Troca os textos do jogo pelos do `textos.json` de um plugin com a permissão `translate` |
| `swf-text.js`, `swf-places.js`, `glossary.js` | Leem e trocam os textos dentro dos arquivos SWF dos mapas e das cutscenes |
| `typing.js` | Windows: percebe `/join` no chat e escreve o nome escolhido com Tab |
| `suggest.js` | Escolhe os mapas que combinam com o texto |
| `place.js` | Onde os menus podem ficar sobre o jogo, sem cobrir a placa do personagem |
| `wiki-items.js` | Procura na AQW Wiki quantos cabem de um item marcado que o jogo ainda não informou |
| `wiki-maps.js` | Procura na AQW Wiki mapas novos, e raros que voltaram, quando o jogador pede |
| `plugin-updater.js` | Atualiza pelo GitHub os plugins que o jogador já tem |
| `plugin-hub.js` | Aba Hub: mostra os plugins publicados e baixa os que o jogador escolher |
| `boot.js` | Primeiro arquivo a rodar: escolhe entre o código instalado e o de uma atualização leve |
| `light.js` | Guarda e confere o código da atualização leve |
| `updater.js` | Atualiza o launcher instalado pelo GitHub, quando o jogador pede |
| `quest-log.js` | Registro para testes (`--quest-log`) |

### Telas e botões

O jogo cobre a janela do launcher inteira. Por isso, tudo que aparece sobre ele é uma janela própria, criada em `main.js`. As páginas ficam em `ui`:

| Arquivos | O que é |
| --- | --- |
| `index.html`, `app.js` | Abertura: escolher o launcher da Artix na primeira vez |
| `plugins.html`, `plugins.js` | Janela de plugins, com as abas Plugins, Hub, Atividade e Launcher |
| `button.html`, `button.js` | Botão redondo, junto do retrato do personagem |
| `config.html`, `config.js` | Os três símbolos no canto de baixo do login: **Novidades**, **Checar atualizações** e **Configurações**. O nome aparece ao passar o mouse |
| `news.html`, `news.js` | Janela de novidades |
| `scene.html`, `scene.js` | Animação do fundo do login |
| `drop.html`, `drop.js` | Ícone "sempre aceitar" nos drops |
| `suggest.html`, `suggest.js` | Lista de mapas do `/join` |
| `nameplate.html`, `nameplate.js` | Moldura na placa do personagem |
| `own-plate.js` | Prepara a imagem de uma moldura do jogador |
| `panel.html`, `panel.js` | Menu de um plugin, que recolhe e expande, só o botão da janela dele, ou o botão flutuante |
| `page.html`, `page.js` | Janela de um plugin, com abas e cartões |
| `mark.html`, `mark.js` | Olho "Acompanhar" na prévia do inventário |
| `skills.html`, `skills.js` | Camada invisível sobre a barra de skills |

A engrenagem do login e o botão redondo abrem a mesma janela de plugins. Quando cada um aparece:

| Tela do jogo | Botão |
| --- | --- |
| Login | Os três símbolos |
| Escolha do servidor | Nenhum |
| Jogando | Redondo |
| Cutscene | Nenhum |

O jogo não avisa em que tela está. `main.js` sabe se a conta está conectada (`view` é `login` ou `jogo`), e `embed.js` procura na tela as cores fixas do painel de login (`Login`) ou do retrato (`Portrait`), algumas vezes por segundo. Só olha com o jogo ou o launcher na frente. Se a Artix mudar uma dessas telas, ajuste os pontos ali.

O palco do jogo mede 960x550 e fica centralizado. As posições usam essas medidas e a escala `min(largura / 960, altura / 550)`, para valer em qualquer tamanho e em tela cheia. O tamanho dos botões vem de `main.js` e a posição, de `embed.js`: mude os dois juntos.

**Telas menores:** os menus com janela própria (plugins e guias) têm uma medida base em `openWindow`, a mesma de `data-size` no HTML. `menuSize`, em `src/place.js`, reduz a janela para caber no palco do jogo com folga, sem tocar nas faixas pretas de um monitor 4:3, e `fit`, em `ui/common.js`, encolhe o conteúdo junto, até 80%. O zoom é só por CSS: o do Electron vale para todas as janelas do mesmo endereço e mudaria os menus sobre o jogo. Para testar sem outro monitor, abra com `--force-device-scale-factor`: em uma tela 1080p, 1.4 imita 1366x768, e 1.757, a mesma com o Windows em 125%.

Na aba Plugins, o botão das duas setinhas (`rescan`) só lê a pasta de novo. Ele não baixa nada.

### Idiomas

O launcher funciona em português e em inglês. `ui/lang.js` vale para as telas e para `src`: os textos ficam em português no código, dentro de `t('...')`, e o inglês de cada um está no dicionário `ENGLISH`. Valores entram com chaves: `t('versão {version}', { version })`. Os textos que já vêm no HTML são trocados pelo próprio `lang.js`.

- **Texto novo para o jogador:** ponha em `t('...')`, com o texto inteiro entre aspas simples, e a tradução no dicionário. Um teste avisa se faltar ou sobrar alguma. Mensagens só do console ficam em português, sem `t`.
- **Qual idioma abre:** português se o Windows estiver em qualquer português; senão, inglês. A escolha feita nas bandeiras (`flags`, em `ui/common.js`) fica em `language`, no `config.json`, e vale mais. A troca é na hora, sem fechar o jogo.
- **Plugins:** o inglês fica no bloco `en` do `plugin.json` (`localize`, em `plugins.js`), e `main.js` do plugin usa `aqw.language?.()`, porque até o Doomgate 1.0.17 ela não existe. Os que acompanham o launcher têm os dois idiomas.
- **Páginas:** cada `README.md` tem um `README.en.md` ao lado, o `CRIAR-NAMEPLATE.md` tem o `CREATE-NAMEPLATE.md`, e os botões em inglês ficam em `assets/en`. Mudou uma, mude a outra. O link de download com a versão está nos dois READMEs.
- Nomes de pasta, de arquivo publicado e de opção não são traduzidos: o atualizador e as opções guardadas dependem deles.

### Sugestões do /join

O chat fica dentro do programa da Artix, então `typing.js` usa um gancho de teclado do Windows. Limites que não podem mudar: só liga com a conta conectada (depois da senha), só vale com o jogo na frente, guarda o texto só se ele começa com `/j` (do resto, só a quantidade de letras) e nunca aperta Enter. O launcher não consegue ler o chat: ele acompanha as teclas e os cliques para saber o que está escrito lá. Por isso lembra o texto quando o jogador clica fora ou troca de janela, e uma `/` nova recomeça a conta. O plugin não recebe o que foi digitado, só fornece a lista. Antivírus podem desconfiar desse tipo de gancho; o Defender não reclamou nos testes.

### Ícone "sempre aceitar" nos drops

Aparece na lista Custom Drops do jogo, na linha com o mouse, se um plugin ligado tiver uma opção `list` com `"suggest": "drops"`. O jogo só desenha o ✓ e o ✗ nessa linha, então `embed.js` procura as cores dos dois na tela para saber se a lista está aberta e em que altura pôr o ícone. `FindRow` olha quatro colunas de cada botão e se contenta com duas, porque o motor do jogo às vezes desenha um entalhe preto na lateral dos botões, conforme o tamanho da janela; e uma leitura que falha sozinha, por até 80 ms, não apaga o ícone. Esperar o jogo desenhar atrasava o ícone, então `embed.js` guarda as linhas já vistas, mostra o ícone na hora e confirma em até 150 ms. O clique só vale com a linha confirmada. A janela dele deixa o mouse passar, senão o jogo esconderia os botões. O clique vira um clique no ✓ do jogo, por mensagens enviadas só à janela dele (`Tap`): **nunca mova nem clique com o mouse do jogador** (`SetCursorPos`, `mouse_event`). As quatro mensagens vão juntas, porque um movimento do mouse no meio desfaz o clique. O `getDrop` que o jogo manda em seguida diz qual foi o item. Se a Artix mudar as cores ou o lugar dos botões, ajuste as medidas em `embed.js`.

### Descrição das skills

O jogo abre um quadro branco com o mouse em cima de uma skill. A opção **Disable ToolTips** do próprio jogo não o tira. Um plugin com a permissão `skills` chama `skills.hideTips`, e `main.js` mostra uma janela quase transparente (opacidade 1/255: com zero, o Windows deixaria o mouse passar) sobre a barra inteira, então vale para qualquer classe. Ela recebe o mouse no lugar do jogo, e `Skills`, em `embed.js`, repassa cada clique ao mesmo ponto, por mensagens (`Press`), e depois põe o mouse do jogo fora do palco. Nada disso move o mouse do jogador.

- **Um clique, um envio:** o clique sai no apertar, visto por `MouseDown`. Um toque muito rápido escapa dele, então a página avisa ao soltar (`tap`), e `skillSent` evita o envio em dobro.
- **Quando liga:** só com o jogo na frente e o retrato à vista. Fora disso, a janela vai para fora da tela.
- A área, 270x43 a partir de `345,485`, está em `embed.js` e em `main.js`: mude os dois juntos.

### Menu de um plugin sobre o jogo

Um plugin com a permissão `panel` manda título e linhas de texto (`cleanPanel`, em `plugins.js`), e `main.js` mostra o menu em uma janela do tamanho exato dele, para não tirar cliques do jogo. Cada plugin tem a sua (`panels`), e as que o jogador ainda não arrastou ficam em coluna (`placePanels`). As medidas ficam em `PANEL`, em `main.js`, e em `style.css`: mude os dois juntos. Nem os menus nem o botão flutuante podem ficar em cima da placa do personagem (`PLATE`, em `place.js`): arrastados para lá, param na borda, e um lugar guardado em cima dela vai para a borda mais perto. Ele aparece junto do retrato. Recolhido ou não (`panelClosed`; recolhido, fica só o ícone do plugin), preso ou não (`panelPinned`) e o lugar para onde o jogador o arrastou (`panelAt`) ficam guardados no perfil, assim como o máximo de cada item (`stacks`), porque o jogo só o informa quando o item aparece. Antes disso, `wiki-items.js` lê "Stacks up to 99" na página do item na wiki; sem número, só cabe um. O do jogo sempre vale mais.

Com a permissão `window`, o plugin manda abas com cartões (`cleanPage`, em `plugins.js`). O ícone dele fica sobre o jogo, em uma janela igual à dos menus, sempre recolhida, e abre `page.html`. Ela e a janela de plugins nunca ficam abertas juntas, porque `embed.js` só conhece uma janela que pode cobrir a placa (`cover`).

O botão flutuante (`TRAY`, em `plugins.js`) é mais um `panel`, com `tray` no lugar das linhas: aberto, vira uma barrinha só de ícones (`drawTray`, em `panel.js`), que cresce para baixo ou, sem espaço, para cima. As medidas ficam em `TRAY_BOX`, em `main.js`, e em `style.css`. Só entram plugins ligados: os que abrem janela ou menu e os que têm uma opção com `quick`, que o clique liga e desliga sem desligar o plugin (`tapTray`). O nome aparece ao passar o mouse, e a janela só abre lugar para ele nessa hora (`tray-hint`): o resto do clique é do jogo. A ordem é a do jogador, que arrasta os ícones (`sortTray`). Solto depois de um arrasto, o botão desliza até o lado mais perto (`glide`). Quem está nele (`inTray`) e tem janela não mostra ícone próprio na tela. Quem tem menu continua nela, aberto ou recolhido, e o clique na barrinha só o esconde ou mostra (`panelHidden`). O jogador tira um plugin dele nas opções do plugin, e o esconde inteiro na aba Launcher.

As janelas abrem e fecham com `fade.js`, que muda a opacidade aos poucos. Pergunte `fade.open`, e não `isVisible()`, para saber se uma está aberta: fechando, ela ainda é visível. Em uma cutscene, use `cut()`, que some na hora.

### Olho na prévia do inventário

Clicar em um item do inventário não avisa o servidor. Com um plugin que tenha uma lista `"suggest": "items"`, `preview.js` abre um processo que olha a tela depressa depois de um clique e pouco no resto do tempo (`Rest`): `Count` acha a coluna de botões da prévia pelo contorno preto, e o leitor de texto do Windows lê o nome ao lado, em uns 10 ms, só quando a imagem muda. `findItem` aceita o nome só se ele bater com um item do jogador. O leitor come pedaços de alguns nomes, por isso a quantidade escrita embaixo também conta. A coluna tem três ou quatro botões e cresce para cima; o olho fica no topo dela, com contorno marrom para não ser contado.

### Moldura na placa do personagem

Um plugin com a permissão `nameplate` escolhe uma imagem da pasta dele, e o launcher a desenha em uma janela própria sobre a placa. Nada é enviado à Artix, e o mouse passa direto para o jogo.

- **Medidas:** a imagem ocupa o canto de 215x104 do palco, a partir de `0,0`. O retrato tem centro em `49.1,48.3` e raio livre de 30.4; o interior da placa vai de `88.2,24` a `200.3,80.7`.
- **Nada do jogo pode ser coberto:** a classe `.plate`, em `style.css`, recorta de qualquer moldura o nosso botão, a caveira, a carta, o "!", o nível e a bolsa de drops. O interior da placa e o rosto dependem do desenho. A janela do botão redondo fica sempre por cima.
- **Bolsa de drops:** só aparece às vezes, embaixo do retrato. A classe `.plate` abre um furo pequeno em `51,86.5`, por onde `HasBag` vê a cor dela e avisa a página para abrir o recorte. Com um guia em cima desse ponto, `HasBag` repete a última resposta: antes, o recorte fechava e a moldura tapava a bolsa.
- **Quando aparece:** a moldura cobre os pontos de `Portrait`, então, com ela ligada, vale a lista `Framed`, só com pontos que nenhuma moldura pode cobrir. Se mudar um desenho, deixe sem nada a área de `88.8,31` a `197.4,79.7` (acima de `y=48`, só até `x=187`): é onde o detector mede. `embed.js` olha a tela a cada 50 ms e muda só a opacidade, para ela sumir logo quando uma cutscene começa.
- **Janelas do jogo na placa:** `WindowCorner` acha as de borda marrom, como a Mailbox, e a moldura some só atrás delas. As que começam em cima do retrato, como o banco, ficam com `LeftWindow`. A procura vem antes da do menu, porque o fundo escuro de uma janela parece o dele. `LowWindow` cuida das que só cobrem a parte de baixo: Class Overview, lista de quests, mapa do mundo (a ponta direita) e os submenus Emotes e Exclamations do balão do chat. Se algo desconhecido cobrir dois destes três, a carta, a vida e o "!", a moldura some inteira.
- **Travel Menu minimizado:** vira um ícone vermelho no canto, onde fica o botão de plugins. `HasPin` o acha, a moldura abre espaço e o botão vai para o lado até o ícone sumir, com ou sem moldura. Ela só olha pontos que nenhuma moldura cobre: o dourado escuro das molduras é igual ao marrom da borda, e o corte ficava piscando. O jogo clareia o ícone com o mouse em cima, em degradê, então `Pinned` aceita uma faixa de cores e procura a listra clara em vários pontos: uma cor exata falhava em alguns tamanhos de janela, e o botão mudava de lugar com o mouse parado. O botão só volta ao lugar normal quando o Travel Menu fecha, e troca de lugar enquanto está escondido.
- **Efeitos:** o plugin manda uma lista (`pulse`, `shine`, `embers`, `glow`, `flame`), `cleanEffects` confere os valores e `nameplate.js` desenha por cima da imagem, a uns 24 quadros por segundo. `pulse`, `shine` e `glow` só pintam em cima do desenho, `embers` só acima de `y=20` e `flame`, de `y=25.2`: um efeito nunca pode passar na área que o detector mede nem na frente do que o jogo escreve. Uma imagem do plugin com o nome terminado em `-animada.png` mostra os próprios quadros, sem efeito, como a Legion DoomKnight; ela também precisa ter até 1 MB, e o primeiro quadro é o que aparece até o Doomgate 1.0.14, então comece por um calmo. `syncMotion`, em `main.js`, para a animação quando a moldura não está à vista ou o jogo não está na frente.
- **Dois cortes:** o da página (`nameplate.js`, mensagem `cut`) é suave: some em 70 ms e volta em 130 ms. O da janela (`SetWindowRgn`) é seco. O suave começa no palpite, antes de o jogo desenhar; o seco só entra com a peça já na tela, para a moldura nunca ficar na frente dela. Use os dois: só a página atrasa uns quadros e pisca, só a janela some de repente.
- **Molduras do jogador:** uma opção `choice` com `"own": "nameplate"` (só vale com a permissão `nameplate`) ganha os botões Adicionar, Adicionar animada, Remover e Guia. `ui/own-plate.js` tira o fundo rosa, recorta a faixa da placa, põe o painel no lugar se a imagem inteira veio deslocada ou menor (`placePanel`), acha os cinco círculos que a IA desenhou (`findRings`) e puxa cada um para o lugar de `HOLES`, os mesmos do recorte `.plate` em `ui/style.css` (`alignRings`), e corta, em `clearPlate`, o que cobriria o nome, as barras, o rosto e os pontos que `embed.js` mede; se mudar um ponto do detector, confira essa função. O PNG pronto, de 1075x520, fica em `minhas-nameplates/<plugin>`, no perfil, e continua quando o plugin é atualizado. A animada é um arquivo do jogador (APNG, WebP ou GIF), nunca um efeito nosso: vira um PNG animado de 645x312, com até 60 quadros, em `<nome>-animada.png`, que `ui/nameplate.js` abre com `ImageDecoder`. O valor da opção é `minha:<nome>`, e `aqw.nameplate.show` aceita `minha:<nome>` como imagem. O guia para criar é [CRIAR-NAMEPLATE.md](plugins/moldura/CRIAR-NAMEPLATE.md), com o molde ao lado; o botão Guia abre o do GitHub.
- **Barra vazia:** a parte gasta é preta, como o menu. `Gap`, em `embed.js`, usa a linha cinza ao lado dela: 39 sem o menu, no máximo 6 com ele. A máscara `.plate`, em `style.css`, não deixa a moldura pintar o fio abaixo da última barra (de 78.3 a 80.05). Se mexer em um, confira o outro e teste com as barras vazias, em vários tamanhos de janela e com a moldura desenhada por cima.
- **Aviso "Mailbox":** só a carta tem aviso. Ele abre 250 ms depois de o mouse entrar nela, mede 53x26, fica colado à esquerda e com o topo 41.5 acima de onde o mouse cruzou o **último contorno** da carta (aro, miolo ou envelope); depois de aberto, não anda mais até o mouse sair. `Mail` guarda essa altura, `Tip` começa a abrir o espaço aos 110 ms e depois confere com `TipTop`, que mede o branco na coluna 4. O nosso botão some junto. Se o aviso não vier, tudo volta. Vale também com a moldura desligada.
- **Menu do personagem:** o de Char Page abre embaixo do mouse, dentro do jogo, e a moldura ficaria na frente dele. `HasMenu` percebe que ele escureceu a linha logo abaixo da última barra, e `MenuCorner` mede onde ele está pela mancha escura na placa; o clique só completa o que não dá para medir (em janela pequena, tudo). O canto do menu fica 5 pontos acima e à esquerda do mouse. As letras do menu também separam trechos escuros: só vale como borda o que vem logo depois do fundo limpo da placa. Com o clique na borda da placa não há fundo para medir, e `EdgeMenu` confere se o lugar do menu escureceu. `Cut` tira só o pedaço atrás do menu. Se não der para saber o lugar, a moldura some inteira até ele fechar.
- **Clique na placa:** `OnPlate` é o contorno da placa, sem a sombra em volta, que não recebe cliques, e sem os botões. Foi medido no jogo com 2572 cliques e acerta 98% deles; os outros ficam a menos de 1 ponto da borda. Um clique ali abre o espaço antes de o menu aparecer. Um toque muito rápido (touchpad) não aparece em `GetAsyncKeyState`: quando o menu acaba de abrir sem clique visto, vale a posição do mouse naquele instante. Nunca use a posição do mouse fora desse momento, senão passar o mouse esconde a moldura.
- **Janela de plugins por cima:** ela sai na foto que o detector tira da tela, e o fundo escuro dela parecia o menu do jogo. `main.js` avisa qual é (`cover`), e `Look` pinta o que ela cobre com uma cor que o jogo não usa. Com ela na frente, o detector continua olhando: se parar, o aviso "Mailbox" fica atrás da moldura.
- **Tamanho do código:** ele vai em duas variáveis de ambiente (`AQW_CODE1` e `AQW_CODE2`), e o Windows aceita 32767 letras em cada uma. `COMMAND` tira os comentários e os recuos, e um teste avisa antes do limite.

### Fundo do login

O jogo pergunta à Artix qual é o fundo (`sBG`, em `gameversion`) e baixa o arquivo de `gamefiles/title/`. `mirror.js` faz o mesmo pedido de sempre, mas entrega ao jogo o nosso: `title.js` monta um SWF com `ui/art/login.jpg` (3840x2160) e uma classe `TitleScreen`, igual em formato ao da Artix e sem nada copiado dele. O motor encolhe imagens pulando pontos e serrilha as linhas, então `loginScreen`, em `main.js`, entrega a imagem do tamanho que o jogo tem em tela cheia naquele monitor, sem compressão. A peça precisa estar também na linha do tempo principal, senão o fundo fica preto. Nada é enviado à Artix sobre isso, e o arquivo deles no PC não muda. Se algo falhar, fica o fundo original.

O jogador escolhe a imagem na aba Launcher: a do Doomgate, a original do jogo ou uma da pasta `imagens-do-login`, dentro do perfil (`login-art.js`). A lista acompanha a pasta sozinha. A janela de plugins converte a escolhida para JPEG, corta no formato 960x550 e grava em `login.jpg`, no perfil; a imagem da pasta não muda. O jogo só lê o fundo ao abrir: na tela de login ele reabre sozinho, e com a conta conectada a troca espera a próxima vez, para não derrubar ninguém. Se a imagem sair da pasta, volta a do Doomgate. As imagens do jogador nunca saem do PC.

**Animação:** a imagem do Doomgate respira e solta brasas. Quem desenha é `scene`, uma janela transparente do launcher sobre o jogo, que não recebe cliques. `ui/art/login-body.png` é a máscara do corpo: se trocar `login.jpg`, refaça a máscara. Ela só existe na tela de login, só com a imagem do Doomgate e só com as animações do Windows ligadas. **Não anime dentro do SWF:** o motor redesenha a tela inteira e gasta mais de um núcleo do processador.

### Novidades

`ui/news.js` guarda o que entrou na versão. A janela abre sozinha uma vez por versão, no login (`welcome`, em `main.js`; a versão já vista fica em `newsSeen`), e de novo pelo megafone. **A cada versão, mude `CURRENT` e os textos ali**, com o inglês em `ui/lang.js`: `npm test` falha se `CURRENT` for diferente do `package.json`.

### Atualização

Há dois jeitos, e `updater.js` escolhe sozinho. Nos dois, ele confere o SHA-256 que o GitHub informa.

**Leve**, a normal: baixa só o nosso código (cerca de 1 MB), guarda em `codigo`, no perfil, e reabre. `boot.js` passa a abrir por ele, e o programa instalado não muda. É usada se a versão tiver o arquivo `AQW-Launcher-<versão>-codigo-electron-<versão do Electron>.asar` com o mesmo Electron do programa instalado. Se o código baixado não abrir duas vezes seguidas, `boot.js` volta ao instalado, e a próxima tentativa usa o instalador. A leve não troca `boot.js` nem `light.js`: **se mudar um deles, não envie o `.asar` nessa versão**. Mantenha em `main.js` o evento `launcher-opened`, que avisa que abriu; sem ele, a versão é tratada como quebrada. Use a versão do `package.json`, e não `app.getVersion()`, que é a do programa instalado.

**Completa**, quando não há `.asar` que sirva: baixa o instalador e o abre com `/S --updated --force-run`: ele instala por cima, em silêncio, e reabre o launcher. Só funciona no Windows com o launcher instalado; rodando pelo código, o botão só indica a página. A versão publicada precisa ter o instalador **fora do zip**, com o nome exato `AQW-Launcher-<versão>-instalador.exe`, e uma tag `v1.2.3`. Não mude `appId` nem o nome do produto, ou a atualização vira outro programa.

O launcher se chama **Doomgate**; até a 1.0.1, era AQW Launcher. O nome antigo continua, de propósito, no repositório, no `productName` e no nome do instalador. Trocar qualquer um deles quebra o botão **Atualizar** de quem já instalou, ou muda a pasta das opções e dos plugins.

Para testar sem publicar, gere duas versões de uma cópia com outro `appId`, `productName` e `shortcutName`, e aponte `LATEST` e `DOWNLOADS` da cópia para um servidor local. Com o nome verdadeiro, o teste mexeria no launcher e no atalho de quem usa o computador.

### Atualização dos plugins

`plugin-updater.js` baixa da mesma versão o `<pasta>.zip` de cada plugin instalado que também está no hub, confere o SHA-256 e compara o `version` dos dois `plugin.json`. Só troca se o publicado for mais novo, então **aumente o `version` sempre que mudar um plugin**. Ele não instala plugins que o jogador não tem. A pasta antiga vai para `plugins-anteriores`, no perfil, e as opções não mudam, porque ficam no `config.json`.

O jogador clica em **Atualizar os plugins**, ou atualiza o launcher: nesse caso `updatePlugins` fica marcado no `config.json`, e os plugins são trocados quando o launcher reabre. Um plugin novo pode cair em um launcher antigo. Se ele precisar de uma função nova, deve continuar funcionando sem ela e avisar, como faz o `sugerir-mapas`.

### Hub dentro do launcher

A aba **Hub** lista os `<pasta>.zip` da versão mais recente do GitHub, menos `todos-os-plugins.zip`. Um plugin novo aparece sozinho quando o zip dele é publicado; não há outra lista para atualizar. O nome, a descrição, as permissões e o ícone vêm do `plugin.json` e do `icon.svg` da pasta `plugins/<pasta>`, no código da mesma tag: ver a lista não baixa nenhum plugin. Só procura na primeira vez que a aba abre ou no botão **Procurar**. **Baixar** traz só o zip escolhido, confere o SHA-256 em uma pasta à parte (`hub`, no perfil) e o copia para a pasta de plugins com `PluginManager.add`, que não reinicia os outros. O plugin sempre entra desligado, e as opções antigas dele, se houver, continuam. Um plugin que pede algo que o launcher não conhece aparece com o aviso para atualizar o Doomgate. Nada disso passa pela Artix.

### Mensagens

- O jogo envia texto separado por `%`: `%xt%zm%acceptQuest%<sala>%<quest>%`.
- O servidor responde quase sempre em JSON: `{"cmd":"ccqr","bSuccess":1,...}`.
- Úteis: `dropItem` (caiu), `getDrop` (aceitar e resposta), `addItems` (ganhou item), `getQuests` (dados), `tryQuestComplete` (entregar) e `ccqr` (resultado).
- Quem decide é o servidor. Enviar um comando é só um pedido.

### Regras das quests

- Diárias, semanais, mensais (`sField`) e únicas (`bOnce`) são entregues uma vez. As outras, até 250 de uma vez.
- Item equipado ou no banco não conta.
- Quests sem itens, com tempo mínimo (`iTime` maior que zero) ou com escolha de recompensa ficam com o jogador.
- Ao trocar de equipamento, o jogo só avisa o item novo. O que estava no mesmo lugar do corpo (`sES`, ou `strES` no aviso) sai.
- Os dados das quests (`quests`) continuam valendo ao sair e entrar, porque o jogo pode não pedir de novo. As quests aceitas, não.
- Um pedido pode ficar sem resposta, por exemplo quando a conexão é retomada. O Auto Turn In espera 10 segundos e tenta de novo, no máximo três vezes. Uma recusa sem motivo tem só mais uma tentativa. Quando a conexão é retomada (`~R`), o launcher avisa de novo as quests prontas (`remind`).

## 3. Como criar um plugin

O passo a passo, um exemplo pronto e as listas de opções, funções e eventos estão no [README](README.md#como-criar-um-plugin). Leia antes de escrever o código e use só o que está lá.

Entregue a pasta completa:

- `plugin.json` e `main.js`.
- `README.md`: o que faz, como usar, opções, o que não faz e permissões. Siga o modelo de [aceitar-drops](plugins/aceitar-drops/README.md).
- `icon.svg`: obrigatório, no estilo descrito abaixo.

### Ícone do plugin

**Regra: todo plugin tem um ícone próprio, com a estética dos menus do AdventureQuest Worlds.** Não entregue um plugin sem ele, não repita o ícone de outro e não use emoji nem ícone genérico de internet. É um desenho novo **inspirado** no jogo: não copie nem extraia arte dele.

O estilo: moldura dourada de cantos redondos, fundo escuro e um objeto de fantasia no meio, em cores chapadas e com contorno escuro grosso, como um item do inventário.

1. **Escolha um objeto que explique o plugin** e que faça parte do mundo do jogo: saco de loot, pergaminho, mapa, poção, espada, escudo, moeda, baú, livro. Um só, no máximo com um símbolo por cima.
2. **Comece por esta base** e não mude a moldura, para todos parecerem do mesmo conjunto:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#ecca55"/><stop offset="1" stop-color="#9a6420"/></linearGradient><radialGradient id="b"><stop stop-color="#4a4a42"/><stop offset="1" stop-color="#17171a"/></radialGradient></defs>
  <rect x="2" y="2" width="60" height="60" rx="13" fill="url(#g)" stroke="#1c0e05" stroke-width="2"/><rect x="6.500" y="6.500" width="51" height="51" rx="9" fill="url(#b)" stroke="#1c0e05" stroke-width="1.500"/>
  <!-- o desenho do plugin entra aqui -->
</svg>
```

   O que a base já tem, em um quadro de 64x64 em que `0,0` é o canto de cima à esquerda:

   | Parte | Posição e tamanho | Cor |
   | --- | --- | --- |
   | Moldura | de 2 a 62, cantos de raio 13 | dourado, de `#ecca55` em cima a `#9a6420` embaixo |
   | Fundo | de 6.5 a 57.5, cantos de raio 9 | escuro, de `#4a4a42` no meio a `#17171a` nas bordas |
   | Contornos dos dois | 2 e 1.5 de espessura | `#1c0e05` |

3. **Troque o comentário pelo desenho.** Fique entre 10 e 54, na horizontal e na vertical, com o centro perto de `32,32`. O objeto deve ter pelo menos 36 de largura ou de altura. Use de 2 a 6 formas grandes, desenhadas de trás para a frente: o que vem depois no arquivo fica por cima.
4. **Contorne cada forma** com `stroke-width` de 1.5 a 2.2 e `stroke-linejoin="round"`, em um tom bem escuro da própria cor, não em preto puro.
5. **Use poucas cores**, de 2 a 4, desta paleta:

| Uso | Cor | Contorno |
| --- | --- | --- |
| Papel e pergaminho | `#ecdcb4`, sombra `#cfae6c` | `#2a1508` |
| Couro, madeira e ouro | `#c98f3a`, claro `#dca650` | `#2a1508` |
| Brilho no couro ou ouro | `#f0c878` | sem contorno |
| Vermelho de destaque | `#c4161a` | `#3a0406` |
| Verde de "feito" | `#5be01e` | `#0c2a00` |

6. **Se o plugin faz uma tarefa pelo jogador**, como aceitar ou completar, ponha o ✓ verde por último, no canto de baixo à direita. Ele passa um pouco da área do desenho, e é a única forma que pode. Se o plugin só mostra ou sugere algo, não use:

```svg
<path d="M31 43l5-5 5 6 11-15 5 4-15 21z" fill="#5be01e" stroke="#0c2a00" stroke-width="2.200" stroke-linejoin="round"/>
```

7. **Não use** texto, letras, fotos, filtros, scripts nem arquivos de fora. O limite é 200 KB, mas um ícone assim fica perto de 2 KB.
8. **Salve** como `icon.svg` na pasta do plugin e veja a imagem em dois tamanhos: grande e a 30 pixels, que é o da lista. Se não der para reconhecer o objeto a 30 pixels, tire detalhes e aumente as formas.

#### Exemplo completo

Um baú, feito só com os passos acima. Use para entender o estilo, não para copiar o desenho:

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs><linearGradient id="g" x2="0" y2="1"><stop stop-color="#ecca55"/><stop offset="1" stop-color="#9a6420"/></linearGradient><radialGradient id="b"><stop stop-color="#4a4a42"/><stop offset="1" stop-color="#17171a"/></radialGradient></defs>
  <rect x="2" y="2" width="60" height="60" rx="13" fill="url(#g)" stroke="#1c0e05" stroke-width="2"/><rect x="6.500" y="6.500" width="51" height="51" rx="9" fill="url(#b)" stroke="#1c0e05" stroke-width="1.500"/>
  <path d="M12 32h40v18H12z" fill="#c98f3a" stroke="#2a1508" stroke-width="2.200" stroke-linejoin="round"/>
  <path d="M12 32v-7a12 11 0 0 1 12-11h16a12 11 0 0 1 12 11v7z" fill="#dca650" stroke="#2a1508" stroke-width="2.200" stroke-linejoin="round"/>
  <path d="M18 23a7 6 0 0 1 6-4" fill="none" stroke="#f0c878" stroke-width="3" stroke-linecap="round"/>
  <path d="M27 27h10v12H27z" fill="#c4161a" stroke="#3a0406" stroke-width="2" stroke-linejoin="round"/>
</svg>
```

Ordem das formas: corpo do baú, tampa, brilho e fecho.

#### Confira antes de entregar

- [ ] O arquivo se chama `icon.svg` e está na pasta do plugin.
- [ ] As três primeiras linhas são iguais às da base.
- [ ] Dá para entender o que o plugin faz só pelo objeto.
- [ ] O desenho é novo: não é arte do jogo nem o ícone de outro plugin.
- [ ] Todas as formas cheias têm contorno escuro, e as cores são da paleta.
- [ ] Não há texto, letra, emoji, foto, filtro nem script.
- [ ] O objeto é reconhecível a 30 pixels, ao lado dos outros ícones.
- [ ] `npm test` passa: ele confere se o ícone existe e usa a base.

Se você não consegue ver imagens, entregue mesmo assim e avise que o ícone precisa ser conferido por uma pessoa.

Modelos: [aceitar-drops](plugins/aceitar-drops/icon.svg) (saco e ✓), [entregar-quest](plugins/entregar-quest/icon.svg) (pergaminho com "!" e ✓), [sugerir-mapas](plugins/sugerir-mapas/icon.svg) (mapa e marcador), [moldura](plugins/moldura/icon.svg) (placa do personagem) e [esconder-descricao](plugins/esconder-descricao/icon.svg) (balão riscado).


### Cuidados

- Peça só as permissões que usar: `drops`, `quests`, `chat`, `maps`, `nameplate`, `skills`, `items`, `panel`, `window` ou `translate`.
- Uma opção `key` só funciona com o jogo conectado e na frente.
- Se o plugin age sozinho, dê a opção de desligar o automático e usar só a tecla, como fazem `entregar-quest` e `aceitar-drops`.
- Escute `settings` para aplicar mudanças na hora.
- `drops.accept` e `quests.complete` podem falhar: use `try/catch`. O resultado real chega em `drop:result` e `quest:result`. Se o jogo recusar um drop, não peça de novo a cada vez que ele cair.
- A partir da 1.0.6, cada drop traz `full` (o jogador já tem o máximo, no inventário ou no banco) e `refused` (o jogo já recusou, e nada mudou desde então). Em um launcher antigo, os dois vêm vazios. Quando um drop que espera deixa de estar assim, chega o evento `drop:free`, com o drop.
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
3. **Teste no jogo** com uma conta que possa ser perdida, em uma sala privada: logo depois de entrar, `/join greenscreen-<número>`, com 5 dígitos (a sala só fica privada com 4 ou 5). O fundo verde mostra bem as bordas. Não teste em battleon.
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
| `ui/` | Telas e botões. `art/` tem os desenhos (feitos para o launcher, não copiados do jogo) e `fonts/`, a Black Chancery |
| `plugins/` | Plugins que acompanham o launcher. O `README.md` é o hub de download; cada plugin novo ganha uma linha lá |
| `test/` | Testes |

O perfil guarda opções, plugins instalados e login salvo. Nunca publique o conteúdo dele.

### Publicar uma versão

1. Aumente a versão no `package.json`, no `package-lock.json`, em `ui/news.js` (com as novidades) e nos dois links do instalador no `README.md` e no `README.en.md`: o botão baixa o `.exe` direto, e o nome dele tem a versão. `npm test` confere.
2. Copie o projeto para uma pasta de caminho curto e rode `npm run dist:win` lá.
3. Teste o programa gerado com um perfil vazio.
4. Envie o instalador solto, para a atualização completa. Envie também `dist/win-unpacked/resources/app.asar` com o nome `AQW-Launcher-<versão>-codigo-electron-<versão do Electron>.asar`, para a atualização leve, menos quando `boot.js` ou `light.js` tiverem mudado. Monte também o zip com o instalador, `LEIA-ME.txt` e `READ-ME.txt`, em inglês (parta dos que estão no zip da versão anterior) e `plugins/`. Monte também um zip por plugin, com o nome da pasta (`aceitar-drops.zip`) e os arquivos direto na raiz, para o "Extrair Tudo" do Windows criar a pasta certa. Junte as pastas de todos em `todos-os-plugins.zip`. Os botões do [hub](plugins/README.md) apontam para a versão mais recente, então toda versão precisa ter todos esses zips.
5. Acrescente a versão no histórico deste guia. Se for a correção de um bug, abra antes um issue com o que acontece, como repetir e a causa, ponha o link no histórico e escreva `Closes #<número>` no commit.
6. Por último, com todos os arquivos em uma pasta, rode `node tools/versao.js <pasta>` e envie também o `versao.json`. É por ele que o launcher acha a versão nova sem gastar as 60 buscas por hora do GitHub. Se um arquivo mudar, rode de novo: ele guarda o SHA-256 de cada um.
7. Envie o código, crie a versão no GitHub e baixe sem login para comparar o arquivo.

## 5. Problemas já resolvidos

| Problema | Causa e solução |
| --- | --- |
| "Muitas buscas seguidas" no Hub e na atualização | O GitHub aceita 60 buscas por hora de cada internet, e provedores dividem o mesmo endereço entre clientes. `fetchRelease` agora baixa o `versao.json` da versão, que não tem esse limite, e só pergunta à API se ele faltar |
| Dois chats sobrepostos no jogo | Usar `Loader4.swf`, como o launcher oficial, e não o `Loader3` |
| Motor trava ao prender a janela | Só mexer na janela com o jogo já carregando, e sem `SetParent` |
| Instalador falha com "could not open file" | Caminho longo demais; gerar em pasta curta |
| Não dá para substituir o programa | O launcher está aberto; feche antes |
| Botão sobre o jogo fica maior que o pedido | O Windows não aceita janela tão pequena; usar uma maior e recortar com `setShape` |
| Clique no botão não faz nada com o jogo na frente | O Windows só entrega o soltar do mouse; usar `mouseup`, não `click` |
| Alt+Enter desencaixa o jogo | O motor estica só a janela dele; o launcher captura a tecla e entra ele mesmo em tela cheia |
| O botão Full Screen das opções do jogo o desencaixa | Também estica só a janela dele; `Loose` percebe e o launcher entra ou sai junto. Até sair, o motor não aceita outro tamanho: o launcher solta o Alt+Enter para ele |
| Submenu do chat atrás da moldura em alguns tamanhos | O risco entre as linhas do menu nem sempre é desenhado; `LowWindow` olha só a borda e o cinza |
| Banco do jogo abria vazio | O jogo pede os itens por HTTP, em `/game/api/char/bank`, com os cabeçalhos `ccid` e `token`, e `mirror.js` só repassava três cabeçalhos fixos; agora repassa todos, menos os que só valem no PC (`LOCAL_HEADERS`). Não grave o valor deles. A lista é anotada só na memória, para o item retirado contar para as quests: não faça pedidos ao banco nem mude a resposta |
| Aceitar drops pedia sem parar um item já no limite | Com o item cheio no banco, o jogo continua dropando e recusa cada pedido. `game-state.js` compara a quantidade com o `iStk` do item; antes de o jogador abrir o banco, vale a primeira recusa: `getDrop` com `bSuccess: 0`, `bBank: 1` e `iQtyNow`, a quantidade no banco |
| Ícone "sempre aceitar" sumia em alguns tamanhos de janela | A leitura era de uma coluna só, e o entalhe preto que o motor às vezes desenha no X caía nela; `FindRow` agora olha oito colunas ([issue 11](https://github.com/Eldravan/aqw-launcher/issues/11)) |
| Moldura sumia ou perdia o canto com a energia gasta | Em alguns tamanhos de janela, a linha que denuncia o menu do personagem caía no preto da barra vazia. Agora vale a linha cinza ao lado, e a moldura não a pinta ([issue 15](https://github.com/Eldravan/aqw-launcher/issues/15)) |
| Moldura, botão e painel ficavam na tela em uma cutscene | O marrom do cenário parecia a borda de uma janela do jogo, e isso bastava para o detector dizer que o jogador estava jogando. `WindowCorner` agora exige a carta da placa, que nenhuma janela do jogo cobre ([issue 18](https://github.com/Eldravan/aqw-launcher/issues/18)) |
| Ícone "sempre aceitar" aparecia no mapa | Uma seta verde ao lado de um botão vermelho parecia a linha do drop. `FindRow` agora confere, em `InList`, o fundo escuro em volta dos dois botões e entre eles ([issue 18](https://github.com/Eldravan/aqw-launcher/issues/18)) |
| Trocar a imagem do login jogava a janela de plugins para trás | O jogo reabria na hora, e a janela nova dele toma a frente. `newLogin`, em `main.js`, espera a janela de plugins fechar ([issue 13](https://github.com/Eldravan/aqw-launcher/issues/13)) |
| Tela escura quando o launcher da Artix escolhido não serve | O launcher só olhava se o programa fechava com erro. Agora `engine.js` espera o jogo pedir o arquivo dele por 25 s; sem isso, a tela explica e deixa escolher outro. O programa da pasta `starter` da 9.3.0 só abre o que está ao lado e fecha, então `realEngine` usa o do lado ([issue 12](https://github.com/Eldravan/aqw-launcher/issues/12)) |
| Clique no ícone "sempre aceitar" pedia o item duas vezes | O clique entra na lista, e o plugin pedia o mesmo item junto com o jogo; `acceptDrop` agora recusa enquanto o pedido do jogador espera resposta (`isTaking`) |
| Ícone "sempre aceitar" aparecia com fade | O Windows anima a janela ao mostrar, cerca de 0,2 s, e desligar isso com `DWMWA_TRANSITIONS_FORCEDISABLED` não funcionou; a janela fica aberta e `embed.js` só muda a opacidade, sem passar pelo Electron |
| Clique no ícone "sempre aceitar" movia o mouse do jogador | Usava `SetCursorPos` e `mouse_event`; agora `Tap`, em `embed.js`, manda as mensagens do clique só para a janela do jogo |
| Quest pronta que não era completada | Eram onze causas, no plugin e no launcher, com os testes de cada uma: [issue 2](https://github.com/Eldravan/aqw-launcher/issues/2) |
| Atividade sumia ao reabrir | Ficava só na memória; agora vai para `atividade.json`, no perfil |
| Launcher poderia não abrir depois de atualizar | O instalador baixado ainda estava em uso ao ser apagado; `updater.js` ignora esse erro e tenta de novo depois |
| `app.quit()` não fecha o launcher | A janela de plugins cancela o próprio fechamento para só se esconder; feche `win`, que derruba a outra |
| Tudo que fica sobre o jogo piscava ao abrir a janela de plugins, um guia ou com Alt+Tab | A janela do jogo e as nossas tinham o mesmo dono, o launcher. Quando o jogo recebia o foco, o Windows o punha na frente das nossas, e `embed.js` só arrumava no quadro seguinte. Agora o jogo é o dono delas e também da janela de plugins ou do guia aberto (`Own`, `cover`): sem isso, o guia ia para trás do jogo, e o Windows nunca põe o dono na frente. Como minimizar o launcher só esconde o que é dele, `ShowOwnedPopups` esconde e devolve as do jogo |
| Barra de tarefas aparece em tela cheia | O Chromium encolhe 1 pixel ao perder o foco; `KeepFull` desfaz |

## 6. Limites

- As regras do AQW proíbem programas de terceiros e automação, e usar pode dar ban. Deixe isso claro e teste só com uma conta que possa ser perdida.
- Não digite senhas, não envie mensagens no chat pelo jogador e não feche o jogo dele sem avisar.
- Escreva os textos do launcher em português simples.

## 7. O que falta

- Confirmar no jogo o Olho no Estoque com um item gasto em quest, um item temporário, os itens do banco, uma loja aberta e a cor vermelha. Tudo isso já passou nos testes. Falta também usá-lo em tela cheia e em um Windows sem o leitor de texto em inglês.
- Confirmar no jogo a moldura da placa: em cutscene, com um inimigo selecionado, com efeitos ativos e com uma janela do jogo arrastada para cima dela. O menu do personagem, a Mailbox, o banco, o mapa, as quests, a Class Overview, o inventário, as opções e o livro já foram conferidos no jogo. Emotes e Exclamations, em nove tamanhos de janela e em tela cheia; as outras, só em janela.
- Corrigir a saída da tela cheia pelo botão **Full Screen** do próprio jogo: na 1.0.9 ele não sai. A entrada por ele e a saída com Alt+Enter já funcionaram.
- Testar o Esconder descrição das skills em tela cheia e com outras classes. Já funcionou com Warrior e Mage, em janela, de 978x584 a 1920x973.
- Confirmar que o fundo do login volta ao sair da conta. A escolha da imagem já foi usada no jogo.
- Confirmar no jogo as correções da 1.0.7: o Auto Turn In e o clique no ícone "sempre aceitar" sem mexer no mouse. O clique já funcionou no motor da Artix, com uma tela de teste.
- Confirmar no jogo que a quest completa com um item retirado do banco. A leitura da lista e a contagem do item retirado já funcionaram no jogo.
- Confirmar no jogo a sala privada do Sugerir mapas.
- Testar a atualização leve em um launcher instalado, com o jogo aberto. Da 1.0.5 para a 1.0.6, pelo GitHub, ela já funcionou com o programa publicado e um perfil de teste.
- Confirmar no jogo que o Aceitar drops pede só uma vez um item cheio com o banco ainda não aberto, e que o clique no botão azul gera um pedido só. Já funcionou com o banco aberto, em equipamentos e em item que acumula, e ao abrir espaço para os drops que esperavam.
- Atualizar o launcher instalado e ver os plugins trocados ao reabrir. As duas partes já funcionaram separadas.
- Confirmar o ícone "sempre aceitar" em tela cheia e com a lista cheia de drops. Ele já funcionou no jogo.
- Testar o gancho do `/join` com outros antivírus. As sugestões já funcionaram no jogo.
- Testar no jogo a tecla de coletar drops (F9), vários drops caindo juntos e uma espera (`delay`) diferente da padrão. A tecla de completar quests (F8), a coleta automática e a espera de 1 segundo com o atraso sorteado já funcionaram.
- Testar quests diárias e de member, e drops com o inventário cheio.
- Testar no Linux e no PC de outra pessoa.
- Testar o botão **Atualizar** com uma versão publicada e o jogo aberto. Ele já funcionou com um programa de teste e um servidor local.

## 8. Histórico

**1.0.25**

- Plugin BETA - Tradução PT-BR 0.2.0: também `/join battleon`.
- `swf-places.js` mede o botão no quadro em que o texto aparece, e o texto traduzido começa depois da moeda, se houver uma.
- `tables`, em `glossary.js`: telas em colunas, como o guia de comandos do Twilly, com lugar, distância e negrito de cada coluna.
- A etiqueta amarela embaixo de um botão ("New Additions", "Open the Website") acompanha o meio dele (`labelOf`, em `swf-places.js`).
- Battleon traduzido já foi visto no jogo, com uma conta. **Falta:** ver lá as etiquetas no lugar novo; até agora, só no motor, fora do jogo.

**1.0.24**

- Janela de novidades (`news`), que abre uma vez depois de cada atualização e leva ao Hub.
- O botão Configurações do login virou três símbolos: Novidades, Checar atualizações e Configurações.
- O fundo do login respira e solta brasas (`scene`).
- `style.css` vale para todas as telas: antes de criar um `id`, procure se ele já existe. Um `#news` repetido cortou os botões do login.
- **Falta:** ver a animação ao entrar com uma conta e em tela cheia.

**1.0.23**

- Plugin **BETA - Tradução PT-BR** (`traducao-beta`), desligado de fábrica: só `/join oaklore`. Para quem cria plugins: permissão `translate`.
- A troca acontece em `mirror.js` (arquivos de mapas) e `bridge.js` (quests), só com o plugin ligado. Uma falha entrega o original.
- Ao ligar, desligar ou atualizar a tradução, `motor-cache` é apagado na próxima abertura, para o mapa passar de novo pelo espelho. A escolha fica em `traducao.txt`, no perfil.
- **Falta:** ver o plugin dentro do jogo, com uma conta.

**1.0.22**

- Menus em monitores menores: a janela de plugins e os guias cabem no palco do jogo, sem tocar nas faixas pretas (`menuSize`), e o conteúdo encolhe até 80% (`fit`).
- O launcher abre em um tamanho que cabe no monitor e encolhe ao ser solto em um menor (`gameSize`). Com um menu aberto, mudar o tamanho do launcher ajusta o menu junto (`fitMenus`).
- **Ao testar:** um menu coberto por outra janela conta à página o tamanho antigo (`outerWidth`). Meça pela janela do Windows.

**1.0.21**

- O jogo ficou mais liso: cada foto da tela segura o Windows por até dois quadros, e o launcher tirava umas 15 por segundo só da placa. Agora `Pace`, em `src/embed.js`, olha depressa depois de um clique ou no meio de uma mudança, menos depois de uma tecla e a cada 400 ms sem nada. São umas 6 por segundo.
- A lista de drops e a prévia do inventário (`Rest`, em `src/preview.js`) seguem a mesma ideia.
- **Regra:** antes de olhar a tela mais vezes, meça com o jogo na frente. O tamanho da foto quase não muda o custo; o que pesa é a quantidade.
- Uma cutscene que começa sozinha pode levar até uns 0,5 segundo para esconder a moldura.

**1.0.20**
- O botão flutuante e o Olho no Estoque não ficam mais em cima da placa do personagem: param na borda dela. A barrinha aberta também não a cobre.
- Conferido no jogo.

**1.0.19**
- Dois plugins novos: Guia de Encantamentos, com o que cada encantamento Awe, Forge e da Darkness Shop faz, quando ativa e como conseguir, e Guia de Poções, com elixires, tônicos, poções e scrolls: onde comprar, o que misturar, onde achar os ingredientes e as runas do craft. Abrem pelo botão flutuante; sem ele, cada um tem o seu botão sobre o jogo.
- Botão flutuante no jogo: abre uma barrinha com os plugins ligados, para abrir os guias, esconder ou mostrar o Olho no Estoque e ligar e desligar o automático do Auto Turn In e do Aceitar drops. Dá para mudar a ordem dos ícones e arrastar o botão, que gruda no lado mais perto.
- Auto Turn In 1.6.0 e Aceitar drops 1.5.0: a opção automática tem chave no botão flutuante. Para quem cria plugins: `"quick": true` em uma opção `boolean`.
- A janela de plugins, os guias e os menus abrem e fecham aos poucos.
- A janela de plugins e a dos guias ficam prontas antes do primeiro clique (`prepare`, em `main.js`), e as imagens dos guias, já pintadas (`warm`, em `page.js`). A primeira abertura caiu de uns 510 ms para uns 180 ms, com o fade.
- O que fica sobre o jogo não deve mais piscar ao abrir uma janela do launcher ou com Alt+Tab.
- Para quem cria plugins: permissão `window` e `aqw.window`, que abrem uma janela com abas e cartões, com um botão sobre o jogo.
- Cada plugin com menu ou botão sobre o jogo tem a sua janela; antes, só um aparecia por vez.
- Os menus, os guias e a piscada foram conferidos no jogo. Falta conferir no jogo o ícone do Custom Drops com um guia aberto e o resto do teste de regressão.

**1.0.18**
- O launcher, os seis plugins e o instalador em português e em inglês, com duas bandeiras para trocar. Abre no idioma do Windows: português para qualquer português, inglês para o resto.
- As páginas do GitHub também existem em inglês, com um link no topo de cada uma.
- Para quem cria plugins: bloco `en` no `plugin.json`, `aqw.language()` e evento `language`.
- Testado no launcher aberto, trocando pelas bandeiras. Falta conferir dentro do jogo os avisos e o menu em inglês.

**1.0.17**
- A moldura, o botão de plugins e o painel do Olho no Estoque somem em cutscenes com cenário marrom ([issue 18](https://github.com/Eldravan/aqw-launcher/issues/18)).
- O ícone "sempre aceitar" não aparece mais no mapa, em cima de uma seta verde ([issue 18](https://github.com/Eldravan/aqw-launcher/issues/18)).
- Testado com fotos reais do jogo: cutscene, mapa, banco, Mailbox, quests, Class Overview, submenus do chat e lista de drops. Falta conferir dentro do jogo.

**1.0.16**
- O Hub e as atualizações não dependem mais do limite de buscas do GitHub. Vale para quem já está nesta versão.
- Plugin Olho no Estoque: um menu sobre o jogo, que recolhe e arrasta, com quantos você tem de cada item marcado e o máximo. O olho na prévia do inventário marca o item. Antes de o jogo informar o máximo, vale o da AQW Wiki.
- No jogo, já foram vistos o olho, um drop, uma venda, uma compra e o menu arrastado, preso e recolhido. O que falta está na seção 7.
- Sugerir mapas 1.1.1: o botão Atualizar mapas também confere os raros, e o que voltou ao jogo entra nas sugestões.
- Para quem cria plugins: permissões `items` e `panel`, e lista com `"suggest": "items"`.

**1.0.15**
- Plugin Nameplates 1.3.0: moldura nova, Legion DoomKnight, estática e animada, com raios azuis.
- Uma moldura de plugin pode ter a própria animação, em um APNG com o nome terminado em `-animada.png`.
- Testado na janela da moldura, fora do jogo. A animada ainda não foi vista no jogo pelo plugin.

**1.0.14**
- Plugin Nameplates 1.2.0: quatro molduras novas, Dragão de Jade, Dragão de Jade dourado, Legion e Legion com caveiras, estáticas e animadas, com os efeitos novos `glow` e `flame` ([issue 17](https://github.com/Eldravan/aqw-launcher/issues/17)).
- O jogador pode adicionar a versão animada da própria moldura, em APNG, WebP ou GIF. O brilho automático saiu das molduras dele, e o guia ganhou um texto pronto para pedir a animação a uma IA ([issue 17](https://github.com/Eldravan/aqw-launcher/issues/17)).
- As molduras do jogador se encaixam sozinhas quando a IA desenha os aros ou o painel um pouco fora do molde ([issue 16](https://github.com/Eldravan/aqw-launcher/issues/16)).
- Testado no jogo: as três molduras paradas de dragão. As animações, as caveiras e os botões foram testados na janela da moldura e na de plugins, fora do jogo. Não foi testado um arquivo WebP animado.

**1.0.13**
- A moldura não some nem perde um pedaço quando a energia, a mana ou a vida são gastas ([issue 15](https://github.com/Eldravan/aqw-launcher/issues/15)).

**1.0.12**
- Plugin Nameplates 1.1.0: o jogador adiciona as próprias molduras, com um guia e um molde para criar, sozinho ou com uma IA ([issue 14](https://github.com/Eldravan/aqw-launcher/issues/14)).
- Trocar a imagem do login não joga mais a janela de plugins para trás: o jogo só reabre quando ela fecha ([issue 13](https://github.com/Eldravan/aqw-launcher/issues/13)).

**1.0.11**
- Se o launcher da Artix escolhido não abrir o jogo, a tela avisa e deixa escolher outro, em vez de ficar escura ([issue 12](https://github.com/Eldravan/aqw-launcher/issues/12)). Testado com o launcher clássico (2.2.0) e com o da pasta `starter`; a 8.1.0 abre até o login. As versões da 2.1.0 à 5.6.1 não foram testadas.

**1.0.10**
- Plugin Esconder descrição das skills: tira o quadro branco que aparece com o mouse na barra de skills. Para quem cria plugins: permissão `skills`.
- Aba **Hub** na janela de plugins: o jogador escolhe um plugin que não tem e o baixa direto do launcher.
- O ícone "sempre aceitar" aparece em qualquer tamanho de janela ([issue 11](https://github.com/Eldravan/aqw-launcher/issues/11)).

**1.0.9**
- O botão de plugins não muda mais de lugar com o mouse no ícone do Travel Menu, e some mais rápido quando o menu abre ([issue 10](https://github.com/Eldravan/aqw-launcher/issues/10)).

**1.0.8**
- Plugin Nameplates: quatro molduras para a placa do personagem, estáticas ou animadas, visíveis apenas para o usuário ([issue 4](https://github.com/Eldravan/aqw-launcher/issues/4)).
- A moldura fica atrás das janelas do jogo, como a Mailbox, o banco, o mapa e os submenus do chat ([issue 5](https://github.com/Eldravan/aqw-launcher/issues/5)), e não atrapalha o menu do personagem ([issue 6](https://github.com/Eldravan/aqw-launcher/issues/6)).
- Com o Travel Menu minimizado, o botão redondo vai para o lado ([issue 7](https://github.com/Eldravan/aqw-launcher/issues/7)). Ele também sai da frente do aviso "Mailbox" ([issue 8](https://github.com/Eldravan/aqw-launcher/issues/8)).
- O botão Full Screen do jogo não solta mais o jogo do Doomgate ([issue 9](https://github.com/Eldravan/aqw-launcher/issues/9)).
- Para quem cria plugins: opção do tipo `choice`, com imagens, e permissão `nameplate`.

**1.0.7**
- Auto Turn In 1.4.0: tenta de novo quando o pedido não sai ou fica sem resposta, e completa o que já estava pronto ao mudar as opções. O launcher também reconhece melhor quando a quest está pronta ([issue 2](https://github.com/Eldravan/aqw-launcher/issues/2)).
- Novo fundo na tela de login, também em tela cheia, e escolha da imagem na aba Launcher: a do Doomgate, a do jogo ou uma da pasta do jogador.
- O ícone "sempre aceitar" não mexe mais no mouse do jogador ([issue 3](https://github.com/Eldravan/aqw-launcher/issues/3)).

**1.0.6**
- Aceitar drops 1.3.0: não pede item que já está no limite nem insiste em item recusado, e pega na hora os drops que esperavam quando abre espaço ([issue 1](https://github.com/Eldravan/aqw-launcher/issues/1)).
- O ícone "sempre aceitar" não gera mais um pedido em dobro.

**1.0.5**
- Atualização leve: baixa só o nosso código e reabre, sem reinstalar. Vale para quem já está na 1.0.5.
- O ícone "sempre aceitar" aparece junto com os botões do jogo, sem fade.

**1.0.4**
- **Atualizar os plugins**, na aba Launcher. Também acontece depois de atualizar o launcher.

**1.0.3**
- O banco do jogo volta a carregar os itens, e um item retirado dele conta para as quests.
- Sugerir mapas: opção de completar com o número de uma sala privada. O launcher passa a aceitar `mapa-número` nas sugestões. Quem envia o `/join` continua sendo o jogo.

**1.0.2**
- O launcher passa a se chamar Doomgate. Repositório, `productName` e nome do instalador continuam os mesmos.

**1.0.1**
- Botão **Configurações** na tela de login, para mexer nos plugins antes de entrar.
- O botão redondo some no login, na escolha do servidor e nas cutscenes.
- **Atualizar o launcher** pelo GitHub, na aba Launcher.
- O botão "Procurar" virou o ícone das duas setinhas.

**1.0.0**
- Plugins em uma janela própria, com o visual dos menus do jogo, aberta pelo botão redondo.
- Plugin Sugerir mapas, com a busca de mapas novos na AQW Wiki.
- Ícone "sempre aceitar" na lista Custom Drops.
- Tela cheia com Alt+Enter, Atividade guardada e troca do launcher da Artix com o jogo aberto.
- Ícone e README em cada plugin, guia para criar plugins e hub de download.

**0.6.0**
- Espera configurável em cada plugin, com atraso sorteado, e ícone novo.
