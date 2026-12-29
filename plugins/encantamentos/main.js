// Fontes: o guia da Artix (https://www.aq.com/Lore/Guides/EnhancementTraits) e a AQW Wiki, em dezembro de 2026.
// As imagens são desenhos próprios, no estilo do jogo: nenhuma vem dele.
// Cada texto é [português, inglês]. Os termos do jogo (Haste, DoT, Crit Chance, stack...) ficam em inglês nos dois. Cada encantamento: [nome, imagem, resumo, ...linhas], e cada linha é [rótulo, texto].
const ON = ['Ativa', 'Triggers'], HIT = ['Dano', 'Damage'], YOU = ['Você', 'You'], FOE = ['Alvo', 'Target'], COST = ['Custo', 'Cost'], STATS = both('Stats'), QUEST = both('Quest');
function both(text) { return [text, text]; }
const quest = (name) => [QUEST, both(name)];
const forge = [STATS, both('STR, INT, LUK')];
const auto = (chance, chanceEn, wait) => [ON, [`no Auto Attack (skill 1), ${chance} de chance, ${wait ? `cooldown de ${wait} s` : 'sem cooldown'}`, `on Auto Attack (skill 1), ${chanceEn} chance, ${wait ? `${wait}s cooldown` : 'no cooldown'}`]];
const skill = (key, wait) => [ON, [`ao usar a skill ${key}, 100% de chance, ${wait ? `cooldown de ${wait} s` : 'sem cooldown'}`, `when you use skill ${key}, 100% chance, ${wait ? `${wait}s cooldown` : 'no cooldown'}`]];
const always = [ON, ['sempre: é passivo, basta equipar', 'always: it is passive, just equip it']];
const plain = [ON, ['não ativa nada: só dá os stats', 'nothing to trigger: it only gives the stats']];
const lessHealth = [COST, ['tira END: você fica com menos HP', 'lowers END: you have less HP']];

const rare = [ON, ['no Auto Attack (skill 1), com uma chance pequena. A wiki não diz quanto', 'on Auto Attack (skill 1), with a small chance. The wiki does not say how much']];
const huge = [HIT, ['200 vezes o seu dano normal, segundo a wiki', '200 times your normal damage, according to the wiki']];

