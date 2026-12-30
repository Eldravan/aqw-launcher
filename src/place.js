'use strict';
// Onde os menus podem ficar sobre o jogo, nas medidas do palco (960x550). Eles nunca cobrem a placa do personagem, no canto de cima.
const PLATE = { width: 216, height: 104 }; // retrato, nome, barras e a moldura em volta
const inside = (value, max) => Math.min(Math.max(value, 0), max);

/** Por que lado o menu encosta na placa: 'right' ou 'below'. null: não encosta. `last` é o lado de antes, para ele não pular de um para o outro no meio do arrasto. */
function plateSide({ left, top }, last = null) {
  if (left < PLATE.width && top < PLATE.height) return last ?? (PLATE.width - left < PLATE.height - top ? 'right' : 'below');
  if (left < PLATE.width) return 'below';
  return top < PLATE.height ? 'right' : null;
}

/** O lugar mais perto fora da placa. */
function offPlate({ left, top }, side = plateSide({ left, top })) {
  if (left >= PLATE.width || top >= PLATE.height) return { left, top };
  return side === 'right' ? { left: PLATE.width, top } : { left, top: PLATE.height };
}

/** O botão flutuante e a barrinha, de altura `h`: ela cresce para baixo ou, sem espaço, para o lado que tiver mais. `by` é onde o botão está dentro dela. */
function trayPlace({ y, right }, { h, gap, button }) {
  const least = right ? 0 : PLATE.height - gap; // a folga em volta do botão não aparece com ele recolhido
  const floor = 550 - h;
  const at = Math.max(y, right ? 0 : PLATE.height);
  const up = at - gap > floor && at - least > 550 - at;
  const by = up ? h - gap - button : gap;
  return { up, by, start: Math.max(Math.min(at - by, floor), 0, Math.min(least, floor)) }; // só com ícones demais para a tela ela passa da placa
}

module.exports = { PLATE, inside, plateSide, offPlate, trayPlace };
