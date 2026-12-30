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

/** O tamanho de um menu com janela própria: cabe no palco do jogo, com folga e sem tocar nas faixas pretas em volta. O conteúdo
 *  encolhe junto (fit, em ui/common.js) até 80%, para dar para ler; daí em diante, só a janela diminui, e ela rola. Com o launcher
 *  pequeno demais para um menu, ele passa do palco, mas nunca do monitor (`area`). */
function menuSize({ wide, tall }, area, stage = area) {
  const [w, h] = [Math.min(Math.max(stage.width * 0.94, 620), area.width * 0.94), Math.min(Math.max(stage.height * 0.94, 400), area.height * 0.94)];
  const scale = Math.max(0.8, Math.min(1, w / wide, h / tall));
  return { width: Math.round(Math.min(wide * scale, w)), height: Math.round(Math.min(tall * scale, h)) };
}

/** O tamanho do palco em que o launcher abre: 1138x652, ou o que couber na tela com a barra de título e as bordas. */
function gameSize(area) {
  const scale = Math.min(1, (area.width - 16) / 1138, (area.height - 39) / 652);
  return { width: Math.floor(1138 * scale), height: Math.floor(652 * scale) };
}

module.exports = { PLATE, menuSize, gameSize, inside, plateSide, offPlate, trayPlace };