const TABS = [
  [['Arma · Awe', 'Weapon · Awe'], ['Todos ativam no Auto Attack. Os stats são os que você escolher: Lucky, Fighter, Wizard, Healer, Thief ou Hybrid. Para liberar: quest "Find the Runes!", da Valencia, no /museum, e rank 6 de Blade of Awe.', 'They all trigger on Auto Attack. The stats are the ones you choose: Lucky, Fighter, Wizard, Healer, Thief or Hybrid. To unlock: "Find the Runes!" quest, from Valencia in /museum, and rank 6 Blade of Awe.'], [
    ['Awe Blast', 'awe-blast', ['O alvo recebe mais dano', 'The target takes more damage'], auto('30%', '30%'), [HIT, both('100% Hybrid Damage')], [FOE, ['-15% de Damage Resistance e -15% de Crit Chance, por 10 s', '-15% Damage Resistance and -15% Crit Chance, for 10s']]],
    ['Health Vamp', 'health-vamp', ['Cura você enquanto bate', 'Heals you as you hit'], auto('50%', '50%'), [HIT, both('80% True Damage')], [YOU, ['cura 125% do dano base causado', 'heals 125% of the base damage dealt']]],
    ['Mana Vamp', 'mana-vamp', ['Recupera mana', 'Recovers mana'], auto('80%', '80%'), [HIT, both('50% True Damage')], [YOU, ['recupera 10 de mana', 'recovers 10 mana']]],
    ['Powerword Die', 'powerword-die', ['Hit raro e enorme', 'Rare, huge hit'], auto('0,3%', '0.3%'), [HIT, ['999.999 de True Damage', '999,999 True Damage']]],
    ['Spiral Carve', 'spiral-carve', ['Mais dano e mais Crit Chance', 'More damage and more Crit Chance'], auto('15%', '15%'), [HIT, both('200% Hybrid Damage')], [YOU, ['+25% de Crit Chance, por 10 s', '+25% Crit Chance, for 10s']]],
  ]],
  [['Arma · Forge', 'Weapon · Forge'], ['O número da skill é o da barra: 1 é o Auto Attack, e 2 a 5 são as outras. As quests ficam no /forge, no Cysero\'s Forge.', 'The skill number is the one on the bar: 1 is the Auto Attack, and 2 to 5 are the others. The quests are in /forge, at Cysero\'s Forge.'], [
    ['Valiance', 'valiance', ['Aumenta todos os seus stats', 'Raises all your stats'], auto('100%', '100%', 15), [YOU, ['STR, INT, DEX, WIS e END x1,3 e LUK x1,15, por 20 s', 'STR, INT, DEX, WIS and END x1.3 and LUK x1.15, for 20s']], forge, quest("Hero's Valiance")],
    ["Arcana's Concerto", 'arcanas-concerto', ['O alvo recebe cada vez mais dano', 'The target takes more and more damage'], auto('50%', '50%'), [HIT, both('50% Hybrid Damage')], [FOE, ['-2% de Physical e Magical Resistance por stack, até 11 stacks (-22%). Dura 22 s', '-2% Physical and Magical Resistance per stack, up to 11 stacks (-22%). Lasts 22s']], forge, quest("Arcana's Concerto")],
    ['Dauntless', 'dauntless', ['Mais forte com pouco HP', 'Stronger at low HP'], skill(2, 3), [HIT, ['190% a 570% Physical Damage, maior com menos HP. Sempre acerta, sempre crita e tem Lifesteal', '190% to 570% Physical Damage, higher at lower HP. Always hits, always crits and has Lifesteal']], [YOU, ['+15% de Crit Chance, +25% de Haste e -50% no custo de mana, por 12 s', '+15% Crit Chance, +25% Haste and -50% mana cost, for 12s']], [COST, ['recebe Decay: você não pode ser curado por 6 s', 'you get Decay: you cannot be healed for 6s']], [STATS, both('STR, END, DEX')], quest('Dauntless')],
    ['Ravenous', 'ravenous', ['Finaliza alvos com pouco HP', 'Finishes low HP targets'], skill(3), [HIT, ['75% a 338% Hybrid Damage, maior com menos HP do alvo', '75% to 338% Hybrid Damage, higher at lower target HP']], [YOU, ['+10% de Damage Boost e +25% de Crit Chance, por 10 s', '+10% Damage Boost and +25% Crit Chance, for 10s']], [FOE, ['-10% de Damage Boost e de Crit Chance, e mais -1% por stack, até 30 stacks. Dura 10 s', '-10% Damage Boost and Crit Chance, and -1% more per stack, up to 30 stacks. Lasts 10s']], forge, quest('Ravenous')],
    ['Elysium', 'elysium', ['Muito Magic Damage e mana', 'A lot of Magic Damage and mana'], skill(3), [HIT, ['500% a 2250% Magic Damage em até 2 alvos, maior com menos mana. Nunca crita', '500% to 2250% Magic Damage to up to 2 targets, higher at lower mana. Never crits']], [YOU, ['+10% de Damage Boost, 4 de mana por segundo e um HoT pequeno, por 8 s. O HoT cresce por stack, até 3', '+10% Damage Boost, 4 mana per second and a small HoT, for 8s. The HoT grows per stack, up to 3']], [STATS, both('INT, WIS, LUK, END')], quest('Elysium')],
    ['Acheron', 'acheron', ['Muito dano, em troca de HP', 'A lot of damage, at the cost of HP'], skill(3), [HIT, ['80% Magic Damage em até 2 alvos. Sempre acerta e sempre crita', '80% Magic Damage to up to 2 targets. Always hits and always crits']], [YOU, ['+30% de Damage Boost e +30% de Hit Chance, por 6 s', '+30% Damage Boost and +30% Hit Chance, for 6s']], [COST, ['você recebe um DoT que cresce por stack, até 30 stacks', 'you take a DoT that grows per stack, up to 30 stacks']], [STATS, both('INT, LUK')], quest('Acheron')],
    ['Praxis', 'praxis', ['Dano que cresce no mesmo alvo', 'Damage that grows on one target'], skill(2, 4), [HIT, ['70% Hybrid Damage, +10% a cada hit seguido no mesmo alvo', '70% Hybrid Damage, +10% on each successive hit to the same target']], [FOE, ['o próximo hit dele, em até 2 s, causa 0. E -5% de Dodge, por 8 s', 'its next hit, within 2s, deals 0. And -5% Dodge, for 8s']], forge, quest('Praxis')],
    ['Lacerate', 'lacerate', ['Debuff no alvo', 'Debuffs the target'], skill(2, 2), [HIT, ['80% Physical Damage. Sempre acerta e sempre crita', '80% Physical Damage. Always hits and always crits']], [FOE, ['-10% de Dodge, de Hit Chance e de Haste, por 15 s', '-10% Dodge, Hit Chance and Haste, for 15s']], forge, quest('Lacerate')],
    ['Smite', 'smite', ['Um hit forte de vez em quando', 'A big hit now and then'], skill(5, 15), [HIT, both('500% Hybrid Damage')], forge, quest('Smite')],
    ['Forge', 'forge', ['A base das outras', 'The base of the others'], plain, forge, quest('Forge Weapon Enhancement')],
  ]],
  [['Elmo · Forge', 'Helm · Forge'], ['São todos passivos: basta equipar. As quests ficam no /forge, no Cysero\'s Forge.', 'They are all passive: just equip them. The quests are in /forge, at Cysero\'s Forge.'], [
    ['Anima', 'anima', both('STR + Hit Chance'), always, [YOU, ['+10% de Hit Chance', '+10% Hit Chance']], [STATS, ['muita STR e um pouco de DEX, INT e WIS', 'a lot of STR and some DEX, INT and WIS']], lessHealth, quest('Anima, Clairvoyance')],
    ['Pneuma', 'pneuma', both('INT + Hit Chance'), always, [YOU, ['+10% de Hit Chance', '+10% Hit Chance']], [STATS, ['muita INT e um pouco de STR, DEX e WIS', 'a lot of INT and some STR, DEX and WIS']], lessHealth, quest('Pneuma, Clairvoyance')],
    ['Vim', 'vim', ['DEX e skills mais baratas', 'DEX and cheaper skills'], always, [YOU, ['-33% no custo de mana das skills', '-33% skill mana cost']], [STATS, ['muita DEX, LUK e um pouco de STR', 'a lot of DEX, LUK and some STR']], lessHealth, quest('Vim, Ether')],
    ['Examen', 'examen', ['WIS e skills mais baratas', 'WIS and cheaper skills'], always, [YOU, ['-33% no custo de mana das skills', '-33% skill mana cost']], [STATS, ['muita WIS, LUK e um pouco de INT', 'a lot of WIS, LUK and some INT']], lessHealth, quest('Examen, Ether')],
    ['Hearty', 'hearty', ['Muito HP', 'A lot of HP'], plain, [STATS, ['muita END, e tira um pouco de todos os outros', 'a lot of END, and lowers all the others a little']], [QUEST, ['The Gaol of Eternal Torment and Misery, e rank 7 de Grimskull Trolling', 'The Gaol of Eternal Torment and Misery, and rank 7 Grimskull Trolling']]],
    ['Forge', 'forge', ['A base dos outros', 'The base of the others'], plain, forge, quest('Forge Helmet Enhancement')],
  ]],
  [['Capa · Forge', 'Cape · Forge'], ['São todas passivas: basta equipar. Todas vêm com STR, INT e LUK. As quests ficam no /forge, no Cysero\'s Forge.', 'They are all passive: just equip them. All of them come with STR, INT and LUK. The quests are in /forge, at Cysero\'s Forge.'], [
    ['Vainglory', 'vainglory', both('Damage Boost'), always, [YOU, ['+15% de Damage Boost', '+15% Damage Boost']], [COST, ['você recebe 50% menos cura', 'you receive 50% less healing']], quest('Vainglory')],
    ['Lament', 'lament', both('Crit Chance'), always, [YOU, ['+20% de Crit Chance', '+20% Crit Chance']], [COST, ['-5% de Haste', '-5% Haste']], quest('Lament')],
    ['Avarice', 'avarice', both('Haste'), always, [YOU, ['+10% de Haste', '+10% Haste']], [COST, ['-35% de Damage Resistance', '-35% Damage Resistance']], quest('Avarice')],
    ['Penitence', 'penitence', both('Damage Resistance'), always, [YOU, ['+25% de Damage Resistance', '+25% Damage Resistance']], [COST, ['seu DoT causa 25% menos dano', 'your DoT deals 25% less damage']], quest('Penitence')],
    ['Absolution', 'absolution', ['Heals mais fortes', 'Stronger heals'], always, [YOU, ['seus heals curam 50% mais', 'your heals restore 50% more']], [COST, ['-20% de Physical Damage', '-20% Physical Damage']], quest('Absolution')],
    ['Forge', 'forge', ['A base das outras', 'The base of the others'], plain, quest('Forge Cape Enhancement')],
  ]],
  // A wiki não diz a peça de cada um: vem dos stats, que no nível 65 somam o mesmo que os de uma arma (134) e os de uma capa (80).
  [both('Darkness'), ['Ficam na Darkness (Shop), no /join nothing: atravesse o labirinto e clique no orbe vermelho da tela 25. Para entrar, tenha o Void Lodestone no inventário: junte Arcane Lodestone e Mercury Elixir na Dark Loremaster\'s Shop, na Doomwood Forest. Vão só até o nível 65.', 'They are in the Darkness (Shop), in /join nothing: cross the maze and click the red orb on screen 25. To get in, have the Void Lodestone in your inventory: merge Arcane Lodestone and Mercury Elixir at the Dark Loremaster\'s Shop, in Doomwood Forest. They only go up to level 65.'], [
    ['Amulet of Darkness', 'amulet-of-darkness', ['Arma: hit raro e enorme', 'Weapon: rare, huge hit'], rare, huge, [STATS, ['INT e LUK iguais: 67 de cada no nível 65', 'equal INT and LUK: 67 each at level 65']], [['Preço', 'Price'], ['de 100 a 6.500 Gold, conforme o nível', '100 to 6,500 Gold, depending on the level']]],
    ['Spine of Darkness', 'spine-of-darkness', ['Capa: hit raro e enorme', 'Cape: rare, huge hit'], rare, huge, [STATS, ['INT e LUK iguais: 40 de cada no nível 65', 'equal INT and LUK: 40 each at level 65']], [['Preço', 'Price'], ['de 100 a 6.500 Gold, conforme o nível', '100 to 6,500 Gold, depending on the level']]],
  ]],
];

function show(language) {
  const say = ([pt, en]) => (language === 'en' ? en : pt);
  return aqw.window.show({
    title: say(['Encantamentos', 'Enhancements']),
    tabs: TABS.map(([title, note, cards]) => ({ title: say(title), note: say(note),
      cards: cards.map(([name, image, tag, ...lines]) => ({ title: name, image: `${image}.svg`, tag: say(tag), lines: lines.map((line) => line.map(say)) })) })),
  });
}

const language = await aqw.language();
aqw.on('language', show);
aqw.on('key', () => aqw.window.toggle());
if (!await show(language)) aqw.notify(language === 'en' ? 'The button only shows on Windows, with the game inside the Doomgate window. The key also opens the guide.' : 'O botão só aparece no Windows, com o jogo dentro da janela do Doomgate. A tecla também abre o guia.');
