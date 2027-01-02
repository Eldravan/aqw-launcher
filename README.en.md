<p align="center"><a href="README.md">Português</a> | <b>English</b></p>

<p align="center">
  <img src="assets/icon.png" width="160" alt="Doomgate icon: red-haired warrior in a hood">
</p>

<h1 align="center"><img src="assets/titulo.png" width="560" alt="Doomgate Launcher"></h1>

<p align="center">Unofficial AdventureQuest Worlds launcher with plugin support, for Windows.<br>Up to version 1.0.1, it was called AQW Launcher.</p>

<p align="center">
  <a href="https://github.com/Eldravan/aqw-launcher/releases/download/v1.0.25/AQW-Launcher-1.0.25-instalador.exe"><img src="assets/en/download-windows.svg" width="318" alt="Download for Windows"></a>
  <a href="LINUX.en.md"><img src="assets/en/download-linux.svg" width="318" alt="Download for Linux"></a>
</p>

<p align="center"><a href="https://github.com/Eldravan/aqw-launcher/releases/latest">See all files</a></p>

<p align="center">
  <a href="plugins/README.en.md"><img src="assets/en/hub.svg" width="248" alt="Plugin hub"></a>
</p>

<p align="center">In the <a href="plugins/README.en.md"><b>plugin hub</b></a>, you can pick and download them one by one or all at once.</p>

<h2 align="center">Thanks</h2>

<p align="center">Thank you to everyone who tested Doomgate and helped make the launcher better:<br><b>Proto</b>, <b>Akari</b>, <b>Aspina</b> and <b>João</b>.</p>

## About Doomgate

