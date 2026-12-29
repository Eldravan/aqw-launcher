// Fontes: a AQW Wiki (https://aqwwiki.wikidot.com), em dezembro de 2026, e misturas testadas por jogadores.
// As misturas estimadas vêm da calculadora https://darkfirekiller.github.io/wiki/alchemy/, que também é palpite de jogadores.
// Os ícones são desenhos próprios, no estilo do jogo. As runas dos scrolls foram redesenhadas a partir das combinações da wiki.
// Cada texto é [português, inglês]. Cada cartão: [nome, imagem, resumo, ...linhas], e cada linha é [rótulo, texto, ícones]. Uma linha só com um nome é o desenho do craft.
const YOU = ['Você', 'You'], FOE = ['Alvo', 'Target'], COST = ['Custo', 'Cost'], WAIT = ['Cooldown', 'Cooldown'], CRAFT = ['Craft', 'Craft'], INK = ['Tinta', 'Ink'], MAKE = ['Fazer', 'Make'], DROP = ['Cai de', 'Drops'];
const both = (text) => [text, text];
// Poções: um cartão por efeito, com a melhor versão que não cobra nada. A Unstable, mais forte, tira algo em troca e quase ninguém usa: fica de fora.
const POTENT = both('Potent'), NORMAL = ['Comum', 'Regular'], SHOP = ['Loja', 'Shop'];
const sold = (what, whatEn, millions) => [SHOP, [`Gebo Shop, no /alchemyacademy: ${what} por ${millions} ${millions > 1 ? 'milhões' : 'milhão'} de gold`, `Gebo Shop, in /alchemyacademy: ${whatEn} for ${millions} million gold`]];
const brew = [SHOP, ['não vende; só fazendo', 'not sold; you have to make it']];
// A mistura de cada poção. Com "tested", o que saiu em um teste de jogadores; sem ele, é a melhor chance pela calculadora.
const drawn = (...names) => names.map((name) => [name, `ing-${name.toLowerCase().replace(' ', '-')}.svg`]); // o mesmo ícone da aba Alquimia
const mix = (a, b, tested, testedEn) => [MAKE, tested ? [`${a} + ${b}, no /alchemy. ${tested}`, `${a} + ${b}, in /alchemy. ${testedEn}`] : [`${a} + ${b}, no /alchemy (estimada)`, `${a} + ${b}, in /alchemy (estimated)`], drawn(a, b)];
const PLAYERS = ['Testada por jogadores', 'Tested by players'];
const gave = (times, pt, en) => [`Em um teste, ${times} misturas deram ${pt}`, `In one test, ${times} brews gave ${en}`];
const tonic = (name, stat, millions, ...more) => [`${name} Tonic`, `tonic-${name.toLowerCase()}`, both(stat), [NORMAL, [`+20% de ${stat}`, `+20% ${stat}`]], ...more, sold('10 comuns', '10 regular', millions)];

const ink = (name, rank, price) => [INK, [`${name} Ink: 5 por ${price} ou 1 Arcane Quill, com rank ${rank} de SpellCrafting`, `${name} Ink: 5 for ${price} or 1 Arcane Quill, with rank ${rank} SpellCrafting`]];
const runes = (amount) => [CRAFT, [`faz ${amount} de uma vez. Use estas runas:`, `makes ${amount} at once. Use these runes:`]];

