// O launcher troca os textos pelos de textos.json; este plugin só liga e escolhe o quê.
const start = async () => { const { quests, scenes } = await aqw.settings(); return aqw.translate.start({ quests, scenes }); };
aqw.on('settings', start);
const ok = await start();
const english = await aqw.language?.() === 'en';
if (ok) aqw.notify(english ? 'BETA (test version): only /join oaklore and /join battleon are translated. If you just turned it on, reopen Doomgate.' : 'BETA (versão de teste): só /join oaklore e /join battleon estão traduzidos. Se acabou de ligar, reabra o Doomgate.');
else aqw.notify(english ? 'Another translation is on. Turn it off first.' : 'Outra tradução está ligada. Desligue a outra antes.');