It opens the game through the official Artix Games Launcher, without changing the Artix program, and adds a window to manage plugins. Each extra feature, such as turning in quests or accepting drops, is a separate plugin: you install, turn on and set up only the ones you want, with the game open. You can also [create your own](#how-to-create-a-plugin) and share them.

The Artix program is not included: each person downloads it from the [Artix website](https://www.artix.com/experiments/artixexperimentallauncher/).

**Warning:** the AQW rules forbid third-party programs and automation. Using this launcher may get your account suspended or banned. This is not an Artix project.

## Download

**[Download for Windows](https://github.com/Eldravan/aqw-launcher/releases/download/v1.0.25/AQW-Launcher-1.0.25-instalador.exe)**: downloads the installer directly. You get the plugins later, in the launcher's **Hub** tab.

**[See all files](https://github.com/Eldravan/aqw-launcher/releases/latest)**: the full list for this version, with the zip that has the installer, the plugins and a step-by-step guide.

**[Linux](LINUX.en.md)**: not available yet. The Linux version has not been tested; for now, you can only build it from the code.

## How to use it

1. Download and extract the Artix Games Launcher (tested with version 9.3.0).
2. Install and open Doomgate. Windows may say it does not recognize the program, because it has no digital signature.
3. Click **Choose the Artix launcher** and select the executable (on Linux, the AppImage). You only do this once: AQW opens right after and, from then on, opens directly.
4. To use plugins, click the gear (**Settings**) in the bottom corner of the login screen or, in the game, the round button with the puzzle piece, next to your character's portrait. In the window that opens, go to the **Hub** tab and click **Download** on the ones you want (version 1.0.10 or later). If you prefer, click **Open folder** in the **Plugins** tab and put each plugin's folder there.
5. Turn on the ones you want in the **Plugins** tab. If you added a folder by hand, first click the button with **two arrows**, next to **Open folder**. Click a plugin's name to see its settings. The game stays open the whole time.
6. In the game, the round floating button opens a small bar with the plugins that are on, and the arrow closes it. Hover to see the names. One click opens or closes the guides, and shows or hides Stock Watch; on the ones with a light, like Auto Turn In, it turns the automatic mode on or off. To change the order, drag an icon up or down. Drag the button anywhere: when you let go, it sticks to the nearest side. An option in the **Launcher** tab hides it.
7. On Windows, Alt+Enter turns full screen on and off.

### Language

From version 1.0.18, the launcher opens in Portuguese if your Windows is in Portuguese, and in English for any other language. To change it, click one of the two flags at the top of the plugins window. Up to 1.0.17, the launcher is only in Portuguese.

### Updating

On Windows, open the plugins window, go to the **Launcher** tab and click **Check**. If there is a new version, click **Update**: the launcher downloads it from GitHub, checks the file and reopens. The game closes at that moment. From version 1.0.24, the button with the two arrows, in the bottom corner of the login screen, does the same, and the megaphone shows the news. From version 1.0.5, it almost always downloads less than 1 MB and reopens in a few seconds; when the base of the program changes, it downloads about 120 MB and installs over the old one. Your settings and plugins are kept.

This exists from version 1.0.1. If you have an older one, you need to download and install the new one by hand once.

**Plugins:** in the same tab, under **Update the plugins**, click **Update**. The launcher replaces the ones you have with the latest from the [hub](plugins/README.en.md), and your settings are kept. This exists from version 1.0.4 and, since then, it also happens by itself when you update the launcher. The replaced version is kept in `plugins-anteriores`, in the launcher's data folder. Plugins that are not in the hub do not change.

## Plugins

The launcher zip already has all of them. To download only the ones you want, open the hub:

[<img src="assets/en/hub.svg" width="248" alt="Plugin hub">](plugins/README.en.md)

| | Plugin | What it does |
| --- | --- | --- |
| <img src="plugins/entregar-quest/icon.svg" width="40" alt=""> | [Auto Turn In](plugins/entregar-quest/README.en.md) | Turns in the quest once you have all the items, by itself or with a key. |
| <img src="plugins/aceitar-drops/icon.svg" width="40" alt=""> | [Accept Drops](plugins/aceitar-drops/README.en.md) | Accepts the items on your list, by itself or with a key. On Windows, adds an "always accept" button to the game's drops. |
| <img src="plugins/sugerir-mapas/icon.svg" width="40" alt=""> | [Suggest Maps](plugins/sugerir-mapas/README.en.md) | Suggests maps when you type `/join` in chat. Tab completes the name. |
| <img src="plugins/moldura/icon.svg" width="40" alt=""> | [Nameplates](plugins/moldura/README.en.md) | Changes the border of your nameplate. It also accepts [your own nameplate](plugins/moldura/CREATE-NAMEPLATE.md), from version 1.0.12. Only visible to you. |
| <img src="plugins/olho-no-estoque/icon.svg" width="40" alt=""> | [Stock Watch](plugins/olho-no-estoque/README.en.md) | Shows over the game how many you have of the items you pick, next to the maximum of each one. A button collapses and expands the menu. |
| <img src="plugins/encantamentos/icon.svg" width="40" alt=""> | [Enhancement Guide](plugins/encantamentos/README.en.md) | A button over the game that opens a window with what each Awe, Forge and Darkness enhancement does, its stats and how to get it. |
| <img src="plugins/pocoes/icon.svg" width="40" alt=""> | [Potion Guide](plugins/pocoes/README.en.md) | A button over the game that opens a window with what the best elixirs, tonics, potions and scrolls do, where to buy them and what to mix to make them. |
| <img src="plugins/esconder-descricao/icon.svg" width="40" alt=""> | [Hide Skill Descriptions](plugins/esconder-descricao/README.en.md) | Removes the white box that shows up in the corner when the mouse is over the skill bar. |
| <img src="plugins/traducao-beta/icon.svg" width="40" alt=""> | [BETA - PT-BR Translation](plugins/traducao-beta/README.en.md) | **Test version. RISK OF BAN.** Shows only the tutorial (`/join oaklore`) and the town (`/join battleon`) in Brazilian Portuguese. |

On Windows, the game runs inside the launcher window. On Linux, it opens in a separate window; keep the launcher open, because the connection goes through it.

## How to create a plugin

A plugin is a folder with a few text files. You can write them by hand or ask an AI.

```
count-drops/
  plugin.json   name, permissions and settings (required)
  main.js       the code (required)
  README.md     what it does and how to use it
  icon.svg      icon in the style of the game
```

The folder name is the identifier: lowercase letters, numbers and hyphens. Every plugin shared here needs an icon, with a golden frame and a drawing inspired by the game: the [icon guide](AGENTS.md#ícone-do-plugin) (in Portuguese) has the base, the colors and the steps. It can be up to 200 KB. While you test without an icon, a puzzle piece shows up instead.

### Step by step

1. In the launcher, open the plugins window and click **Open folder**.
2. Create your plugin's folder there, with `plugin.json` and `main.js`. Start from the example below.
3. Click the button with **two arrows** to refresh the list and turn the plugin on. If there is an error in `plugin.json`, it shows up in the list.
4. Test it in the game, with an account you can afford to lose. What the plugin writes with `aqw.notify` shows up in the **Activity** tab.
5. Changed a file? Click the two arrows again.

### Example

This plugin counts drops and shows the total of each item in the activity list.

`plugin.json`:

```json
{
  "name": "Count Drops",
  "description": "Counts the items that dropped and shows the total of each one.",
  "version": "1.0.0",
  "main": "main.js",
  "permissions": ["drops"],
  "settings": {
    "repeated": { "type": "boolean", "label": "Only repeated", "help": "Only tells you from the second equal item on.", "default": false }
  }
}
```

`main.js`:

```js
let settings = await aqw.settings();
aqw.on('settings', (next) => { settings = next; });
const total = new Map(); // name -> quantity

aqw.on('drop', (drop) => {
  const qty = (total.get(drop.name) ?? 0) + drop.qty;
  total.set(drop.name, qty);
  if (!settings.repeated || qty > 1) aqw.notify(`${drop.name}: ${qty}`);
});
```

### With help from an AI

Copy the text below, replace the last line with your idea and send it to the AI you use. If it cannot open links, also send the files [README.en.md](README.en.md) and [AGENTS.md](AGENTS.md). The second one is in Portuguese, and AIs can read it.

```text
Create a plugin for Doomgate. First, read:
https://raw.githubusercontent.com/Eldravan/aqw-launcher/main/README.en.md
https://raw.githubusercontent.com/Eldravan/aqw-launcher/main/AGENTS.md (in Portuguese)

- Deliver the complete folder: plugin.json, main.js, README.md and icon.svg.
- The icon is required: follow the part "Ícone do plugin" of AGENTS.md.
- Use only the functions, events and setting types listed in the README.
- Ask only for the permissions it needs.
- If the idea needs something that does not exist, tell me instead of making it up.
- Write the texts in simple English.
- At the end, explain how to test it in the game and what you could not test.

What the plugin should do: <write your idea here>
```

Check the result in the game before sharing: the AI can make mistakes.

### The plugin.json file

| Field | What it is |
| --- | --- |
| `name` | Name shown in the list (required) |
| `main` | Code file (required). It is a JavaScript module and can use `await` directly |
| `description` | What it does, in one or two sentences |
| `author`, `version` | Who made it and the version |
| `permissions` | What it can use: `drops`, `quests`, `chat`, `maps`, `nameplate`, `skills`, `items`, `panel`, `window` and `translate`. Ask only for what you need; the player sees the list |
| `settings` | The settings the player can change |
| `en` | Optional: the same texts in English, for a plugin written in Portuguese. See [Two languages](#two-languages) |

Each setting has `type`, `label`, `help` and `default`. The types are:

| Type | What it is |
| --- | --- |
| `boolean` | On or off. With `"quick": true`, on one setting only, it gets a switch in the floating button in the game, from Doomgate 1.0.19 on |
| `text` | A text |
| `list` | A list, one item per line. With `"suggest": "drops"`, it shows recent drops to add with one click and, on Windows, puts the ∞ button in the game's Custom Drops list. With `"suggest": "items"`, the player can search their stackable items and, on Windows, pick them with the eye in the inventory preview; needs Doomgate 1.0.16 |
| `key` | A key the player chooses: F1 to F10, or Ctrl/Alt with a letter or number. Fires the `key` event |
| `delay` | Delay in ms between the plugin's requests, from 400 to 60000. The launcher applies it by itself |
| `choice` | One of several options, in `"options": [{ "value", "label", "image" }]`. `image` is optional: an SVG or PNG from the plugin's folder, up to 1 MB. Needs Doomgate 1.0.8. With `"own": "nameplate"` and the `nameplate` permission, the player can add their own frames, from 1.0.12: the value comes as `minha:name` or `minha:name-animada`, and `aqw.nameplate.show` accepts `minha:name` |
| `button` | A button that fires the `button` event. The plugin's last `aqw.notify` shows up next to it |

### Two languages

The launcher runs in Portuguese and English, and your plugin can too. It is optional: a plugin written in only one language shows up the same way in both. Needs Doomgate 1.0.18; older versions ignore it.

- **In `plugin.json`:** the main texts are the Portuguese ones, and the `en` block has the English ones. Anything missing there stays as in the main text. The setting names and values are the same in both.

  ```json
  "en": {
    "name": "Count Drops",
    "description": "Counts the items that dropped and shows the total of each one.",
    "settings": {
      "repetidos": { "label": "Only repeated", "help": "Only tells you from the second equal item on." }
    }
  }
  ```

  In a `choice` setting, `"options": { "value": "Label in English" }` translates the options.
- **In `main.js`:** `aqw.language()` tells you the current language, and the `language` event tells you when the player changes it.

### Functions

| Function | Permission | What it does |
| --- | --- | --- |
| `aqw.on(event, function)` | the event's | Tells you when something happens |
| `aqw.settings()` | none | Current values of the settings |
| `aqw.language()` | none | The launcher's language: `pt` or `en`. Needs Doomgate 1.0.18; to also work on older ones, use `await aqw.language?.() ?? 'pt'` |
| `aqw.notify(text)` | none | Writes in the activity list |
| `aqw.drops.list()` | `drops` | Drops waiting for an answer |
| `aqw.drops.accept(id)` | `drops` | Accepts a drop |
| `aqw.quests.list()` | `quests` | Accepted quests and their progress |
| `aqw.quests.complete(id)` | `quests` | Turns in a quest that is ready |
| `aqw.maps.suggest([{ name, title }])` | `maps` | Maps to suggest on `/join`; `name` is what gets typed and can include the room, like `battleon-9999`. Returns how many were accepted |
| `aqw.maps.update(pages)` | `maps` | Looks on the AQW Wiki for maps outside the given pages and returns the new ones |
| `aqw.maps.found()` | `maps` | Maps found in previous searches |
| `aqw.nameplate.show(image, effects)` | `nameplate` | Puts a frame on the character's nameplate: a transparent SVG or PNG from the plugin's folder, up to 1 MB. It takes the 215x104 corner of the game stage, which is 960x550; use the same proportion. Returns `false` if it cannot be shown on this computer. `effects` is optional: a list of up to 12, like `{ type: 'pulse', x, y, size, color }`. The types are `pulse` (a point that lights up and fades), `shine` (a reflection that runs across the frame, without `x` and `y`), `embers` (embers that rise, only above the nameplate), `glow` (the parts of the drawing that already have the given color, such as runes, light up one after another; only uses `color`) and `flame` (a flame that starts at the point and rises `size`, leaning to the side given by `lean`, from -1 to 1). Colors are written like `#ff8a1e`. Needs Doomgate 1.0.8, and `glow` and `flame` need 1.0.14: before that, they are ignored. An animated PNG (APNG) with a name ending in `-animada.png` plays its own frames from Doomgate 1.0.15; before that, it stays on the first one |
| `aqw.nameplate.hide()` | `nameplate` | Removes the frame |
| `aqw.skills.hideTips(hide)` | `skills` | With `true`, or nothing, the description does not open when the mouse is over the skill bar; with `false`, it comes back. Returns `false` if it cannot be done on this computer. Needs Doomgate 1.0.10 |
| `aqw.translate.start({ quests, scenes })` | `translate` | Replaces game texts with the ones in `textos.json`, in the plugin folder: `{ maps, texts: { original: translation }, figures }`. Only one plugin at a time; returns `false` if another one is already translating. Still a test, it may change. Needs Doomgate 1.0.23 |
| `aqw.items.count([names])` | `items` | How many the player has of each item: `[{ name, qty, max, banked }]`, in the same order. `qty` already includes the bank, which is only known after the player opens it; `banked` is the bank part. `max` is what the game said; before that, the one from the AQW Wiki, or `null`. Temporary items do not count. Needs Doomgate 1.0.16 |
| `aqw.items.update([names])` | `items` | Looks up the maximum of these items on the AQW Wiki again. Returns `{ missing, failed }`: the names it does not have and how many could not be asked. Needs Doomgate 1.0.16 |
| `aqw.panel.show({ title, rows })` | `panel` | Shows a menu over the game, which the player can collapse, expand, drag and pin. Collapsed, only the plugin's icon stays. Each row is `{ text, value, full, empty }`: `full` makes the value green, and `empty`, red. Call it again to change it. Returns `false` if it cannot be done on this computer. Needs Doomgate 1.0.16. From 1.0.19, each plugin has its own menu; before that, only one showed at a time |
| `aqw.panel.toggle()` | `panel` | Collapses or expands the menu |
| `aqw.panel.hide()` | `panel` | Removes the menu |
| `aqw.window.show({ title, tabs })` | `window` | Puts the plugin's icon over the game, and clicking it opens a window with tabs and cards. Each tab is `{ title, note, cards }`, and each card, `{ title, tag, image, lines, picture }`: `picture`, optional, is a larger image below the text, `image` is an SVG or PNG from the plugin's folder, and each line is `[label, text]` or `[label, text, icons]`, with icons like `[['Necrot', 'necrot.svg']]`: each one shows before the word. Call it again to change it. Returns `false` if the icon does not show on this computer. Needs Doomgate 1.0.19 |
| `aqw.window.toggle()` | `window` | Opens or closes the window |
| `aqw.window.hide()` | `window` | Removes the icon and the window |

All of them return a promise, except `aqw.on`.

### Events

| Event | Permission | Data |
| --- | --- | --- |
| `drop` | `drops` | `{ id, name, qty }` |
| `drop:result` | `drops` | `{ id, name, ok }` |
| `quest:accepted` | `quests` | the quest |
| `quest:ready` | `quests` | the quest |
| `quest:result` | `quests` | `{ id, name, ok, message }` |
| `items` | `items` | `{}`; quantities may have changed, call `aqw.items.count` |
| `chat` | `chat` | `{ channel, text, from }` |
| `map` | none | `{ name }` |
| `settings` | none | the new settings |
| `language` | none | `pt` or `en`, the language the player switched to |
| `key` | none | `{ setting }`, the `key` setting the player pressed |
| `button` | none | `{ setting }`, the `button` setting the player clicked |

A quest is `{ id, name, active, ready, times, limit, once, member, needsRewardChoice, requirements }`. `times` is how many times it can be turned in at once; `limit` is `daily`, `weekly`, `monthly` or `null`. It may come with only `id` if the game has not loaded its data yet.

### Limits

Each plugin runs isolated: it has no access to files, the internet, your password or other plugins. It also cannot send free commands to the game, only the functions above.

### Sharing your plugin

**Directly with someone:** send the folder in a zip. The person extracts it into the plugins folder, clicks the two arrows and turns it on. Before turning on someone else's plugin, look at the permissions it asks for.

**In this repository:**

1. Fork it and put your plugin's folder inside `plugins/`, with a `README.md` and an icon.
2. Add your plugin to the table in the [hub](plugins/README.en.md), copying a row.
3. Test it in the game. With `npm start -- --plugins=plugins`, the launcher opens straight from the code.
4. Run `npm test`.
5. Open a pull request saying what the plugin does, which permissions it uses and what you tested.

Send only the plugin's folder and the hub row, with its own icon in the style of the guide. English is fine: the Portuguese texts can be added later. If it needs a function that does not exist, open an issue first. The [guide for AIs](AGENTS.md) (in Portuguese) explains the project from the inside.

## Development

```
npm install
npm start -- --plugins=plugins
npm test
npm run dist:win
npm run dist:linux
```

`dist:win` builds the installer. Run it in a folder with a short path: the builder fails when the path goes over the Windows limit.
