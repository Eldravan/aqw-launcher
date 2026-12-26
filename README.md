<p align="center">
  <img src="assets/icon.png" width="160" alt="Ícone do AQW Launcher: guerreira ruiva de capuz">
</p>

<h1 align="center">AQW Launcher</h1>

Launcher não oficial de AdventureQuest Worlds com plugins, para Windows e Linux. Ele abre o jogo no Artix Games Launcher oficial, que cada pessoa baixa no [site da Artix](https://www.artix.com/experiments/artixexperimentallauncher/).

**Aviso:** as regras do AQW proíbem programas de terceiros e automação. Usar este launcher pode levar a suspensão ou banimento da conta. Não é um projeto da Artix.

## Baixar

**[Baixar para Windows](https://github.com/Eldravan/aqw-launcher/releases/latest)**. O zip tem o instalador, os plugins e um passo a passo. A versão para Linux ainda não foi testada; por enquanto, só dá para gerar pelo código.

## Como usar

1. Baixe e extraia o Artix Games Launcher (testado com a versão 9.3.0).
2. Instale e abra o AQW Launcher. O Windows pode avisar que não conhece o programa, porque ele não tem assinatura digital.
3. Clique em **Escolher o launcher da Artix** e selecione o executável (no Linux, o AppImage). Só precisa fazer isso uma vez: o AQW abre em seguida e, nas próximas vezes, abre direto.
4. Para usar plugins, clique na faixa com a setinha, à esquerda do jogo, e em **Abrir pasta de plugins**. Coloque lá a pasta de cada plugin.
5. Clique em **Procurar plugins** e ligue os que for usar. Clique na setinha de novo para recolher.

## Plugins

| Pasta | Plugin | O que faz |
| --- | --- | --- |
| `entregar-quest` | Auto Turn In | Completa a quest quando você junta todos os itens, sozinho ou com uma tecla |
| `aceitar-drops` | Aceitar drops | Aceita os itens da sua lista, sozinho ou com uma tecla |

### Auto Turn In

Completa as quests aceitas quando você já tem todos os itens.

- **Completar sozinho:** ligado, completa assim que a quest fica pronta. Desligado, só quando você aperta a tecla.
- **Tecla para completar (F8):** completa todas as quests prontas, uma depois da outra.
- **Não completar estas quests:** as que você colocar aqui, por nome ou número, ficam de fora.

Se você tem itens para completar a mesma quest várias vezes, ela é completada tudo de uma vez. Para aproveitar isso, use a tecla: no automático, ela é completada logo na primeira.

Ficam com você as quests em que é preciso escolher a recompensa, as que não pedem itens e as que têm tempo mínimo. Item equipado ou no banco não conta.

### Aceitar drops

Aceita só os itens da sua lista. Os outros continuam na tela, para você decidir.

- **Aceitar sozinho:** ligado, aceita assim que o item cai. Desligado, só quando você aperta a tecla.
- **Tecla para coletar (F9):** aceita todos os itens da lista que estão esperando.
- **Itens para aceitar:** a sua lista, um nome por linha, igual ao do jogo (em inglês).
- **Drops recentes:** ficam embaixo da lista e mostram os últimos itens que caíram. Clique no **+** para colocar o item na lista e no **✓** para tirar, sem digitar.

Se o inventário estiver cheio, o launcher avisa na lista de atividade.

### Nos dois

Para trocar a tecla, clique no botão dela e aperte outra: F1 a F10, ou Ctrl/Alt com letra ou número. Delete tira a tecla. Elas só funcionam com o jogo na frente.

Em **Espera (ms)**, escolha o tempo entre um pedido e outro, de 400 a 60000. O padrão é 1000 (1 segundo), para não derrubar o FPS. Cada plugin tem a sua. O launcher sempre soma de 100 a 1000 ms sorteados, para o tempo não ser sempre igual. Entre quests diferentes, o jogo exige pelo menos 1250 ms.

No Windows, o jogo fica dentro da janela do launcher. No Linux, ele abre em uma janela separada; deixe o launcher aberto, porque a conexão passa por ele.

## Como criar um plugin

Um plugin é uma pasta com um `plugin.json`. O nome da pasta é o identificador: letras minúsculas, números e hífen.

```json
{
  "name": "Meu plugin",
  "description": "O que ele faz, em uma frase.",
  "author": "Seu nome",
  "version": "1.0.0",
  "main": "main.js",
  "permissions": ["drops", "quests", "chat"],
  "settings": {
    "itens": { "type": "list", "label": "Itens", "help": "Um por linha.", "default": [] }
  }
}
```

Peça só as permissões que usar; elas aparecem ao passar o mouse no nome do plugin. Os tipos de opção são `boolean`, `text`, `list`, `key` (uma tecla que o jogador escolhe) e `delay` (espera em ms entre os pedidos do plugin, de 400 a 60000; o launcher aplica sozinho). Uma `list` com `"suggest": "drops"` mostra os drops recentes para marcar com um clique. O `main.js` é um módulo JavaScript e pode usar `await` direto.

### Funções

| Função | Permissão | O que faz |
| --- | --- | --- |
| `aqw.on(evento, função)` | a do evento | Avisa quando algo acontece |
| `aqw.settings()` | nenhuma | Valores atuais das opções |
| `aqw.notify(texto)` | nenhuma | Escreve na lista de atividade |
| `aqw.drops.list()` | `drops` | Drops esperando resposta |
| `aqw.drops.accept(id)` | `drops` | Aceita um drop |
| `aqw.quests.list()` | `quests` | Quests aceitas e o progresso |
| `aqw.quests.complete(id)` | `quests` | Completa uma quest pronta |

Todas devolvem uma promessa, menos `aqw.on`.

### Eventos

| Evento | Permissão | Dados |
| --- | --- | --- |
| `drop` | `drops` | `{ id, name, qty }` |
| `drop:result` | `drops` | `{ id, name, ok }` |
| `quest:accepted` | `quests` | a quest |
| `quest:ready` | `quests` | a quest |
| `quest:result` | `quests` | `{ id, name, ok, message }` |
| `chat` | `chat` | `{ channel, text, from }` |
| `map` | nenhuma | `{ name }` |
| `settings` | nenhuma | as opções novas |
| `key` | nenhuma | `{ setting }`, a opção do tipo `key` que o jogador apertou |

Uma quest é `{ id, name, active, ready, times, limit, once, member, needsRewardChoice, requirements }`. `times` é quantas vezes dá para completar de uma vez; `limit` é `daily`, `weekly`, `monthly` ou `null`. Pode vir só com `id` se o jogo ainda não carregou os dados dela.

### Limites

Cada plugin roda isolado: não acessa arquivos, internet, senha nem outros plugins. Também não envia comandos livres ao jogo, só as funções acima.

### Enviar seu plugin

1. Faça um fork deste repositório e coloque a pasta do seu plugin dentro de `plugins/`.
2. Teste no jogo. Com `npm start -- --plugins=plugins`, o launcher abre direto do código.
3. Abra um pull request dizendo o que o plugin faz, quais permissões usa e o que você testou.

Envie só a pasta do plugin. Se ele precisar de uma função que não existe, abra uma issue antes. O [guia para agentes](AGENTS.md) explica o projeto por dentro.

## Desenvolvimento

```
npm install
npm start -- --plugins=plugins
npm test
npm run dist:win
npm run dist:linux
```

`dist:win` gera o instalador. Rode em uma pasta de caminho curto: o gerador falha quando o caminho passa do limite do Windows.
