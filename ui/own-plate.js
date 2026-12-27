'use strict';
// Prepara a imagem de uma moldura do jogador: tira o fundo rosa, recorta e protege o que o jogo escreve.
const PLATE = { width: 1075, height: 520 }; // 5 pontos por medida do palco (215x104)

/** O que nenhuma moldura pode cobrir, nas medidas do palco. src/embed.js também olha estes pontos. */
function clearPlate(pen, unit) {
  pen.save();
  pen.globalCompositeOperation = 'destination-out';
  pen.beginPath();
  for (const [x, y] of [[90, 25.4], [164, 25.4], [187, 30.7], [197.8, 36], [197.8, 79.8], [90, 79.8]]) pen.lineTo(x * unit, y * unit); // nome, classe e barras
  pen.closePath();
  pen.moveTo(71.2 * unit, 48.4 * unit);
  pen.arc(49.2 * unit, 48.4 * unit, 22 * unit, 0, 7); // rosto
  pen.rect(8 * unit, 4 * unit, 6 * unit, 8.5 * unit); // onde o Travel Menu minimizado aparece
  pen.rect(158 * unit, 86 * unit, 34 * unit, 18 * unit); // onde as janelas do jogo aparecem
  pen.fill();
  pen.restore();
}

/** Devolve { data, cut }: o PNG pronto e se algo foi cortado. O erro já vem em palavras simples. */
async function preparePlate(file) {
  let picture;
  try { picture = await createImageBitmap(file); } catch { throw new Error('Não deu para abrir a imagem. Use um PNG.'); }
  const { width: w, height: h } = picture;
  const near = (ratio) => Math.abs(w / h / ratio - 1) < 0.02;
  // O molde do guia tem 1536x1024, e a placa ocupa a faixa do meio. Uma imagem de 1075x520 já é só a placa.
  const from = near(3 / 2) ? [15.5, 148, 1505, 728].map((n) => n * w / 1536) : near(215 / 104) ? [0, 0, w, h] : null;
  if (!from) throw new Error(`A imagem tem ${w}x${h}. Use 1536x1024, como o molde, ou 1075x520.`);
  if (w < 700) throw new Error(`A imagem é pequena demais (${w}x${h}). Use 1536x1024 ou 1075x520.`);

  const whole = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const first = whole.getContext('2d', { willReadFrequently: true });
  first.drawImage(picture, 0, 0);
  const image = first.getImageData(0, 0, w, h);
  const { data } = image;
  const corners = [[2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3]].map(([x, y]) => data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4));
  const pink = ([r, g, b, a]) => a > 250 && r > 200 && b > 200 && g < 90;
  if (corners.filter(pink).length >= 3) {
    for (let i = 0; i < data.length; i += 4) {
      const much = Math.min(data[i], data[i + 2]) - data[i + 1]; // quanto há de rosa neste ponto
      if (much <= 60) continue;
      const alpha = Math.max(0, 1 - (much - 60) / 150);
      if (alpha < 0.12) { data[i + 3] = 0; continue; }
      for (const [at, back] of [[0, 255], [1, 0], [2, 255]]) data[i + at] = (data[i + at] - (1 - alpha) * back) / alpha; // tira o rosa da borda
      data[i + 3] = alpha * 255;
    }
    first.putImageData(image, 0, 0);
  } else if (corners.filter(([, , , a]) => a < 20).length < 3) {
    throw new Error('O fundo precisa ser transparente ou rosa liso (#FF00FF), como no molde.');
  }

  const canvas = Object.assign(document.createElement('canvas'), PLATE);
  const pen = canvas.getContext('2d', { willReadFrequently: true });
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(whole, ...from, 0, 0, PLATE.width, PLATE.height);
  const solid = () => { let n = 0; const all = pen.getImageData(0, 0, PLATE.width, PLATE.height).data; for (let i = 3; i < all.length; i += 4) if (all[i] > 60) n++; return n; };
  const before = solid();
  clearPlate(pen, PLATE.width / 215);
  const after = solid();
  if (after < 2000) throw new Error('Não sobrou nada da moldura. Desenhe em volta da placa, como no molde.');
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  return { data: new Uint8Array(await blob.arrayBuffer()), cut: before - after > 1500 };
}
