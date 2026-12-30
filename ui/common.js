'use strict';
const $ = (id) => document.getElementById(id);
const { t } = Lang;

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

/** Em uma tela pequena, main.js abre o menu menor que data-size, e o conteúdo encolhe junto, até 80%. */
function fit() {
  const [wide, tall] = document.body.dataset.size.split(' ');
  document.body.style.setProperty('--z', Math.max(0.8, Math.min(1, innerWidth / wide, innerHeight / tall)));
}
if (document.body.dataset.size) { addEventListener('resize', fit); fit(); }

/** Moldura da placa do personagem, com o recorte das peças do jogo. */
const plateView = (src) => el('div', { className: 'plate-box' }, el('div', { className: 'plate' }, el('img', { src, alt: '' })));

/** Atualizar o launcher sem abrir as configurações: o texto do botão e o que ele faz agora. */
const quickUpdate = (update) => ({
  idle: [t('Checar atualizações'), launcher.checkUpdate],
  checking: [t('Procurando…')],
  current: [t('Está atualizado'), launcher.checkUpdate],
  found: [t('Atualizar: {version}', update), update.install ? launcher.installUpdate : launcher.openRelease],
  downloading: [t('Baixando: {percent}%', update)],
  installing: [t('Reabrindo…')],
  error: [t('Tentar de novo'), launcher.checkUpdate],
}[update.step]);

/** As duas bandeiras, para trocar o idioma do launcher. */
function flags(box) {
  const buttons = [['pt', 'Português', 'br'], ['en', 'English', 'us']].map(([language, label, flag]) => {
    const button = el('button', { title: label, onclick: () => launcher.setLanguage(language) }, el('img', { src: `art/${flag}.svg`, alt: '' }));
    button.setAttribute('aria-label', label);
    button.lang = language;
    return button;
  });
  const mark = () => { for (const button of buttons) button.setAttribute('aria-pressed', button.lang === Lang.language); };
  box.replaceChildren(...buttons);
  launcher.on('language', mark);
  mark();
}

/** Botão do launcher, com o mesmo desenho dos ícones em volta do retrato no jogo. */
function badge(button) {
  button.title = 'Plugins';
  button.setAttribute('aria-label', 'Plugins');
  button.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true">
    <circle cx="20" cy="20" r="20"/><circle cx="20" cy="20" r="18.6" fill="#444434"/>
    <circle class="ring" cx="20" cy="20" r="15.6"/><circle cx="20" cy="20" r="14" fill="#1a1a1a"/><circle cx="20" cy="20" r="12.8" fill="#272727"/>
    <path class="piece" transform="translate(20 20) scale(1.15) translate(-19.8 -20.4)" d="M11.3 16h4.1a3 3 0 1 1 4.8 0h4.1v4.1a3 3 0 1 1 0 4.8v4.1h-4.7a2.2 2.2 0 1 0-3.6 0h-4.7v-4.7a2.2 2.2 0 1 0 0-3.6z"/>
  </svg>`;
  button.onclick = () => launcher.togglePlugins();
}
