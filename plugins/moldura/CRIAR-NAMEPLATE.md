**Português** | [English](CREATE-NAMEPLATE.md)

# Como criar a sua nameplate

Uma nameplate é **uma imagem só**: a borda que fica em volta da placa do seu personagem. Se quiser, ela pode ter também uma versão animada, feita por você. O Doomgate cuida do encaixe e do recorte.

Precisa do Windows e do Doomgate 1.0.14 ou mais novo. Na 1.0.12 e na 1.0.13 só entra a imagem parada.

A imagem fica só no seu computador. Nada é enviado à Artix nem aos outros jogadores.

Escolha um caminho:

- [Com uma IA de imagem](#com-uma-ia-de-imagem) (ChatGPT, Gemini e outras): o mais fácil.
- [Desenhando você mesmo](#desenhando-você-mesmo).
- [Fazer a versão animada](#fazer-a-versão-animada), depois que a parada estiver pronta.
- [Instruções para uma IA que escreve código](#instruções-para-uma-ia-que-escreve-código), como o Claude.

## Com uma IA de imagem

1. Baixe o molde: **[molde.png](https://github.com/Eldravan/aqw-launcher/raw/main/plugins/moldura/molde.png)**. Ele também está na pasta do plugin.
2. Abra uma conversa nova com a IA e envie o molde.
3. Copie o texto abaixo, troque só a linha `THEME` e envie junto. Ele está em inglês porque essas IAs costumam seguir melhor.
4. Baixe o resultado em PNG. Não tire print.
5. No Doomgate, abra a janela de plugins, clique em **Nameplates** e em **Adicionar**.

```
Edit the attached template image. Repaint only its grey shapes as an ornate fantasy game UI nameplate frame.

THEME: ice crystals with silver metal and small blue gems.

Layout rules, very important:
- Keep the exact canvas size, position, scale and proportions of the template (1536x1024). Do not move, crop, rotate or resize anything.
- The frame has three joined parts: a round portrait ring on the left, a small level ring at its lower right, and a long horizontal panel border on the right.
- The level ring must be a perfect circle centered at x=555, y=680, with an empty inside of radius 67. Do not move it or make the hole smaller.
- Around the portrait ring there are four round bites, centered at (195,315), (554,326), (104,512) and (195,687). Keep them perfectly round, empty and at least as large as in the template: any rim goes around the bite, never inside it.
- Every magenta area inside the template must stay empty: the portrait circle, the level circle, the panel interior and the four round bites around the portrait ring.
- Ornaments may only grow outward from the grey shapes, by at most 90 pixels, and must stay inside the canvas. Below the panel, at most 35 pixels.
- Background and all empty areas: one flat solid magenta, #FF00FF. No gradient, shadow, glow or texture on it, and no magenta, pink or purple in the frame.

Style: 2D vector game art like AdventureQuest Worlds: bold simple shapes, saturated colors, clean flat cel shading in 3 or 4 tones, crisp dark outline about 6 pixels thick, lit from the top left. Sharp edges, readable when shrunk to 380 pixels wide.

Do not add: character, face, text, letters, numbers, health bars, icons, logo, watermark, photo realism, 3D render, blur.
```

O fundo rosa é de propósito: o Doomgate o tira sozinho. Por isso a moldura não pode ter rosa nem roxo. Quer uma roxa? Use um PNG com fundo transparente.

As IAs costumam errar um pouco o lugar dos aros. O Doomgate acha os cinco círculos e encaixa cada um sozinho. **Ficou muito fora do lugar?** Responda isto à IA:

```
Keep the exact position and size of the template. Only repaint the grey shapes. All empty areas must be flat #FF00FF.
```

## Desenhando você mesmo

1. Abra o [molde.png](https://github.com/Eldravan/aqw-launcher/raw/main/plugins/moldura/molde.png) no seu programa de desenho.
2. Desenhe em cima da parte cinza, em uma camada nova. Enfeites podem crescer para fora dela.
3. Apague o molde e salve em PNG, com fundo **transparente** e o mesmo tamanho, **1536x1024**.
4. No Doomgate, clique em **Adicionar**.

## Fazer a versão animada

O Doomgate não anima a sua moldura sozinho: a animação é a que você quiser. Faça primeiro a imagem parada e adicione. Depois:

1. Abra uma IA que **escreve e executa código**, como o ChatGPT ou o Claude. As que só geram imagem ou vídeo costumam mudar o desenho de lugar.
2. Envie a imagem parada pronta.
3. Copie o texto abaixo, troque só a linha `EFFECT` e envie junto.
4. Baixe o arquivo, sem converter e sem tirar print.
5. No plugin, clique em **Adicionar animada**.

```
Animate the attached image. It is a nameplate frame for a game UI. Write and run code for this (for example Python with Pillow and NumPy). Do not generate a new image and do not redraw the frame: use the attached pixels.

EFFECT: blue fire comes out of the dragon's mouth and flows to the right above the panel, small blue flames rise from its back, the eye glows and the runes pulse one after another.

Rules, very important:
- First, if the background is magenta (#FF00FF), turn it into transparency and remove the magenta tint from the edges.
- Keep the canvas size and the exact position of the frame in every frame. The frame itself never moves, shakes, scales or changes shape. Only the effects move.
- Work in a 1536x1024 space (scale the numbers if the image has another size). Effects may appear on top of the drawing, or outside it only between y=150 and y=320.
- Keep these areas fully transparent in every frame: the inside of the panel (x 640 to 1410, y 326 to 706), the portrait circle (center 360,487 radius 205), and the circles at (195,315) radius 71, (554,326) radius 68, (104,512) radius 81, (195,687) radius 79 and (555,680) radius 67.
- Seamless loop of about 2 seconds: 24 to 30 frames, 60 to 80 ms each. The last frame must lead into the first with no jump, so make every movement complete whole cycles.
- Draw effects in the style of the image: flat cel shading in 3 or 4 tones with crisp edges, no blur over the frame. Flames must look like tongues of fire that taper and break apart, not round bubbles. No fast full-image flashing.

Output: one animated PNG (APNG), RGBA, transparent background, looping forever, named with the .png extension. If you cannot make an APNG, make an animated WebP. Before finishing, open the file again and check the number of frames, the size and that the areas above are transparent.
```

Ideias para a linha `EFFECT`:

| Tema | Texto |
| --- | --- |
| Gelo | `snowflakes drift above the panel, a cold shine crosses the metal and the gems twinkle` |
| Raio | `small lightning arcs jump along the frame and the gems flash softly` |
| Natureza | `leaves float up from the frame and a green light travels around the ring` |
| Discreto | `only a soft shine crosses the metal once per loop` |

**A animação ficou torta ou trocou o desenho?** Responda: `Use the attached pixels exactly as they are in every frame. Only draw the effect on top.`

## O que a imagem precisa ter

| | |
| --- | --- |
| Tamanho | **1536x1024**, como o molde, ou **1075x520**, só com a faixa da placa. Vale o dobro ou o triplo, na mesma proporção |
| Fundo | Transparente ou rosa liso, `#FF00FF` |
| Arquivo da parada | PNG de preferência. JPEG borra as bordas |
| Arquivo da animada | APNG (termina em `.png`), WebP ou GIF. O GIF deixa as bordas serrilhadas |
| Animação | Até uns 4 segundos. O Doomgate usa até 60 quadros e mantém o ritmo |

**O que o Doomgate corta sozinho**, para nunca atrapalhar o jogo: o que cair em cima do nome, da classe, das barras, do rosto, do nível e dos botões em volta do retrato, e dois pontos que ele usa para saber se há uma janela do jogo aberta. Se cortar bastante, ele avisa.

## Usar, trocar e remover

- **Adicionar** guarda a imagem parada, e **Adicionar animada**, a versão animada. Você pode ter uma, a outra ou as duas.
- Para as duas ficarem lado a lado, dê o mesmo nome aos arquivos: `dragao.png` e `dragao-animada.png`.
- O nome na lista é o nome do arquivo. Para mudar, renomeie antes de adicionar.
- Para tirar, escolha a imagem e clique em **Remover**. Ela vai para a Lixeira.
- Adicionou uma moldura antes da 1.0.14 e o aro ficou torto? Remova e adicione a mesma imagem de novo: o encaixe é feito na hora de adicionar.
- Dá para ter até 30. Elas continuam quando o plugin ou o Doomgate são atualizados.

## Não funcionou?

| Aviso | O que fazer |
| --- | --- |
| A imagem tem outro tamanho | Peça 1536x1024 (deitada, 3:2), ou ajuste a tela sem esticar o desenho |
| O fundo precisa ser transparente ou rosa liso | A IA fez um fundo com sombra ou quadriculado. Peça `flat solid #FF00FF background` |
| Não sobrou nada da moldura | O desenho está no meio da placa. Ele precisa ficar em volta, no lugar do cinza do molde |
| Esta imagem está parada | O arquivo tem um quadro só. Use **Adicionar**, ou peça à IA um `APNG` e baixe sem converter |
| A animação ficou pesada demais | Peça menos quadros ou efeitos menores |
| Uma borda rosa em volta | O rosa do fundo não estava liso. Peça de novo ou use fundo transparente |

## Instruções para uma IA que escreve código

> Se uma pessoa enviou este arquivo pedindo uma nameplate, siga esta parte. Entregue **um PNG** e diga para ela clicar em **Adicionar**, no plugin Nameplates. Se ela pedir animação, entregue também um **APNG** e diga para clicar em **Adicionar animada**; siga as regras do texto pronto de [Fazer a versão animada](#fazer-a-versão-animada). Não é preciso mexer no plugin nem no Doomgate.

**Entrega:** PNG RGBA de **1536x1024**, fundo transparente. Desenhe em SVG e converta, ou use canvas. Pergunte só o tema, se a pessoa não disse.

Todas as medidas abaixo são em pixels dessa tela, com a origem no canto de cima à esquerda. Só aparece a faixa **x de 16 a 1520, y de 148 a 876**; o resto é descartado.

**Onde desenhar:**

| Peça | Medida |
| --- | --- |
| Aro do retrato | centro (360, 487), raio de 212 a 253 |
| Borda do painel | por fora: x de 600 a 1464, y de 277 a 748, cantos de raio 34. Por dentro: x de 633 a 1418, y de 316 a 713, cantos de raio 28 |
| Aro do nível | centro (555, 680), raio de 66 a 89 |
| Enfeites | para fora dessas peças, até 90 px. Embaixo do painel, até 35 px |

**Onde não desenhar.** O Doomgate corta estas áreas, então deixe-as vazias para o desenho não parecer partido:

| Área | Medida |
| --- | --- |
| Rosto | círculo em (360, 487), raio 212 (o Doomgate só corta até o raio 154, para caber uma ponta) |
| Nome, classe e barras | o lado de dentro do painel |
| Botão do Doomgate | círculo em (195, 315), raio 71 |
| Caveira | círculo em (554, 326), raio 68 |
| Carta | círculo em (104, 512), raio 81 |
| "!" | círculo em (195, 687), raio 79 |
| Nível | círculo em (555, 680), raio 67 |
| Bolsa de drops, que só aparece às vezes | círculo em (374, 745), raio 80. Pode desenhar; o Doomgate abre o espaço quando ela aparece |
| Ícone do Travel Menu | x de 71 a 118, y de 176 a 239 |
| Janelas do jogo | x de 1121 a 1360, y de 750 a 876 |

Ordem que funciona bem: painel, aro do retrato por cima, aro do nível por cima dos dois e, no fim, os recortes dos círculos.

**Estilo:** cores chapadas em 3 ou 4 tons, luz vinda de cima à esquerda e contorno escuro de uns 6 px. No jogo, a tela inteira de 1536 px encolhe para menos de um terço, então detalhes menores que 8 px somem. Sem texto, letras ou números. Não copie logotipos nem artes de outras pessoas.

**Confira antes de entregar:**

1. O PNG tem 1536x1024, e os quatro cantos estão transparentes.
2. O pixel (360, 487), no rosto, e o pixel (1025, 515), nas barras, estão transparentes.
3. O aro e a borda estão nas medidas da tabela.
4. Reduzida a 380 px de largura, a moldura ainda é legível.
