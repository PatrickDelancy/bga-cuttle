# Cuttle Card Game (BoardGameArena adaptation)

This is an online implementation of the card game [Cuttle](https://en.wikipedia.org/wiki/Cuttle) to be played on Board Game Arena ([BGA](https://boardgamearena.com/?sp=1gog61)).

## Play Online
The game is available to [play online](https://boardgamearena.com/gamepanel?sp=1gog61&game=cuttle) with a free account on [Board Game Arena](https://boardgamearena.com/?sp=1gog61).

### BETA Status
While the game is in BETA status, it is available for general play. Tournaments and Arena play are not enabled until the game has been officially released to production by the BGA staff.

## Client development

Client TypeScript sources are in `src/ts`, and the stylesheet source is in `src/scss/cuttle.scss`. The generated files remain at the paths expected by BGA; all client JavaScript modules are combined into `cuttle.js`.

```sh
npm install
npm run build
```

Use `npm run watch` during development to rebuild TypeScript and SCSS as files change.

## Bugs and Issues
**Do not use github issues to report a problem!** Use the [BGA Bug Tracker](https://boardgamearena.com/bugs?sp=1gog61&game=2256) instead.
