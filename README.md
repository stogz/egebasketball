# EGE in the NBA
created by Sam Stogsdill

Six careers, simulated one week at a time. A static site in plain HTML, CSS and
JavaScript (no build step), in a 90s look: Win95 windows, a JRPG menu and a dark
dashboard. Open `index.html` through any static server (or GitHub Pages).

## Pages

It's one page, like EGE Football: everything lives in `index.html`, and the
part after `#` picks what you see. Changing tabs swaps the view without
reloading the site, and back/forward work.

| Address | What it shows |
| --- | --- |
| `#home` (or nothing) | Home dashboard: this week's results, the main menu, the six, standings, leaders, news |
| `#players`, `#players/stew` | All six with season stats; the part after `/` filters |
| `#teams` | Full East/West standings and where the six play |
| `#stogsdill` | A player's card (any player's id): ratings, game log, booster schedule on your own |
| `#shop`, `#shop/boosters`, `#shop/training` | Rating points, boosters, offseason training (log in first) |
| `#cards` | Open packs with diamonds, browse your collection (log in first) |
| `#login`, `#login/shop` | Pick yourself, then your password; goes back to the shop after |

Each view is a `<template id="view-NAME">` in `index.html` and a script in
`js/pages/` that registers it with `EGE.view()`. `js/router.js` draws it.

## Files

```
css/style.css        the whole look (tokens, components, layout)
fonts/               FF Gothic One Two Condensed, display font, ALL CAPS only
img/                 the spinning logo ball (+ a still frame for reduced motion)
img/headshots/       drop <player id>.png here (3:4) and the player card uses it
icons/*.svg          19 one-colour 12x12 pixel icons (js/icons.js inlines them)
js/config.js         settings, and the Neon URLs once they exist
js/attributes.js     the 42 ratings in 7 groups, overall, tiers, point prices
js/sample-data.js    SAMPLE players, scores and standings (made-up numbers)
js/data.js           the data layer every page goes through
js/auth.js           who is logged in
js/shell.js          header, bell, ticker and footer shared by every view
js/router.js         reads the # address and draws that view
js/pages/*.js        one script per view
```

## The data is a stub for now

The database is **Neon**. Until its tables and Data API are set up, `js/data.js`
serves the sample data and keeps purchases, boosters and cards in your browser
(`localStorage`). "Reset sample data" in the footer clears them. The login is a
stub too: it accepts any password of 6+ characters.

Going live means filling in `js/config.js` and swapping each function in
`js/data.js` and `js/auth.js` for a real call; each one has a comment naming
the table or RPC it should hit. Anything that spends credits or rolls dice
(points, boosters, training, packs) has to run in a Postgres function so the
browser can't cheat.

Unknowns (teams, positions, heights, jerseys) stay **TBD**.
