[Português](README.md) | **English**

# <img src="icon.svg" width="40" alt=""> Suggest Maps

Shows matching maps while you type `/join` in chat. It only works on Windows.

**[Download this plugin](https://github.com/Eldravan/aqw-launcher/releases/latest/download/sugerir-mapas.zip)** · [how to install](https://github.com/Eldravan/aqw-launcher/blob/main/plugins/README.en.md#how-to-install)

## How to use it

1. Turn the plugin on in the plugins window.
2. In the game chat, type `/join` and the start of the map's name.
3. Press **Tab** to complete the name.
4. Press **Enter** to go. The plugin never presses Enter for you.

## Settings

| Setting | What it does |
| --- | --- |
| Go to a private room | Tab completes with the room number, as in `/join battleon-9999` |
| Room number | The number used for the private room, 1 to 6 digits. It comes as 9999 |
| Update maps | Looks on the AQW Wiki for new maps and rare ones that came back to the game, and adds them to the suggestions |
| Extra maps | Names you want in the suggestions, one per line. It accepts a name with the room, like `yulgar-5` |

The map list already comes with the plugin. It only checks the wiki when you click **Update maps**.

## Good to know

- The private room needs Doomgate 1.0.3 or later. It only applies when you complete with Tab: if you type the whole name and press Enter, you go to the normal room.
- To play with friends, agree on the map and share the room number: everyone uses the same one. Someone outside the group who knows the number can also get in.
- Showing up in the suggestions does not guarantee you can enter: some maps require a level, a quest or an event.
- To know when you type `/join`, the launcher follows the keyboard while the game is in front, only after the account connects. It only keeps text that starts with `/j`, and the plugin does not receive what you type. Some antivirus programs may be suspicious of this.

**Permission:** suggest maps when you type `/join`.
