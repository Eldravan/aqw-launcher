# AQW Launcher: guia para outro agente

Resumo de como o projeto funciona, como foi feito e como criar plugins. Vale para a versão 0.6.0. A lista completa de funções e eventos fica no [README](README.md).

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
| `embed.js` | Windows: prende a janela do jogo sobre a do launcher |
| `engine.js` | Abre e fecha o motor da Artix |
| `protocol.js` | Separa e interpreta as mensagens |
| `resume.js` | Acerta a contagem de mensagens quando a conexão é retomada |
| `quest-log.js` | Registro para testes (`--quest-log`) |

O menu lateral fica em `ui`.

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

1. Crie uma pasta com letras minúsculas, números e hífen, como `contar-drops`.
2. Coloque nela o `plugin.json` e o `main.js`.
3. No launcher, abra o menu, clique em **Abrir pasta de plugins** e copie a pasta para lá.
4. Clique em **Procurar plugins** e ligue o plugin.

O exemplo abaixo conta os drops e mostra o total de cada item na lista de atividade.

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

### Cuidados

- Peça só as permissões que usar: `drops`, `quests` ou `chat`.
- Tipos de opção: `boolean`, `text`, `list`, `key` (uma tecla que o jogador escolhe) e `delay` (espera em ms, de 400 a 60000). Teclas aceitas: F1 a F10, ou Ctrl/Alt com letra ou número.
- Uma opção `key` gera o evento `key` com `{ setting }`. Ela só funciona com o jogo conectado e na frente.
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
| `ui/` | Menu lateral |
| `plugins/` | Plugins que acompanham o launcher |
| `test/` | Testes |

O perfil guarda opções, plugins instalados e login salvo. Nunca publique o conteúdo dele.

### Publicar uma versão

1. Aumente a versão no `package.json` e no `package-lock.json`.
2. Copie o projeto para uma pasta de caminho curto e rode `npm run dist:win` lá.
3. Teste o programa gerado com um perfil vazio.
4. Monte o zip com o instalador, `LEIA-ME.txt` e `plugins/`.
5. Envie o código, crie a versão no GitHub e baixe sem login para comparar o arquivo.

## 5. Problemas já resolvidos

| Problema | Causa e solução |
| --- | --- |
| Dois chats sobrepostos no jogo | Usar `Loader4.swf`, como o launcher oficial, e não o `Loader3` |
| Motor trava ao prender a janela | Só mexer na janela com o jogo já carregando, e sem `SetParent` |
| Instalador falha com "could not open file" | Caminho longo demais; gerar em pasta curta |
| Não dá para substituir o programa | O launcher está aberto; feche antes |
| Janela cresce a cada clique no menu | O zoom do Windows arredonda; guardar o tamanho pedido |

## 6. Limites

- As regras do AQW proíbem programas de terceiros e automação, e usar pode dar ban. Deixe isso claro e teste só com uma conta que possa ser perdida.
- Não digite senhas, não envie mensagens no chat pelo jogador e não feche o jogo dele sem avisar.
- Escreva os textos do launcher em português simples.

## 7. O que falta

- Testar no jogo a tecla de coletar drops (F9), vários drops caindo juntos e uma espera (`delay`) diferente da padrão. A tecla de completar quests (F8), a coleta automática e a espera de 1 segundo com o atraso sorteado já funcionaram.
- Testar completar a mesma quest várias vezes, quests diárias e de member, e drops com o inventário cheio.
- Testar no Linux e no PC de outra pessoa.
