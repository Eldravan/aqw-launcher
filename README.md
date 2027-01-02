<p align="center"><b>Português</b> | <a href="README.en.md">English</a></p>

<p align="center">
  <img src="assets/icon.png" width="160" alt="Ícone do Doomgate: guerreira ruiva de capuz">
</p>

<h1 align="center"><img src="assets/titulo.png" width="560" alt="Doomgate Launcher"></h1>

<p align="center">Launcher não oficial de AdventureQuest Worlds com suporte a plugins, para Windows.<br>Até a versão 1.0.1, ele se chamava AQW Launcher.</p>

<p align="center">
  <a href="https://github.com/Eldravan/aqw-launcher/releases/download/v1.0.25/AQW-Launcher-1.0.25-instalador.exe"><img src="assets/baixar-windows.svg" width="318" alt="Download para Windows"></a>
  <a href="LINUX.md"><img src="assets/baixar-linux.svg" width="318" alt="Download para Linux"></a>
</p>

<p align="center"><a href="https://github.com/Eldravan/aqw-launcher/releases/latest">Ver todos os arquivos</a></p>

<p align="center">
  <a href="plugins/README.md"><img src="assets/hub.svg" width="248" alt="Hub de plugins"></a>
</p>

<p align="center">No <a href="plugins/README.md"><b>hub de plugins</b></a>, você escolhe e baixa um por um ou todos de uma vez.</p>

<h2 align="center">Agradecimentos</h2>

<p align="center">Obrigado a quem testou o Doomgate e ajudou a melhorar o launcher:<br><b>Proto</b>, <b>Akari</b>, <b>Aspina</b> e <b>João</b>.</p>

## Sobre o Doomgate

