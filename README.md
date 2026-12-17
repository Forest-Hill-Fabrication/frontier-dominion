# Frontier Dominion

A real-time galactic conquest game set in the DnA Industries universe. Take planets across a sector on the galaxy map, then fight the space and ground battles yourself in 3D.

## Install (Windows)

1. Open the **Releases** page (right side of this repo) and download **Frontier-Dominion-Windows.zip** from the latest release.
2. Unzip it anywhere, for example your Downloads or Games folder.
3. Run **Frontier Dominion.exe**.

Windows may show a blue "Windows protected your PC" box because the game isn't signed. Click **More info**, then **Run anyway**.

Saves are kept per user on that PC, so each player keeps their own campaigns.

## How to play

- **Galaxy map:** build structures, recruit ships and troops, move fleets between planets, and invade.
- **Battles:** drag to select, right-click to move or attack, right-drag to place a formation. X is attack-move, H is hold, Z cycles formations, and Q/E/R/F are abilities.
- The in-game **Codex** explains every unit, ability, fortification and combat rule.

## Run from source

Needs Node.js 20 or newer.

```
npm install
npm start
```

`npm run package:win` builds the Windows app into `dist/`. To publish a new Windows release, open the Actions tab, pick "Build Windows release" and click "Run workflow" (pushing a tag like `v1.0.1` works too).

`tools/blender/` holds the Blender scripts that generate the 3D models in `js/models/units.js`.
