'use strict';
// Idioma do launcher. Os textos ficam em português no código, dentro de t('...'), e aqui está o inglês de cada um.
// Vale para as telas (<script src="lang.js">) e para src/ (require('../ui/lang')). Um teste avisa se faltar algum.
const Lang = (() => {
  const ENGLISH = {
    // Telas
    'Plugins do Doomgate': 'Doomgate plugins',
    'Configurações do Doomgate': 'Doomgate settings',
    'Botão do Doomgate': 'Doomgate button',
    'Menu do plugin': 'Plugin menu',
    'Acompanhar item': 'Track item',
    'Moldura da placa': 'Nameplate frame',
    'Barra de skills': 'Skill bar',
    'Sugestões de mapas': 'Map suggestions',
    'Sempre aceitar': 'Always accept',
    'Escolher outro launcher': 'Choose another launcher',
    'Fechar': 'Close',
    'Atividade': 'Activity',
    'Procurar na lista': 'Search the list',
    'Abrir a pasta de plugins': 'Open the plugins folder',
    'Abrir pasta': 'Open folder',
    'Atualizar lista de plugins': 'Refresh plugin list',
    'Configurações': 'Settings',
    'escolhe ·': 'picks ·',
    'vai': 'goes',
    'Idioma': 'Language',
    // Abertura
    'Tentar de novo': 'Try again',
    'Jogar': 'Play',
    'Escolher o launcher da Artix': 'Choose the Artix launcher',
    'Abrindo o jogo…': 'Opening the game…',
    'O jogo está aberto em outra janela.': 'The game is open in another window.',
    'Só na primeira vez: mostre onde está o Artix Games Launcher.': 'First time only: show where your Artix Games Launcher is.',
    'Escolha o Artix Games Launcher': 'Choose the Artix Games Launcher',
    'O launcher da Artix que você escolheu não abriu o jogo. Baixe a versão mais nova no site da Artix e escolha o "Artix Games Launcher" que vem nela.': 'The Artix launcher you chose did not open the game. Download the latest version from the Artix website and choose the "Artix Games Launcher" that comes with it.',
    'O jogo ainda não carregou. Confira a internet. Se continuar assim, baixe a versão mais nova do launcher da Artix e escolha-a aqui.': 'The game has not loaded yet. Check your internet connection. If this continues, download the latest Artix launcher and choose it here.',
    'O jogo fechou com o código {code}.': 'The game closed with code {code}.',
    // Menu e botões sobre o jogo
    'Mostrar {title}': 'Show {title}',
    'Mostrar {title}. Arraste para mudar de lugar': 'Show {title}. Drag to move',
    'Recolher': 'Collapse',
    'Recolher. Arraste para mudar de lugar': 'Collapse. Drag to move',
    'Soltar': 'Unpin',
    'Fixar no lugar': 'Pin in place',
    'Parar de acompanhar': 'Stop tracking',
    'Acompanhar': 'Track',
    // Opções dos plugins
    'Nenhuma': 'None',
    'Aperte a tecla…': 'Press a key…',
    'F1 a F10, ou Ctrl/Alt com letra ou número. Esc cancela, Delete tira a tecla.': 'F1 to F10, or Ctrl/Alt with a letter or number. Esc cancels, Delete clears the key.',
    'Drops recentes: clique para aceitar sempre': 'Recent drops: click to always accept',
    'Procurar nos seus itens': 'Search your items',
    'Entre no jogo para escolher entre os seus itens.': 'Log in to the game to choose from your items.',
    'Os do banco aparecem depois que você o abre no jogo.': 'Bank items show up after you open your bank in the game.',
    'Nenhum item seu com esse nome. Se ainda não tem, escreva o nome na lista.': 'You have no item with that name. If you do not have it yet, type its name in the list.',
    'Mostrando 8 de {total}. Escreva mais do nome.': 'Showing 8 of {total}. Type more of the name.',
    'Clique para marcar.': 'Click to add.',
    'Ligue o plugin para usar.': 'Turn the plugin on to use this.',
    'Suas molduras': 'Your frames',
    'Quer usar a sua? Adicione a imagem parada, a animada ou as duas. O guia ensina a criar, sozinho ou com uma IA.': 'Want to use your own? Add the still image, the animated one, or both. The guide shows how to make one, by yourself or with an AI.',
    'Adicionar': 'Add',
    'Adicionar animada': 'Add animated',
    'Remover': 'Remove',
    'Remover mesmo?': 'Really remove?',
    'Removida. Ela foi para a Lixeira.': 'Removed. It is in the Recycle Bin.',
    'Não deu para remover. Tente de novo.': 'Could not remove it. Try again.',
    'Preparando a animação… Pode levar alguns segundos.': 'Preparing the animation… This may take a few seconds.',
    'Preparando a imagem…': 'Preparing the image…',
    'Pronto. Cortei as partes que cobriam o nome, as barras ou o rosto.': 'Done. The parts covering the name, the bars or the face were cut out.',
    'Pronto.': 'Done.',
    'Guia': 'Guide',
    // Lista, hub e atividade
    'Ligar {name}': 'Turn on {name}',
    'Você já tem': 'Installed',
    'versão {version}': 'version {version}',
    'por {author}': 'by {author}',
    'pode: {list}': 'can: {list}',
    'Abrir': 'Open',
    'Baixando…': 'Downloading…',
    'Baixar': 'Download',
    'Procurando…': 'Searching…',
    'Você já tem todos os plugins do hub.': 'You already have every plugin in the hub.',
    'Escolha um e clique em Baixar. Ele vem desligado; ligue na aba Plugins.': 'Pick one and click Download. It comes turned off; turn it on in the Plugins tab.',
    'Procurar': 'Search',
    'Plugins do Doomgate, no GitHub': 'Doomgate plugins, on GitHub',
    'Nada por enquanto. Os avisos dos plugins aparecem aqui.': 'Nothing yet. Plugin messages show up here.',
    'Nenhum plugin instalado. Baixe na aba Hub, ou coloque a pasta do plugin na pasta de plugins e clique nas duas setinhas ao lado.': 'No plugins installed. Download one in the Hub tab, or put its folder in the plugins folder and click the two arrows on the left.',
    'Ligado': 'On',
    'Desligado': 'Off',
    'Conectado ao jogo': 'Connected to the game',
    'Jogo aberto': 'Game open',
    'Jogo fechado': 'Game closed',
    // Aba Launcher
    'Procura uma versão nova no GitHub.': 'Looks for a new version on GitHub.',
    'Verificar': 'Check',
    'Você já tem a versão mais recente.': 'You already have the latest version.',
    'Versão {version} disponível. É rápida: o jogo fecha, e o launcher abre de novo sozinho, já com os plugins novos.': 'Version {version} is available. It is quick: the game closes, and the launcher reopens by itself with the new plugins.',
    'Versão {version} disponível. O jogo fecha, e o launcher abre de novo sozinho, já com os plugins novos.': 'Version {version} is available. The game closes, and the launcher reopens by itself with the new plugins.',
    'Versão {version} disponível. Aqui não dá para instalar sozinho: baixe na página do GitHub.': 'Version {version} is available. It cannot be installed automatically here: download it from the GitHub page.',
    'Atualizar': 'Update',
    'Abrir página': 'Open page',
    'Baixando a versão {version}: {percent}%': 'Downloading version {version}: {percent}%',
    'Atualizando. O launcher já abre de novo.': 'Updating. The launcher will reopen in a moment.',
    'Não deu para atualizar: {why}.': 'Could not update: {why}.',
    'Atualizar o launcher': 'Update the launcher',
    'Procurando e baixando…': 'Searching and downloading…',
    'Troca os que você já tem pelos mais novos do hub. Suas opções continuam.': 'Replaces the ones you have with the latest from the hub. Your settings are kept.',
    'Atualizar os plugins': 'Update the plugins',
    'Coloque suas imagens na pasta e escolha uma. Como você está jogando, a troca aparece quando o jogo abrir de novo.': 'Put your images in the folder and pick one. Since you are playing, the change shows up the next time the game opens.',
    'Coloque suas imagens na pasta e escolha uma. As deitadas e grandes ficam melhores.': 'Put your images in the folder and pick one. Large landscape images look best.',
    'Trocando a imagem…': 'Changing the image…',
    'Não deu para abrir {name}. Tente outra imagem.': 'Could not open {name}. Try another image.',
    'Pronto. A imagem aparece quando o jogo abrir de novo.': 'Done. The image shows up the next time the game opens.',
    'Pronto. A imagem aparece quando você fechar esta janela.': 'Done. The image shows up when you close this window.',
    'Não deu para trocar a imagem. Tente de novo.': 'Could not change the image. Try again.',
    'Original do jogo': 'Original from the game',
    'Imagem da tela de login': 'Login screen image',
    'Trocar': 'Change',
    'Escolher': 'Choose',
    'O programa oficial da Artix, que abre o jogo. Só troque se ele mudou de pasta ou de versão.': 'The official Artix program that opens the game. Only change it if it moved to another folder or version.',
    'Ao trocar, o jogo fecha e abre de novo.': 'Changing it closes and reopens the game.',
    'Launcher da Artix': 'Artix launcher',
    'Nenhum escolhido.': 'None chosen.',
    'Launcher não oficial de AdventureQuest Worlds com suporte a plugins. Ele abre o jogo pelo programa da Artix, e cada recurso extra é um plugin que você liga, configura ou cria.': 'Unofficial AdventureQuest Worlds launcher with plugin support. It opens the game through the Artix program, and every extra feature is a plugin you can turn on, set up or create.',
    // Avisos na aba Atividade
    'A tecla {key} já é usada por outro programa. Escolha outra.': 'The {key} key is already used by another program. Choose another one.',
    'As sugestões de mapas não funcionaram neste computador.': 'Map suggestions did not work on this computer.',
    '{name}: entrou na lista de sempre aceitar.': '{name}: added to the always accept list.',
    '{name}: baixado do hub. Ligue na aba Plugins.': '{name}: downloaded from the hub. Turn it on in the Plugins tab.',
    'Não deu para juntar as janelas; o jogo abre em uma janela separada.': 'The windows could not be joined; the game opens in a separate window.',
    // Atualização e hub
    'o Windows não deixou abrir o instalador': 'Windows did not allow the installer to open',
    'depois das {time}': 'after {time}',
    'mais tarde': 'later',
    'o GitHub limita quantas buscas cada internet faz por hora; tente de novo {when}': 'GitHub limits how many searches each connection can make per hour; try again {when}',
    'o GitHub respondeu {status}': 'GitHub answered {status}',
    'a conexão falhou': 'the connection failed',
    'o GitHub respondeu em um formato diferente': 'GitHub answered in an unexpected format',
    'o arquivo baixado não confere com o do GitHub, e nada foi instalado': 'the downloaded file does not match the one on GitHub, and nothing was installed',
    'o arquivo baixado não confere com o do GitHub': 'the downloaded file does not match the one on GitHub',
    'o zip está com problema': 'the zip file is damaged',
    'Precisa de um Doomgate mais novo. Atualize na aba Launcher.': 'Needs a newer Doomgate. Update in the Launcher tab.',
    'Não deu para abrir o hub: {why}.': 'Could not open the hub: {why}.',
    'Não deu para baixar: {why}.': 'Could not download: {why}.',
    'Atualizado: {list}.': 'Updated: {list}.',
    'Não deu para atualizar {list}.': 'Could not update {list}.',
    'Seus plugins já estão em dia.': 'Your plugins are already up to date.',
    'Nenhum dos seus plugins está no hub.': 'None of your plugins are in the hub.',
    '(agora também pode: {list})': '(can now also: {list})',
    'já existe uma pasta com esse nome; clique nas duas setinhas, na aba Plugins': 'a folder with that name already exists; click the two arrows in the Plugins tab',
    // Permissões
    'Ver e aceitar drops': 'See and accept drops',
    'Ver e completar quests': 'See and complete quests',
    'Ler o chat': 'Read the chat',
    'Sugerir mapas quando você escreve /join': 'Suggest maps when you type /join',
    'Pôr uma moldura na placa do seu personagem': 'Put a frame on your nameplate',
    'Esconder a descrição das skills': 'Hide skill descriptions',
    'Ver quantos itens você tem': 'See how many items you have',
    'Mostrar um menu sobre o jogo': 'Show a menu over the game',
    // Problemas em um plugin
    'A opção "{key}" precisa de "options", cada uma com "value".': 'The setting "{key}" needs "options", each with a "value".',
    'O nome da pasta só pode ter letras minúsculas, números e hífen.': 'The folder name can only have lowercase letters, numbers and hyphens.',
    'Falta "name" no plugin.json.': 'Missing "name" in plugin.json.',
    '"permissions" precisa ser uma lista.': '"permissions" must be a list.',
    'Permissão desconhecida: {name}': 'Unknown permission: {name}',
    'Arquivo não encontrado: {name}': 'File not found: {name}',
    '"main" precisa ficar dentro da pasta do plugin.': '"main" must be inside the plugin folder.',
    'Tipo inválido na opção "{key}".': 'Invalid type in the setting "{key}".',
    'Falta "main" no plugin.json.': 'Missing "main" in plugin.json.',
    'Este plugin não aceita molduras suas.': 'This plugin does not accept your own frames.',
    'Imagem inválida.': 'Invalid image.',
    'Dá para ter até {max} molduras suas. Remova uma antes.': 'You can have up to {max} frames of your own. Remove one first.',
    'Plugin desligado.': 'Plugin is off.',
    'O plugin não pediu a permissão "{name}".': 'The plugin did not ask for the "{name}" permission.',
    'Imagem não encontrada: {name}': 'Image not found: {name}',
    'a busca na wiki não está disponível': 'the wiki search is not available',
    'sem resposta da wiki': 'no answer from the wiki',
    'Função desconhecida: {name}': 'Unknown function: {name}',
    'a wiki respondeu {status}': 'the wiki answered {status}',
    'a lista de mapas da wiki mudou de formato': 'the map list on the wiki changed its format',
    'O jogo não está conectado.': 'The game is not connected.',
    'Esse item não está na lista de drops.': 'That item is not in the drop list.',
    'O jogador já pediu esse item.': 'The player already asked for that item.',
    'O jogador já pediu para completar essa quest.': 'The player already asked to complete that quest.',
    'Essa quest ainda não está pronta.': 'That quest is not ready yet.',
    'Essa quest pede para escolher a recompensa.': 'That quest asks you to choose the reward.',
    // Moldura do jogador
    'A animação é longa demais. Use até 4 segundos.': 'The animation is too long. Use up to 4 seconds.',
    'Não deu para abrir a animação. Use APNG, WebP ou GIF.': 'Could not open the animation. Use APNG, WebP or GIF.',
    'Não deu para abrir a imagem. Use um PNG.': 'Could not open the image. Use a PNG.',
    'Esta imagem está parada. Para ela, use o botão Adicionar.': 'This image is not animated. Use the Add button for it.',
    'A imagem tem {w}x{h}. Use 1536x1024, como o molde, ou 1075x520.': 'The image is {w}x{h}. Use 1536x1024, like the template, or 1075x520.',
    'A imagem é pequena demais ({w}x{h}). Use 1536x1024 ou 1075x520.': 'The image is too small ({w}x{h}). Use 1536x1024 or 1075x520.',
    'O fundo precisa ser transparente ou rosa liso (#FF00FF), como no molde.': 'The background must be transparent or solid magenta (#FF00FF), like the template.',
    'Não sobrou nada da moldura. Desenhe em volta da placa, como no molde.': 'Nothing was left of the frame. Draw around the nameplate, like the template.',
    'Os quadros da animação são todos iguais.': 'All frames of the animation are the same.',
    'A animação ficou pesada demais. Use menos quadros.': 'The animation is too heavy. Use fewer frames.',
  };

  let language = 'pt';
  /** O texto no idioma em uso; {nome} recebe o valor de `values`. Sem tradução, fica o português. */
  const t = (text, values = {}) => ((language === 'en' && ENGLISH[text]) || text)
    .replace(/\{(\w+)\}/g, (all, name) => values[name] ?? all);
  return {
    ENGLISH, t,
    get language() { return language; },
    set language(value) { language = value === 'en' ? 'en' : 'pt'; },
    /** Para datas e ordem alfabética; em inglês, as do próprio computador. */
    get locale() { return language === 'en' ? undefined : 'pt-BR'; },
    /** O idioma para um Windows neste idioma: português para qualquer português, inglês para o resto. */
    detect: (system) => (/^pt\b/i.test(system ?? '') ? 'pt' : 'en'),
  };
})();

if (typeof module === 'object') module.exports = Lang;
else {
  // Textos que já vêm no HTML: guarda o português de cada um e troca no lugar, também quando o idioma muda.
  const spots = [];
  const spot = (node, key, text = node[key]) => { if (text && Object.hasOwn(Lang.ENGLISH, text.trim())) spots.push([node, key, text]); };
  spot(document, 'title');
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  for (let node; (node = walker.nextNode());) {
    if (node.nodeType === Node.TEXT_NODE) spot(node, 'data');
    else for (const key of ['title', 'placeholder', 'ariaLabel']) spot(node, key);
  }
  Lang.apply = (language) => {
    Lang.language = language;
    document.documentElement.lang = Lang.language === 'en' ? 'en' : 'pt-BR';
    for (const [node, key, text] of spots) node[key] = text.replace(text.trim(), Lang.t(text.trim()));
  };
  Lang.apply(launcher.language);
  launcher.on('language', Lang.apply); // antes de cada tela, que depois redesenha o resto
}
