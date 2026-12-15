# EGE in the NBA
created by Sam Stogsdill

Six careers, simulated one week at a time. A static site in plain HTML, CSS and
JavaScript (no build step), in a 90s look: Win95 windows, a JRPG menu and a dark
dashboard. Open `index.html` through any static server (or GitHub Pages).

## Publishing

`.github/workflows/pages.yml` publishes the site to GitHub Pages on every
push to `main`. It needs Settings > Pages > Source set to **GitHub Actions**
(once). To redeploy by hand: Actions > "Deploy site to GitHub Pages" > Run
workflow.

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
| `#ratings`, `#ratings/overall` … | How ratings work: the 25–99 scale, overall, all 45 attributes, archetypes, a lineup check, team identities |
| `#teams/offices` | Every team's front-office theme and its five philosophies, season by season |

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
js/rng.js            seeded random numbers (sample data, sample identities)
js/attributes.js     the 45 ratings, what a number means, position-weighted
                     overall, composites, archetypes, tiers, point prices
js/lineup.js         five players as a unit: spacing, playmaking, lobs, matchups
js/franchises.js     the 29 (then 30) franchises from 1997-98, moves, front-office themes
js/identities.js     team identities: 5 philosophies, era curves, tendencies, system fit
js/sample-data.js    SAMPLE players, scores and standings (made-up numbers)
js/data.js           the data layer every page goes through
js/auth.js           who is logged in
js/shell.js          header, bell, ticker and footer shared by every view
js/router.js         reads the # address and draws that view
js/pages/*.js        one script per view
tools/calibrate.js   checks the overall against the ladder (node tools/calibrate.js)
```

## Ratings and overall

Every player has 45 attributes from 25 to 99. 25–54 is bad, 55–64 shaky,
65–74 capable, 75–84 a key skill, 85–94 a signature skill, 95+ best in the
league. The overall depends on position: each attribute is core, relevant,
minor or doesn't count at PG/SG/SF/PF/C. Half the overall is a weighted
average, half is the player's 6 best skills that matter there, and the top
of the scale is steeper. `node tools/calibrate.js` checks it against the
ladder (high-school varsity 50, D-I average 60, average rookie 73, All-Star
90, MVP 96, 99 once a generation) and exits non-zero if anything drifts.
Change the importance table or the curve in `js/attributes.js`, then run it.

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