Ele abre o jogo pelo Artix Games Launcher oficial, sem alterar o programa da Artix, e acrescenta uma janela para gerenciar plugins. Cada recurso extra, como completar quests ou aceitar drops, é um plugin separado: você instala, liga e configura só os que quiser, com o jogo aberto. Também dá para [criar os seus](#como-criar-um-plugin) e compartilhar.

O programa da Artix não vem junto: cada pessoa baixa no [site da Artix](https://www.artix.com/experiments/artixexperimentallauncher/).

**Aviso:** as regras do AQW proíbem programas de terceiros e automação. Usar este launcher pode levar a suspensão ou banimento da conta. Não é um projeto da Artix.

## Baixar

**[Download para Windows](https://github.com/Eldravan/aqw-launcher/releases/download/v1.0.25/AQW-Launcher-1.0.25-instalador.exe)**: baixa direto o instalador. Os plugins você baixa depois, na aba **Hub** do launcher.

**[Ver todos os arquivos](https://github.com/Eldravan/aqw-launcher/releases/latest)**: a lista completa da versão, com o zip, que traz o instalador, os plugins e um passo a passo.

**[Linux](LINUX.md)**: ainda não disponível. A versão para Linux ainda não foi testada; por enquanto, só dá para gerar pelo código.

## Como usar

1. Baixe e extraia o Artix Games Launcher (testado com a versão 9.3.0).
2. Instale e abra o Doomgate. O Windows pode avisar que não conhece o programa, porque ele não tem assinatura digital.
3. Clique em **Escolher o launcher da Artix** e selecione o executável (no Linux, o AppImage). Só precisa fazer isso uma vez: o AQW abre em seguida e, nas próximas vezes, abre direto.
4. Para usar plugins, clique na engrenagem (**Configurações**), no canto de baixo da tela de login, ou, já no jogo, no botão redondo com a peça de quebra-cabeça, junto do retrato do personagem. Na janela que abre, vá na aba **Hub** e clique em **Baixar** nos que quiser (a partir da versão 1.0.10). Se preferir, clique em **Abrir pasta**, na aba **Plugins**, e coloque lá a pasta de cada plugin.
5. Ligue os que for usar, na aba **Plugins**. Se colocou alguma pasta à mão, clique antes no botão das **duas setinhas**, ao lado de **Abrir pasta**. Clique no nome de um plugin para ver as opções dele. O jogo continua aberto enquanto isso.
6. No jogo, o botão redondo flutuante abre uma barrinha com os plugins ligados, e a setinha a recolhe. Passe o mouse para ver os nomes. Um clique abre ou fecha os guias, e mostra ou esconde o Olho no Estoque; nos que têm uma luz, como o Auto Turn In, liga ou desliga o automático. Para mudar a ordem, arraste um ícone para cima ou para baixo. Arraste o botão para onde quiser: ao soltar, ele gruda no lado mais perto. Para escondê-lo, há uma opção na aba **Launcher**.
7. No Windows, Alt+Enter liga e desliga a tela cheia.

### Idioma

A partir da versão 1.0.18, o launcher abre em português se o seu Windows estiver em português, e em inglês em qualquer outro idioma. Para trocar, clique em uma das duas bandeiras, no alto da janela de plugins.

### Atualizar

No Windows, abra a janela de plugins, vá na aba **Launcher** e clique em **Verificar**. Se houver uma versão nova, clique em **Atualizar**: o launcher baixa do GitHub, confere o arquivo e abre de novo. O jogo fecha nessa hora. A partir da versão 1.0.24, o botão das duas setas, no canto de baixo da tela de login, faz o mesmo, e o do megafone mostra as novidades. A partir da versão 1.0.5, quase sempre ele baixa menos de 1 MB e reabre em poucos segundos; quando a base do programa muda, ele baixa cerca de 120 MB e instala por cima. Suas opções e seus plugins continuam.

Isso existe a partir da versão 1.0.1. Quem usa uma anterior precisa baixar e instalar essa uma vez.

**Os plugins:** na mesma aba, em **Atualizar os plugins**, clique em **Atualizar**. O launcher troca os que você já tem pelos mais novos do [hub](plugins/README.md), e suas opções continuam. Isso existe a partir da versão 1.0.4 e, dela em diante, também acontece sozinho quando você atualiza o launcher. A versão trocada fica guardada em `plugins-anteriores`, na pasta de dados do launcher. Plugins que não estão no hub não mudam.

## Plugins

O zip do launcher já traz todos. Para baixar só os que quiser, abra o hub:

[<img src="assets/hub.svg" width="248" alt="Hub de plugins">](plugins/README.md)

| | Plugin | O que faz |
| --- | --- | --- |
| <img src="plugins/entregar-quest/icon.svg" width="40" alt=""> | [Auto Turn In](plugins/entregar-quest/README.md) | Completa a quest quando você junta todos os itens, sozinho ou com uma tecla. |
| <img src="plugins/aceitar-drops/icon.svg" width="40" alt=""> | [Aceitar drops](plugins/aceitar-drops/README.md) | Aceita os itens da sua lista, sozinho ou com uma tecla. No Windows, põe um botão "sempre aceitar" nos drops do jogo. |
| <img src="plugins/sugerir-mapas/icon.svg" width="40" alt=""> | [Sugerir mapas](plugins/sugerir-mapas/README.md) | Sugere mapas quando você escreve `/join` no chat. Tab completa o nome. |
| <img src="plugins/moldura/icon.svg" width="40" alt=""> | [Nameplates](plugins/moldura/README.md) | Troca a borda da placa do seu personagem. Também aceita a [sua própria nameplate](plugins/moldura/CRIAR-NAMEPLATE.md), a partir da versão 1.0.12. Visível apenas para o usuário. |
| <img src="plugins/olho-no-estoque/icon.svg" width="40" alt=""> | [Olho no Estoque](plugins/olho-no-estoque/README.md) | Mostra sobre o jogo quantos você tem dos itens que marcar, ao lado do máximo de cada um. Um botão recolhe e expande o menu. |
| <img src="plugins/encantamentos/icon.svg" width="40" alt=""> | [Guia de Encantamentos](plugins/encantamentos/README.md) | Um botão sobre o jogo que abre uma janela com o que cada encantamento Awe, Forge e Darkness faz, os status e como conseguir. |
| <img src="plugins/pocoes/icon.svg" width="40" alt=""> | [Guia de Poções](plugins/pocoes/README.md) | Um botão sobre o jogo que abre uma janela com o que os melhores elixires, tônicos, poções e scrolls fazem, onde comprar e o que misturar para fazer. |
| <img src="plugins/esconder-descricao/icon.svg" width="40" alt=""> | [Esconder descrição das skills](plugins/esconder-descricao/README.md) | Tira o quadro branco que aparece no canto quando o mouse passa pela barra de skills. |
| <img src="plugins/traducao-beta/icon.svg" width="40" alt=""> | [BETA - Tradução PT-BR](plugins/traducao-beta/README.md) | **Versão de teste. RISCO DE BAN.** Mostra só o tutorial (`/join oaklore`) e a cidade (`/join battleon`) em português do Brasil. |

No Windows, o jogo fica dentro da janela do launcher. No Linux, ele abre em uma janela separada; deixe o launcher aberto, porque a conexão passa por ele.

## Como criar um plugin

Um plugin é uma pasta com alguns arquivos de texto. Dá para escrever à mão ou pedir a uma IA.

```
contar-drops/
  plugin.json   nome, permissões e opções (obrigatório)
  main.js       o código (obrigatório)
  README.md     o que ele faz e como usar
  icon.svg      ícone no estilo do jogo
```

O nome da pasta é o identificador: letras minúsculas, números e hífen. Todo plugin compartilhado aqui precisa de um ícone, com moldura dourada e um desenho inspirado no jogo: o [guia do ícone](AGENTS.md#ícone-do-plugin) tem a base pronta, as cores e o passo a passo. Ele pode ter até 200 KB. Enquanto você testa sem ícone, aparece uma peça de quebra-cabeça.

### Passo a passo

1. No launcher, abra a janela de plugins e clique em **Abrir pasta**.
2. Crie lá a pasta do seu plugin, com o `plugin.json` e o `main.js`. Comece pelo exemplo abaixo.
3. Clique no botão das **duas setinhas** para atualizar a lista e ligue o plugin. Se houver erro no `plugin.json`, ele aparece na lista.
4. Teste no jogo, com uma conta que possa ser perdida. O que o plugin escreve com `aqw.notify` aparece na aba **Atividade**.
5. Mudou algum arquivo? Clique nas duas setinhas de novo.

### Exemplo

Este plugin conta os drops e mostra o total de cada item na lista de atividade.

`plugin.json`:

```json
{
  "name": "Contar drops",
  "description": "Conta os itens que caíram e mostra o total de cada um.",
  "version": "1.0.0",
  "main": "main.js",
  "permissions": ["drops"],
  "settings": {
    "repetidos": { "type": "boolean", "label": "Só repetidos", "help": "Avisa só a partir do segundo item igual.", "default": false }
  }
}
```

`main.js`:

```js
let settings = await aqw.settings();
aqw.on('settings', (next) => { settings = next; });
const total = new Map(); // nome -> quantidade

aqw.on('drop', (drop) => {
  const qty = (total.get(drop.name) ?? 0) + drop.qty;
  total.set(drop.name, qty);
  if (!settings.repetidos || qty > 1) aqw.notify(`${drop.name}: ${qty}`);
});
```

### Com ajuda de uma IA

Copie o texto abaixo, troque a última linha pela sua ideia e envie para a IA que você usa. Se ela não abrir links, envie junto os arquivos [README.md](README.md) e [AGENTS.md](AGENTS.md).

```text
Crie um plugin para o Doomgate. Antes, leia:
https://raw.githubusercontent.com/Eldravan/aqw-launcher/main/README.md
https://raw.githubusercontent.com/Eldravan/aqw-launcher/main/AGENTS.md

- Entregue a pasta completa: plugin.json, main.js, README.md e icon.svg.
- O ícone é obrigatório: siga a parte "Ícone do plugin" do AGENTS.md.
- Use só as funções, os eventos e os tipos de opção que estão no README.
- Peça só as permissões necessárias.
- Se a ideia precisar de algo que não existe, me avise em vez de inventar.
- Escreva os textos em português simples.
- No fim, explique como testar no jogo e o que você não conseguiu testar.

O que o plugin deve fazer: <escreva aqui a sua ideia>
```

Confira o resultado no jogo antes de compartilhar: a IA pode errar.

### O plugin.json

| Campo | O que é |
| --- | --- |
| `name` | Nome que aparece na lista (obrigatório) |
| `main` | Arquivo do código (obrigatório). É um módulo JavaScript e pode usar `await` direto |
| `description` | O que ele faz, em uma ou duas frases |
| `author`, `version` | Quem fez e a versão |
| `permissions` | O que ele pode usar: `drops`, `quests`, `chat`, `maps`, `nameplate`, `skills`, `items`, `panel`, `window` e `translate`. Peça só o necessário; o jogador vê a lista |
| `settings` | As opções que o jogador pode mudar |
| `en` | Opcional: os mesmos textos em inglês. Veja [Dois idiomas](#dois-idiomas) |

Cada opção tem `type`, `label`, `help` e `default`. Os tipos são:

| Tipo | O que é |
| --- | --- |
| `boolean` | Ligado ou desligado. Com `"quick": true`, em uma só opção, ganha uma chave no botão flutuante do jogo, a partir do Doomgate 1.0.19 |
| `text` | Um texto |
| `list` | Uma lista, um item por linha. Com `"suggest": "drops"`, mostra os drops recentes para marcar com um clique e, no Windows, põe o botão ∞ na lista Custom Drops do jogo. Com `"suggest": "items"`, dá para procurar entre os itens de saquinho do jogador e, no Windows, marcar pelo olho na prévia do inventário; precisa do Doomgate 1.0.16 |
| `key` | Uma tecla que o jogador escolhe: F1 a F10, ou Ctrl/Alt com letra ou número. Gera o evento `key` |
| `delay` | Espera em ms entre os pedidos do plugin, de 400 a 60000. O launcher aplica sozinho |
| `choice` | Uma entre várias alternativas, em `"options": [{ "value", "label", "image" }]`. `image` é opcional: um SVG ou PNG da pasta do plugin, de até 1 MB. Precisa do Doomgate 1.0.8. Com `"own": "nameplate"` e a permissão `nameplate`, o jogador pode adicionar as molduras dele, a partir da 1.0.12: o valor vem como `minha:nome` ou `minha:nome-animada`, e `aqw.nameplate.show` aceita `minha:nome` |
| `button` | Um botão que gera o evento `button`. O último `aqw.notify` do plugin aparece ao lado dele |

### Dois idiomas

O launcher funciona em português e em inglês, e o seu plugin também pode. É opcional: escrito em um idioma só, ele aparece igual nos dois. Precisa do Doomgate 1.0.18; os mais antigos ignoram.

- **No `plugin.json`:** os textos principais são os em português, e o bloco `en` traz os em inglês. O que faltar nele fica como no texto principal. Os nomes e os valores das opções são os mesmos nos dois.

  ```json
  "en": {
    "name": "Count Drops",
    "description": "Counts the items that dropped and shows the total of each one.",
    "settings": {
      "repetidos": { "label": "Only repeated", "help": "Only tells you from the second equal item on." }
    }
  }
  ```

  Em uma opção `choice`, `"options": { "valor": "Nome em inglês" }` traduz as alternativas.
- **No `main.js`:** `aqw.language()` diz o idioma em uso, e o evento `language` avisa quando o jogador troca.

### Funções

| Função | Permissão | O que faz |
| --- | --- | --- |
| `aqw.on(evento, função)` | a do evento | Avisa quando algo acontece |
| `aqw.settings()` | nenhuma | Valores atuais das opções |
| `aqw.language()` | nenhuma | O idioma do launcher: `pt` ou `en`. Precisa do Doomgate 1.0.18; para funcionar também nos mais antigos, use `await aqw.language?.() ?? 'pt'` |
| `aqw.notify(texto)` | nenhuma | Escreve na lista de atividade |
| `aqw.drops.list()` | `drops` | Drops esperando resposta |
| `aqw.drops.accept(id)` | `drops` | Aceita um drop |
| `aqw.quests.list()` | `quests` | Quests aceitas e o progresso |
| `aqw.quests.complete(id)` | `quests` | Completa uma quest pronta |
| `aqw.maps.suggest([{ name, title }])` | `maps` | Mapas para sugerir no `/join`; `name` é o que se escreve e pode ter a sala, como `battleon-9999`. Devolve quantos foram aceitos |
| `aqw.maps.update(páginas)` | `maps` | Procura na AQW Wiki mapas fora das páginas dadas e devolve os novos |
| `aqw.maps.found()` | `maps` | Mapas achados nas buscas anteriores |
| `aqw.nameplate.show(imagem, efeitos)` | `nameplate` | Põe uma moldura na placa do personagem: um SVG ou PNG transparente da pasta do plugin, de até 1 MB. Ela ocupa o canto de 215x104 do palco do jogo, que mede 960x550; use a mesma proporção. Devolve `false` se não der para mostrar neste computador. `efeitos` é opcional: uma lista de até 12, como `{ type: 'pulse', x, y, size, color }`. Os tipos são `pulse` (um ponto que acende e apaga), `shine` (um reflexo que corre pela moldura, sem `x` e `y`), `embers` (brasas que sobem, só acima da placa), `glow` (as partes do desenho que já têm a cor pedida, como runas, acendem uma depois da outra; só usa `color`) e `flame` (uma chama que nasce no ponto e sobe `size`, pendendo para o lado de `lean`, de -1 a 1). A cor vai como `#ff8a1e`. Precisa do Doomgate 1.0.8, e `glow` e `flame`, do 1.0.14: antes disso, eles são ignorados. Um PNG animado (APNG) com o nome terminado em `-animada.png` mostra os próprios quadros a partir do Doomgate 1.0.15; antes disso, fica parado no primeiro |
| `aqw.nameplate.hide()` | `nameplate` | Tira a moldura |
| `aqw.skills.hideTips(esconder)` | `skills` | Com `true`, ou sem nada, a descrição não abre com o mouse na barra de skills; com `false`, volta. Devolve `false` se não der neste computador. Precisa do Doomgate 1.0.10 |
| `aqw.translate.start({ quests, scenes })` | `translate` | Troca textos do jogo pelos do `textos.json` da pasta do plugin: `{ maps, texts: { original: tradução }, figures }`. Só um plugin por vez; devolve `false` se outro já estiver traduzindo. Ainda em teste, pode mudar. Precisa do Doomgate 1.0.23 |
| `aqw.items.count([nomes])` | `items` | Quantos o jogador tem de cada item: `[{ name, qty, max, banked }]`, na mesma ordem. `qty` já soma o banco, que só é conhecido depois que o jogador o abre; `banked` é a parte do banco. `max` é o que o jogo disse; antes disso, o da AQW Wiki, ou `null`. Itens temporários não contam. Precisa do Doomgate 1.0.16 |
| `aqw.items.update([nomes])` | `items` | Procura de novo na AQW Wiki o máximo destes itens. Devolve `{ missing, failed }`: os nomes que ela não tem e quantos não deu para perguntar. Precisa do Doomgate 1.0.16 |
| `aqw.panel.show({ title, rows })` | `panel` | Mostra um menu sobre o jogo, que o jogador recolhe, expande, arrasta e prende. Recolhido, fica só o ícone do plugin. Cada linha é `{ text, value, full, empty }`: `full` deixa o valor verde, e `empty`, vermelho. Chame de novo para mudar. Devolve `false` se não der neste computador. Precisa do Doomgate 1.0.16. A partir do 1.0.19, cada plugin tem o seu menu; antes, só um aparecia por vez |
| `aqw.panel.toggle()` | `panel` | Recolhe ou expande o menu |
| `aqw.panel.hide()` | `panel` | Tira o menu |
| `aqw.window.show({ title, tabs })` | `window` | Põe o ícone do plugin sobre o jogo, e o clique nele abre uma janela com abas e cartões. Cada aba é `{ title, note, cards }`, e cada cartão, `{ title, tag, image, lines, picture }`: `picture`, opcional, é uma imagem maior embaixo do texto, `image` é um SVG ou PNG da pasta do plugin, e cada linha é `[rótulo, texto]` ou `[rótulo, texto, ícones]`, com ícones como `[['Necrot', 'necrot.svg']]`: cada um aparece antes da palavra. Chame de novo para mudar. Devolve `false` se o ícone não aparecer neste computador. Precisa do Doomgate 1.0.19 |
| `aqw.window.toggle()` | `window` | Abre ou fecha a janela |
| `aqw.window.hide()` | `window` | Tira o ícone e a janela |

Todas devolvem uma promessa, menos `aqw.on`.

### Eventos

| Evento | Permissão | Dados |
| --- | --- | --- |
| `drop` | `drops` | `{ id, name, qty }` |
| `drop:result` | `drops` | `{ id, name, ok }` |
| `quest:accepted` | `quests` | a quest |
| `quest:ready` | `quests` | a quest |
| `quest:result` | `quests` | `{ id, name, ok, message }` |
| `items` | `items` | `{}`; as quantidades podem ter mudado, chame `aqw.items.count` |
| `chat` | `chat` | `{ channel, text, from }` |
| `map` | nenhuma | `{ name }` |
| `settings` | nenhuma | as opções novas |
| `language` | nenhuma | `pt` ou `en`, o idioma que o jogador escolheu |
| `key` | nenhuma | `{ setting }`, a opção do tipo `key` que o jogador apertou |
| `button` | nenhuma | `{ setting }`, a opção do tipo `button` em que o jogador clicou |

Uma quest é `{ id, name, active, ready, times, limit, once, member, needsRewardChoice, requirements }`. `times` é quantas vezes dá para completar de uma vez; `limit` é `daily`, `weekly`, `monthly` ou `null`. Pode vir só com `id` se o jogo ainda não carregou os dados dela.

### Limites

Cada plugin roda isolado: não acessa arquivos, internet, senha nem outros plugins. Também não envia comandos livres ao jogo, só as funções acima.

### Compartilhar seu plugin

**Direto com alguém:** envie a pasta em um zip. A pessoa extrai na pasta de plugins, clica nas duas setinhas e liga. Antes de ligar um plugin de outra pessoa, veja as permissões que ele pede.

**Neste repositório:**

1. Faça um fork e coloque a pasta do seu plugin dentro de `plugins/`, com `README.md` e ícone.
2. Ponha seu plugin na tabela do [hub](plugins/README.md), copiando uma linha.
3. Teste no jogo. Com `npm start -- --plugins=plugins`, o launcher abre direto do código.
4. Rode `npm test`.
5. Abra um pull request dizendo o que o plugin faz, quais permissões usa e o que você testou.

Envie só a pasta do plugin e a linha do hub, com um ícone próprio, no estilo do guia. Se ele precisar de uma função que não existe, abra uma issue antes. O [guia para IA](AGENTS.md) explica o projeto por dentro.

## Desenvolvimento

```
npm install
npm start -- --plugins=plugins
npm test
npm run dist:win
npm run dist:linux
```

`dist:win` gera o instalador. Rode em uma pasta de caminho curto: o gerador falha quando o caminho passa do limite do Windows.