const TABS = [
  [['Elixires', 'Elixirs'], ['Duram 15 minutos. Cada cartão diz o que misturar no /alchemy, com rank 8 de Alchemy; a aba Alquimia diz onde achar os ingredientes. A loja cobra em Gold Voucher 500k e, às vezes, mais 2.000 de gold. As comuns pedem rank 8.', 'They last for 15 minutes. Each card says what to mix in /alchemy, with rank 8 Alchemy; the Alchemy tab says where to find the reagents. The shop charges in Gold Voucher 500k and, sometimes, 2,000 more gold. The regular ones need rank 8.'], [
    ['Battle Elixir', 'elixir-battle', both('Physical Damage'), [POTENT, ['+25% de Physical Damage', '+25% Physical Damage']], mix('Rhison Blood', 'Doomatter'), sold('8 Potent', '8 Potent', 2)],
    ['Malevolence Elixir', 'elixir-malevolence', both('Magic Damage'), [POTENT, ['+25% de Magic Damage', '+25% Magic Damage']], mix('Doomatter', 'Nimblestem', ...gave(10, '47 Potent', '47 Potent')), sold('8 Potent', '8 Potent', 2)],
    ['Destruction Elixir', 'elixir-destruction', both('Crit Damage'), [POTENT, ['+50% de Crit Damage', '+50% Crit Damage']], mix('Dried Slime', 'Necrot', ...PLAYERS), sold('8 Potent', '8 Potent', 1)],
    ['Keen Elixir', 'elixir-keen', both('Crit Chance'), [NORMAL, ['+10% de Crit Chance', '+10% Crit Chance']], mix('Rhison Blood', 'Searbush', ...PLAYERS), sold('10 comuns', '10 regular', 1)],
    ['Trueshot Elixir', 'elixir-trueshot', both('Hit Chance + Crit Chance'), [POTENT, ['+10% de Hit Chance e +5% de Crit Chance', '+10% Hit Chance and +5% Crit Chance']], mix('Chaoroot', 'Nimblestem'), sold('8 Potent', '8 Potent', 1)],
    ['Velocity Elixir', 'elixir-velocity', both('Haste'), [NORMAL, ['+10% de Haste', '+10% Haste']], mix('Doomatter', 'Nimblestem'), sold('10 comuns', '10 regular', 1)],
    ['Elusion Elixir', 'elixir-elusion', both('Dodge'), [POTENT, ['+5% de Dodge', '+5% Dodge']], mix('Fish Oil', 'Trollola Nectar'), sold('8 Potent', '8 Potent', 1)],
    ['Divine Elixir', 'elixir-divine', ['Heals mais fortes', 'Stronger heals'], [NORMAL, ['seus heals curam +35%', 'your heals restore +35%']], mix('Moglin Tears', 'Dragon Scale'), brew],
    ['Crusader Elixir', 'elixir-crusader', both('Heal Power'), [NORMAL, ['+30% de Heal Power', '+30% Heal Power']], mix('Moglin Tears', 'Ice Vapor'), brew],
    ['Revitalize Elixir', 'elixir-revitalize', ['HoT: recupera HP aos poucos', 'HoT: recovers HP over time'], [POTENT, ['HoT que recupera HP o tempo todo', 'HoT that recovers HP the whole time']], mix('Chaoroot', 'Lemurphant Tears'), sold('6 Potent', '6 Potent', 1)],
  ]],
  [['Tônicos', 'Tonics'], ['Duram 15 minutos. Cada cartão diz o que misturar no /alchemy, com rank 8 de Alchemy; a aba Alquimia diz onde achar os ingredientes. A loja cobra em Gold Voucher 500k e, às vezes, mais 2.000 de gold. As comuns pedem rank 8.', 'They last for 15 minutes. Each card says what to mix in /alchemy, with rank 8 Alchemy; the Alchemy tab says where to find the reagents. The shop charges in Gold Voucher 500k and, sometimes, 2,000 more gold. The regular ones need rank 8.'], [
    tonic('Fate', 'LUK', 2, mix('Dried Slime', 'Trollola Nectar', ...gave(20, '95 comuns', '95 regular'))),
    tonic('Sage', 'INT', 1, mix('Arashtite Ore', 'Dragon Scale', ...gave(30, '73 comuns', '73 regular'))),
    tonic('Might', 'STR', 1, mix('Rhison Blood', 'Dragon Scale', ...gave(20, '67 comuns', '67 regular'))),
    tonic('Mastery', 'DEX', 1, mix('Nimblestem', 'Chaos Entity')),
    tonic('Wise', 'WIS', 1, mix('Moglin Tears', 'Chaoroot')),
    tonic('Body', 'END', 1, mix('Roc Tongue', 'Chaoroot')),
  ]],
  [['Poções', 'Potions'], ['Ativam na hora, ao usar. Cada cartão diz onde comprar ou o que misturar no /alchemy, com rank 8 de Alchemy. A aba Alquimia diz onde achar os ingredientes.', 'The effect is instant. Each card says where to buy it or what to mix in /alchemy, with rank 8 Alchemy. The Alchemy tab says where to find the reagents.'], [
    ['Potent Honor Potion', 'potion-honor', ['Muito dano por pouco tempo', 'A lot of damage for a short time'], [YOU, ['+75% de todo o dano, por 35 s', '+75% all damage, for 35s']], [COST, ['skills gastam 25% mais mana', 'skills cost 25% more mana']], mix('Chaoroot', 'Nimblestem', ...gave(10, '27 Honor e 32 Malice', '27 Honor and 32 Malice')), [SHOP, ['Gebo Shop, no /alchemyacademy: 5 por 1 Gold Voucher 500k. Pede rank 10 de Good', 'Gebo Shop, in /alchemyacademy: 5 for 1 Gold Voucher 500k. Needs rank 10 Good']]],
    ['Potent Malice Potion', 'potion-malice', ['A Honor do lado Evil', 'The Evil side of Honor'], [YOU, ['+75% de todo o dano, por 35 s', '+75% all damage, for 35s']], [COST, ['skills gastam 25% mais mana', 'skills cost 25% more mana']], mix('Chaoroot', 'Nimblestem', ...gave(10, '32 Malice e 27 Honor', '32 Malice and 27 Honor')), [SHOP, ['Gebo Shop, no /alchemyacademy: 5 por 1 Gold Voucher 500k. Pede rank 10 de Evil', 'Gebo Shop, in /alchemyacademy: 5 for 1 Gold Voucher 500k. Needs rank 10 Evil']]],
    ['Felicitous Philtre', 'potion-felicitous', ['Muita sorte (LUK) por pouco tempo', 'A lot of luck (LUK) for a short time'], [YOU, ['+50% de LUK, por 45 s', '+50% LUK, for 45s']], [SHOP, ['Gebo Shop, no /alchemyacademy: 25 por 2 Gold Voucher 100k', 'Gebo Shop, in /alchemyacademy: 25 for 2 Gold Voucher 100k']]],
    ['Endurance Draught', 'potion-endurance', ['Muito END (HP) por pouco tempo', 'A lot of END (HP) for a short time'], [YOU, ['+50% de END, por 45 s', '+50% END, for 45s']], [WAIT, both('60 s')], [SHOP, ['Gebo Shop, no /alchemyacademy: 25 por 2 Gold Voucher 100k', 'Gebo Shop, in /alchemyacademy: 25 for 2 Gold Voucher 100k']]],
    ['Creeping Horror', 'creeping-horror', ['STR e END por pouco tempo', 'STR and END for a short time'], [YOU, ['+40% de STR e de END, por 30 s', '+40% STR and END, for 30s']], [WAIT, both('60 s')], [SHOP, ["1.000 de gold cada, no Mad Chemist's Shop, no /crownsreach", "1,000 gold each, at the Mad Chemist's Shop, in /crownsreach"]]],
    ['Potent Soul Potion', 'potion-soul', ['Enche a mana', 'Refills your mana'], [YOU, ['recupera toda a mana, e as skills gastam metade por 15 s', 'restores all mana, and skills cost half for 15s']], [WAIT, ['60 s para usar outra', '60s to use another']], mix('Dried Slime', 'Necrot'), brew],
    ['Potent Life Potion', 'potion-life', ['Cura o grupo', 'Heals the group'], [YOU, ['cura muito HP de até 3 aliados, que recebem +25% de cura por 20 s', 'heals a lot of HP for up to 3 allies, who receive +25% healing for 20s']], mix('Lemurphant Tears', 'Dragon Scale'), brew],
    ['Barrier Potion', 'potion-barrier', ['Menos dano recebido', 'Less damage taken'], [POTENT, ['-25% do dano recebido, por 25 s', '-25% damage taken, for 25s']], mix('Roc Tongue', 'Ice Vapor'), brew],
  ]],
  [['Scrolls', 'Scrolls'], ['O craft é no /spellcraft, e a tinta é da Neveya, lá mesmo. Mystic Quills caem do Mana Imp, no /elemental. Mystic Parchment cai do Mana Elemental, no /gilead. O Arcane Quill custa 1 Gold Voucher 100k.', 'Craft in /spellcraft, where Neveya also sells the ink. Mystic Quills drop from Mana Imp, in /elemental. Mystic Parchment drops from Mana Elemental, in /gilead. The Arcane Quill costs 1 Gold Voucher 100k.'], [
    ['Scroll of Enrage', 'scroll-enrage', ['Taunt no alvo', 'Taunts the target'], [FOE, ['é forçado a atacar você por 6 s e causa 15% menos dano por 10 s', 'is forced to attack you for 6s and deals 15% less damage for 10s']], [WAIT, both('20 s')], ink('Zealous', 5, '2 Mystic Parchment'), runes(40), ['craft-enrage']],
    ['Scroll of Bane', 'scroll-bane', ['O efeito muda com o tipo do alvo', "The effect depends on the target's type"], [['Human', 'Human'], ['recebe DoT e só se cura com Lifesteal, por 10 s', 'takes a DoT and only heals through Lifesteal, for 10s']], [['Undead', 'Undead'], ['dano extra e stun de 3 s', 'bonus damage and a 3s stun']], [['Dragon', 'Dragon'], ['causa 30% menos dano e perde 30% de Damage Resistance, por 10 s', 'deals 30% less damage and loses 30% Damage Resistance, for 10s']], [['Element', 'Element'], ['você ganha +40% de dano e de Damage Resistance, por 10 s', 'you gain +40% damage and Damage Resistance, for 10s']], [['Chaos', 'Chaos'], ['você ganha +150% de Crit Damage e perde 30% de Crit Chance, por 10 s', 'you gain +150% Crit Damage and lose 30% Crit Chance, for 10s']], [WAIT, both('20 s')], ink('Runic', 2, '1 Mystic Quills'), runes(10), ['craft-bane']],
    ['Scroll of Dark Grip', 'scroll-dark-grip', ['O alvo recebe mais dano', 'The target takes more damage'], [FOE, ['recebe +20% de dano e perde 20% de Haste, por 16 s', 'takes +20% damage and loses 20% Haste, for 16s']], [WAIT, both('60 s')], [['Pede', 'Needs'], ['ser Legend', 'Legend membership']], ink('Runic', 2, '1 Mystic Quills'), runes(10), ['craft-dark-grip']],
    ['Scroll of Life Steal', 'scroll-life-steal', ['Rouba HP do alvo', 'Steals HP from the target'], [YOU, ['tira HP do alvo e passa para você', 'takes HP from the target and gives it to you']], [WAIT, both('60 s')], [SHOP, ['não tem craft: 1.111 de gold cada, com o Reens, no /arcangrove', 'no craft: 1,111 gold each, from Reens, in /arcangrove']]],
    ['Vigil', 'vigil', ['Protege dos pesadelos', 'Protects from nightmares'], [YOU, ['por 6 s, não recebe o Nightmare nem o Bad Dreams. Use antes: não tira o que já pegou', 'for 6s, you do not get Nightmare or Bad Dreams. Use it before: it does not remove one you already have']], [['Onde usar', 'Use on'], ['God of the Depths, Voice in the Sea e Mechabinky & Raxborg 2.0', 'God of the Depths, Voice in the Sea and Mechabinky & Raxborg 2.0']], [WAIT, both('20 s')], [SHOP, ['não tem craft: 1 de gold cada, com a Tara, no /seavoice', 'no craft: 1 gold each, from Tara, in /seavoice']]],
  ]],
  [['Alquimia', 'Alchemy'], ['Onde achar os ingredientes. Quem vende é a Alina, no /alchemyacademy: cada Dragon Runestone sai por 100 mil de gold (1 Gold Voucher 100k). Todos empilham até 100, menos o Chaos Entity, que vai até 300.', 'Where to find the reagents. Alina sells them, in /alchemyacademy: each Dragon Runestone costs 100,000 gold (1 Gold Voucher 100k). They all stack up to 100, except Chaos Entity, which goes up to 300.'], [
    ['Como fazer', 'icon', ['No /alchemy, com rank 8 de Alchemy', 'In /alchemy, with rank 8 Alchemy'], [['Leve', 'Bring'], ['1 de cada ingrediente e 1 Dragon Runestone por mistura', '1 of each reagent and 1 Dragon Runestone per brew']], [['Runa', 'Rune'], ['escolha a Dragon Runestone no nível 41+. Só ela faz as Potent, e a mistura anda sozinha', 'pick the Dragon Runestone at level 41+. Only it makes the Potent ones, and the brew runs by itself']], [['Sorte', 'Luck'], ['o resultado varia: também saem outras poções. As estimadas são palpites de jogadores', 'results vary: other potions come out too. The estimated ones are guesses by players']]],
    ['Dragon Runestone', 'ing-dragon-runestone', ['A runa das poções fortes', 'The rune for strong potions'], [SHOP, ['1 por 1 Gold Voucher 100k, ou 10 por 2 Gold Voucher 500k', '1 for 1 Gold Voucher 100k, or 10 for 2 Gold Voucher 500k']]],
    ['Arashtite Ore', 'ing-arashtite-ore', ['INT', 'INT'], [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']], [DROP, ['Deathmole, no /orecavern', 'Deathmole, in /orecavern']]],
    ['Chaos Entity', 'ing-chaos-entity', ['STR, INT e DEX', 'STR, INT and DEX'], [SHOP, ['Jera Shop, no /alchemyacademy: 1 por 1 Gold Voucher 100k', 'Jera Shop, in /alchemyacademy: 1 for 1 Gold Voucher 100k']]],
    ['Chaoroot', 'ing-chaoroot', ['Honor e Malice', 'Honor and Malice'], [SHOP, ['10 por 300 mil de gold com o Swindle, no /tercessuinotlim', '10 for 300,000 gold from Swindle, in /tercessuinotlim']], [DROP, ['Escherion, no /escherion', 'Escherion, in /escherion']]],
    ['Doomatter', 'ing-doomatter', both('Physical + Magic Damage'), [SHOP, ['2 por 1 Dragon Runestone, ou 10 por 300 mil de gold com o Swindle, no /tercessuinotlim', '2 for 1 Dragon Runestone, or 10 for 300,000 gold from Swindle, in /tercessuinotlim']]],
    ['Dragon Scale', 'ing-dragon-scale', both('Heal'), [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']], [DROP, ['Draconians, no /lair', 'Draconians, in /lair']]],
    ['Dried Slime', 'ing-dried-slime', both('LUK + Crit Damage'), [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']], [DROP, ['Slimeskull, no /maul', 'Slimeskull, in /maul']]],
    ['Fish Oil', 'ing-fish-oil', both('Dodge'), [SHOP, ['3 por 1 Dragon Runestone', '3 for 1 Dragon Runestone']]],
    ['Ice Vapor', 'ing-ice-vapor', both('Damage Resistance + Heal Power'), [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']], [DROP, ['Water Draconian, no /lair', 'Water Draconian, in /lair']]],
    ['Lemurphant Tears', 'ing-lemurphant-tears', both('Heal + HoT'), [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']], [DROP, ['Lemurphant, no /ravinetemple', 'Lemurphant, in /ravinetemple']]],
    ['Moglin Tears', 'ing-moglin-tears', both('WIS + Heal'), [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']]],
    ['Necrot', 'ing-necrot', both('Mana + Crit Damage'), [SHOP, ['2 por 1 Dragon Runestone, ou 10 por 300 mil de gold com o Swindle, no /tercessuinotlim', '2 for 1 Dragon Runestone, or 10 for 300,000 gold from Swindle, in /tercessuinotlim']], [DROP, ['Skeleton Fighter, no /deathsrealm', 'Skeleton Fighter, in /deathsrealm']]],
    ['Nimblestem', 'ing-nimblestem', both('DEX + Hit Chance + Haste'), [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']], [DROP, ['Swamp Frogdrake, no /mudluk', 'Swamp Frogdrake, in /mudluk']]],
    ['Rhison Blood', 'ing-rhison-blood', both('STR + Crit Chance'), [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']], [DROP, ['Rhison, no /bloodtusk', 'Rhison, in /bloodtusk']]],
    ['Roc Tongue', 'ing-roc-tongue', both('END + Damage Resistance'), [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']], [DROP, ['Rock Roc, no /roc', 'Rock Roc, in /roc']]],
    ['Searbush', 'ing-searbush', both('Magic Damage + Crit Chance'), [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']], [DROP, ['Living Fire, no Mount Mafic', 'Living Fire, in Mount Mafic']]],
    ['Trollola Nectar', 'ing-trollola-nectar', both('LUK + Crit Chance + Dodge'), [SHOP, ['2 por 1 Dragon Runestone', '2 for 1 Dragon Runestone']], [DROP, ['Trollola Plant, no /bloodtusk', 'Trollola Plant, in /bloodtusk']]],
  ]],
];

function show(language) {
  const say = ([pt, en]) => (language === 'en' ? en : pt);
  return aqw.window.show({
    title: say(['Poções e Scrolls', 'Potions and Scrolls']),
    tabs: TABS.map(([title, note, cards]) => ({ title: say(title), note: say(note),
      cards: cards.map(([name, image, tag, ...lines]) => ({ title: name === 'Como fazer' ? say([name, 'How to brew']) : name, image: `${image}.svg`, tag: say(tag),
        lines: lines.filter((line) => line.length > 1).map(([label, text, icons]) => [say(label), say(text), icons]), picture: lines.filter((line) => line.length === 1).map(([file]) => `${file}.svg`)[0] })) })),
  });
}

const language = await aqw.language();
aqw.on('language', show);
aqw.on('key', () => aqw.window.toggle());
if (!await show(language)) aqw.notify(language === 'en' ? 'The button only shows on Windows, with the game inside the Doomgate window. The key also opens the guide.' : 'O botão só aparece no Windows, com o jogo dentro da janela do Doomgate. A tecla também abre o guia.');
