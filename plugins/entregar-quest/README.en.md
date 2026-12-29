[Português](README.md) | **English**

# <img src="icon.svg" width="40" alt=""> Auto Turn In

Turns in accepted quests once you have all the items, by itself or with a key.

**[Download this plugin](https://github.com/Eldravan/aqw-launcher/releases/latest/download/entregar-quest.zip)** · [how to install](https://github.com/Eldravan/aqw-launcher/blob/main/plugins/README.en.md#how-to-install)

## How to use it

1. Turn the plugin on in the plugins window.
2. Accept the quest in the game, as usual.
3. Gather the items. When the quest is ready, the plugin turns it in.

## Settings

| Setting | What it does | Default |
| --- | --- | --- |
| Turn in automatically | Turns in as soon as the quest is ready. When off, only when you press the key | On |
| Turn in key | Turns in every quest that is ready, one after another | F8 |
| Delay (ms) | Time before turning in and between one quest and the next, from 400 to 60000. The launcher adds a random 100 to 1000 ms | 1000 |
| Do not turn in these quests | The ones to leave out, one per line, by name or number | Empty |

To change the key, click its button and press another one: F1 to F10, or Ctrl/Alt with a letter or number. Delete clears the key. It only works with the game in front.

Between different quests, the game requires at least 1250 ms, even with a shorter delay.

## What it does not turn in

- Quests where you choose the reward. It only tells you they are ready.
- Quests that ask for no items or that have a minimum time.
- Quests with an item that is equipped or in the bank: those items do not count.

## Good to know

If the server does not answer in 10 seconds, it tries again, up to three times. If the connection drops before sending, it turns the quest in when the connection is back. If the game refuses without saying why, it tries only once more.

If you have items to turn in the same quest several times, it is all done at once. To take advantage of this, turn off **Turn in automatically** and use the key: in automatic mode, the quest is turned in as soon as the first one is ready.

**Permission:** see and complete quests.
