'use strict';
badge($('badge'));
// Com o jogo na frente, o Windows engole o apertar do mouse e só entrega o soltar,
// então o evento "click" nunca acontece aqui.
$('badge').onclick = null;
$('badge').onmouseup = (event) => { if (event.button === 0) launcher.togglePlugins(); };
launcher.on('size', (size) => { $('badge').style.width = $('badge').style.height = `${size}px`; });
// O aviso "Mailbox" do jogo abre bem aqui: o botão sai da frente enquanto ele estiver na tela.
launcher.on('behind', (value) => $('badge').classList.toggle('behind', value));
