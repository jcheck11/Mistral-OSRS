# Mistral-OSRS

An original, browser-based old-school MMORPG-inspired adventure. It includes an explorable overworld, real-time combat, character progression, saving, and gathering skills, a blacksmith, a quest chain, and a Barrows-style crypt minigame. The code, characters, names, and canvas visuals are original; no external game assets are used.

## Run locally

```sh
npm start
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080). The server binds to loopback only. Set `PORT` to use a different port.

## Standalone preview

Open `standalone.html` directly in a browser; it contains the complete game, styles, and scripts and does not require a server or installed dependencies. The file is generated from the source files, so regenerate it after making changes:

```sh
npm run build:standalone
```

## Controls

- **WASD / arrow keys:** move
- **Space / J / click:** attack nearby enemies
- **E:** talk, trade, chop, mine, fish, cook, enter the crypt, open the reward chest, or use the portal
- **Q:** drink a healing potion
- **F:** eat a cooked fish
- **Escape:** close a dialog

## Emerald Vale

- **Quests:** Mira gives a chain of four quests, and the objective panel tracks progress.
- **Skills:** chop trees (Woodcutting), mine rocks (Mining), fish the pond (Fishing), and cook on the campfire south of Mira (Cooking). Press E once to keep working; moving, attacking, or being hit stops you. Higher levels work faster and burn less food.
- **Torben the smith:** forges two tiers of weapons and armour from gold, ore, logs, and star iron. He also sells potions and buys logs and ore.
- **Old Mossjaw:** a world boss southeast of the pond that returns 90 seconds after defeat.

Quests, gear, prices, and skill rates are defined in `src/content.js`.

## The Sunken Crypt

Speak with Mira in Emerald Vale, then travel northeast to the crypt entrance. Each run generates a new maze.

1. Defeat three sigil guardians hidden in the tunnels.
2. Return to the far end of the crypt and defeat the awakened Barrow King.
3. Open the reward chest for star iron, gold, experience, and a potion. Rewards are yours as soon as it opens.
4. Return through the entrance portal to Emerald Vale.

The minimap shows the maze, guardians, portal, and active boss. Leaving early or being defeated starts a fresh crypt run; defeated characters lose 10% of their carried gold.

## Checks

```sh
npm run check
npm test
```

The tests cover experience and leveling, deterministic maze generation and connectivity, spread-out objective placement, attack range, line of sight, damage handling, skill progression, forging costs, and quest progress.
