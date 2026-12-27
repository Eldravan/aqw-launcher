'use strict';
launcher.on('suggest', ({ items, selected }) => {
  $('items').replaceChildren(...items.map(({ name, title }, index) => el('li', { className: index === selected ? 'current' : '' },
    el('b', { textContent: name }), el('span', { textContent: title }))));
});
