[Português](README.md) | **English**

# <img src="icon.svg" width="40" alt=""> Stock Watch

Shows over the game how many you have of the items you pick, next to the maximum of each one. A button collapses and expands the menu. It only works on Windows and needs Doomgate 1.0.16 or later.

**[Download this plugin](https://github.com/Eldravan/aqw-launcher/releases/latest/download/olho-no-estoque.zip)** · [how to install](https://github.com/Eldravan/aqw-launcher/blob/main/plugins/README.en.md#how-to-install)

## How to use it

1. Turn the plugin on in the plugins window.
2. Pick the items in one of these ways:
   - **In the game inventory:** click the item and then the **eye** button, above the star. A golden eye means it is on the list; another click removes it.
   - **Searching:** with the game open, type part of the name below the list and click the **+**. The **✓** removes the item.
   - **Typing:** one name per line, the same as in the game.
3. In the game, click the **Items** bar to collapse it: only the chest icon stays. Click the icon to open it again.
4. To move it, drag it by the bar or by the icon. The **pin** locks the menu so it does not move by accident. It remembers all of this.

## Settings

| Setting | What it does | Default |
| --- | --- | --- |
| Items to show | Your list. The menu follows the same order | Empty |
| Update from the wiki | Looks up the maximum of the items on the list again. Use it after game updates | |
| Collapse and expand key | Does the same as the button | None |

## Good to know

- The number on the left is how many you have, and the one on the right is the maximum. Red: you have none. Yellow: below the maximum. Green: at the maximum.
- The game tells the maximum when the item shows up for you. Before that, Doomgate looks it up on the [AQW Wiki](https://aqwwiki.wikidot.com), only for the items on your list. **?** means the wiki does not know either, or has two items with that name.
- Temporary quest items do not count: only those in the inventory and the bank.
- Bank items are counted after you open your bank in the game.
- The menu hides on the login screen, on the server selection and in cutscenes. If it covers something in the game, collapse or drag it.
- The eye and the search only show stackable items and potions, with or without the AC tag. Weapons, armors, classes and the rest can only have one.
- The eye shows up for items the launcher recognizes: it reads the name on the screen with the Windows text reader, on your computer. If it does not show up, use the search in the settings.
- It fits 14 items; with more, scroll the list.

**Permissions:** see how many items you have and show a menu over the game.
