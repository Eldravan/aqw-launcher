[Português](README.md) | **English**

# <img src="icon.svg" width="40" alt=""> Accept Drops

Accepts the drops that are on your list, by itself or with a key. The others stay on the screen for you to decide.

**[Download this plugin](https://github.com/Eldravan/aqw-launcher/releases/latest/download/aceitar-drops.zip)** · [how to install](https://github.com/Eldravan/aqw-launcher/blob/main/plugins/README.en.md#how-to-install)

## How to use it

1. Turn the plugin on in the plugins window.
2. Add items to the list in one of these ways:
   - **In the game (Windows):** with Custom Drops on, move the mouse over the item that dropped and click the blue **∞** button, next to the ✓. The item is accepted and added to the list.
   - **From recent drops:** click the **+** below the list. The **✓** removes the item.
   - **Typing:** one name per line, the same as in the game.

To remove an item, delete its name from the list.

## Settings

| Setting | What it does | Default |
| --- | --- | --- |
| Accept automatically | Accepts as soon as the item drops. When off, only when you press the key | On |
| Collect key | Accepts every item on the list that is waiting | F9 |
| Delay (ms) | Time between one item and the next, from 400 to 60000. The launcher adds a random 100 to 1000 ms | 1000 |
| Items to accept | Your list | Empty |

To change the key, click its button and press another one: F1 to F10, or Ctrl/Alt with a letter or number. Delete clears the key. It only works with the game in front.

## Good to know

- An item that is already at the limit is not requested. In the inventory, the game itself stops dropping it; in the bank, it keeps dropping, and the plugin ignores it. From launcher 1.0.6, this is checked before asking. If you have not opened your bank since logging in, the plugin asks once, and the game's answer tells if it is full.
- If the game refuses an item, the plugin says so in the **Activity** tab and does not insist. It tries again if you sell or delete something, change your bank or press the key.
- If the full item stays on the screen and you spend, sell or delete what you have, the plugin immediately picks up the ones that were waiting.
- With **Accept automatically** off, ∞ accepts the item that one time, but the next ones wait for the key.

**Permission:** see and accept drops.
