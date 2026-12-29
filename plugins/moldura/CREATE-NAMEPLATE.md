[Português](CRIAR-NAMEPLATE.md) | **English**

# How to create your nameplate

A nameplate is **a single image**: the border around your character's nameplate. If you want, it can also have an animated version, made by you. Doomgate takes care of fitting and cutting.

It needs Windows and Doomgate 1.0.14 or later. Versions 1.0.12 and 1.0.13 only take the still image.

The image stays on your computer. Nothing is sent to Artix or to other players.

Choose a path:

- [With an image AI](#with-an-image-ai) (ChatGPT, Gemini and others): the easiest.
- [Drawing it yourself](#drawing-it-yourself).
- [Making the animated version](#making-the-animated-version), once the still one is ready.
- [Instructions for an AI that writes code](#instructions-for-an-ai-that-writes-code), such as Claude.

## With an image AI

1. Download the template: **[molde.png](https://github.com/Eldravan/aqw-launcher/raw/main/plugins/moldura/molde.png)**. It is also in the plugin's folder.
2. Open a new chat with the AI and send the template.
3. Copy the text below, change only the `THEME` line and send it along.
4. Download the result as a PNG. Do not take a screenshot.
5. In Doomgate, open the plugins window, click **Nameplates** and then **Add**.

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

The magenta background is on purpose: Doomgate removes it by itself. That is why the frame cannot have pink or purple. Want a purple one? Use a PNG with a transparent background.

AIs often get the position of the rings slightly wrong. Doomgate finds the five circles and fits each one by itself. **Is it very far off?** Answer this to the AI:

```
Keep the exact position and size of the template. Only repaint the grey shapes. All empty areas must be flat #FF00FF.
```

## Drawing it yourself

1. Open [molde.png](https://github.com/Eldravan/aqw-launcher/raw/main/plugins/moldura/molde.png) in your drawing program.
2. Draw over the grey part, on a new layer. Ornaments can grow outside it.
3. Delete the template and save as PNG, with a **transparent** background and the same size, **1536x1024**.
4. In Doomgate, click **Add**.

## Making the animated version

Doomgate does not animate your frame by itself: the animation is whatever you want. First make the still image and add it. Then:

1. Open an AI that **writes and runs code**, such as ChatGPT or Claude. The ones that only make images or video usually move the drawing around.
2. Send the finished still image.
3. Copy the text below, change only the `EFFECT` line and send it along.
4. Download the file, without converting it and without taking a screenshot.
5. In the plugin, click **Add animated**.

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

Ideas for the `EFFECT` line:

| Theme | Text |
| --- | --- |
| Ice | `snowflakes drift above the panel, a cold shine crosses the metal and the gems twinkle` |
| Lightning | `small lightning arcs jump along the frame and the gems flash softly` |
| Nature | `leaves float up from the frame and a green light travels around the ring` |
| Subtle | `only a soft shine crosses the metal once per loop` |

**Did the animation come out crooked or change the drawing?** Answer: `Use the attached pixels exactly as they are in every frame. Only draw the effect on top.`

## What the image needs

| | |
| --- | --- |
| Size | **1536x1024**, like the template, or **1075x520**, with only the nameplate area. Two or three times that also works, in the same proportion |
| Background | Transparent or solid magenta, `#FF00FF` |
| Still file | Preferably PNG. JPEG blurs the edges |
| Animated file | APNG (ends in `.png`), WebP or GIF. GIF makes the edges jagged |
| Animation | Up to about 4 seconds. Doomgate uses up to 60 frames and keeps the pace |

**What Doomgate cuts out by itself**, so it never gets in the way of the game: anything over the name, the class, the bars, the face, the level and the buttons around the portrait, and two points it uses to know if a game window is open. If it cuts a lot, it tells you.

## Using, changing and removing

- **Add** saves the still image, and **Add animated**, the animated version. You can have one, the other or both.
- To keep both side by side, give the files the same name: `dragon.png` and `dragon-animated.png`.
- The name in the list is the file name. To change it, rename the file before adding.
- To remove one, select the image and click **Remove**. It goes to the Recycle Bin.
- Did you add a frame before 1.0.14 and the ring came out crooked? Remove it and add the same image again: the fitting is done when you add it.
- You can have up to 30. They stay when the plugin or Doomgate is updated.

## Did it not work?

| Message | What to do |
| --- | --- |
| The image has another size | Ask for 1536x1024 (landscape, 3:2), or adjust the canvas without stretching the drawing |
| The background must be transparent or solid magenta | The AI made a background with a shadow or a checkerboard. Ask for `flat solid #FF00FF background` |
| Nothing was left of the frame | The drawing is in the middle of the nameplate. It must be around it, in place of the grey of the template |
| This image is not animated | The file has a single frame. Use **Add**, or ask the AI for an `APNG` and download it without converting |
| The animation is too heavy | Ask for fewer frames or smaller effects |
| A pink edge around it | The magenta of the background was not solid. Ask again or use a transparent background |

## Instructions for an AI that writes code

> If a person sent you this file asking for a nameplate, follow this part. Deliver **a PNG** and tell them to click **Add** in the Nameplates plugin. If they ask for animation, also deliver an **APNG** and tell them to click **Add animated**; follow the rules of the ready-made text in [Making the animated version](#making-the-animated-version). There is no need to change the plugin or Doomgate.

**Deliver:** RGBA PNG of **1536x1024**, transparent background. Draw in SVG and convert, or use canvas. Ask only for the theme, if the person did not say it.

All measurements below are in pixels of that canvas, with the origin at the top left corner. Only the area **x from 16 to 1520, y from 148 to 876** is shown; the rest is discarded.

**Where to draw:**

| Part | Measurement |
| --- | --- |
| Portrait ring | center (360, 487), radius from 212 to 253 |
| Panel border | outside: x from 600 to 1464, y from 277 to 748, corners with radius 34. Inside: x from 633 to 1418, y from 316 to 713, corners with radius 28 |
| Level ring | center (555, 680), radius from 66 to 89 |
| Ornaments | outward from these parts, up to 90 px. Below the panel, up to 35 px |

**Where not to draw.** Doomgate cuts these areas, so leave them empty to keep the drawing from looking broken:

| Area | Measurement |
| --- | --- |
| Face | circle at (360, 487), radius 212 (Doomgate only cuts up to radius 154, to allow a tip) |
| Name, class and bars | the inside of the panel |
| Doomgate button | circle at (195, 315), radius 71 |
| Skull | circle at (554, 326), radius 68 |
| Letter | circle at (104, 512), radius 81 |
| "!" | circle at (195, 687), radius 79 |
| Level | circle at (555, 680), radius 67 |
| Drop bag, which only shows sometimes | circle at (374, 745), radius 80. You can draw here; Doomgate makes room when it shows up |
| Travel Menu icon | x from 71 to 118, y from 176 to 239 |
| Game windows | x from 1121 to 1360, y from 750 to 876 |

An order that works well: panel, portrait ring on top, level ring on top of both and, at the end, the circle cutouts.

**Style:** flat colors in 3 or 4 tones, light from the top left and a dark outline of about 6 px. In the game, the whole 1536 px canvas shrinks to less than a third, so details smaller than 8 px disappear. No text, letters or numbers. Do not copy logos or other people's art.

**Check before delivering:**

1. The PNG is 1536x1024, and the four corners are transparent.
2. Pixel (360, 487), on the face, and pixel (1025, 515), on the bars, are transparent.
3. The ring and the border match the measurements in the table.
4. Shrunk to 380 px wide, the frame is still readable.
