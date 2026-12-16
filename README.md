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
| `#teams` | Where the six play, full East/West standings, every front office's mode (`#teams/modes`) and identity |
| `#team/lal` | One team through its front office's eyes: mode and why, roster needs by archetype, its draft/trade/FA weights, identity, trade targets, roster |
| `#stogsdill` | A player's card (any player's id): ratings, career (the road, recruiting and signing a college, declaring for the draft, draft stock), game log with each game's grade and pay, contract and XP salary, sponsors (offers on your own, pros only), booster schedule on your own |
| `#timeline` | Where the site is on the timeline and the preview switcher (`#timeline/preview`), the six's road season by season (`/road`), any season's calendar (`/calendar`), the drafts with the lottery (`/draft`), the NBA season by season (`/eras`) |
| `#shop`, `#shop/boosters`, `#shop/training` | Rating points, boosters, offseason training, all in XP (log in first) |
| `#cards` | Open packs with cash, browse your collection (log in first) |
| `#login`, `#login/shop` | Pick yourself, then your password; goes back to the shop after |
| `#ratings`, `#ratings/overall` … | How ratings work: the 25–99 scale, overall, all 45 attributes, archetypes, a lineup check, team identities, XP & cash (`#ratings/xp`), the front-office AI (`#ratings/ai`) |
| `#teams/offices` | Every team's front-office theme and its five philosophies, season by season |

Each view is a `<template id="view-NAME">` in `index.html` and a script in
`js/pages/` that registers it with `EGE.view()`. `js/router.js` draws it.

## Files

```
css/style.css        the whole look (tokens, components, layout)
fonts/               FF Gothic One Two Condensed, display font, ALL CAPS only
img/                 the spinning logo ball (+ a still frame for reduced motion)
img/headshots/       drop <player id>.png here (3:4) and the player card uses it
icons/*.svg          one-colour 12x12 pixel icons (js/icons.js inlines them)
js/config.js         settings, and the Neon URLs once they exist
js/rng.js            seeded random numbers (sample data, sample identities)
js/timeline.js       the calendar 1995-96 to 2018-19 (high school, college, NBA),
                     era rules, lockouts, lottery odds, draft deadlines, each
                     player's stage and draft eligibility, the preview date
js/attributes.js     the 45 ratings, what a number means, position-weighted
                     overall, composites, archetypes, tiers
js/economy.js        XP and cash: prices, game pay, contracts and XP salary,
                     sponsors, boosters, aging (every number in one place)
js/lineup.js         five players as a unit: spacing, playmaking, lobs, matchups
js/franchises.js     the 29 (then 30) franchises from 1997-98, moves, front-office themes
js/identities.js     team identities: 5 philosophies, era curves, tendencies, system fit
js/management.js     the front-office AI: five modes, what a team weighs in the
                     draft/trades/FA, roster needs by archetype, trade targets
js/league.js         the SAMPLE league: made-up rosters for every team, draft classes
js/schools.js        the six's high schools and ~100 D-I programs (1996-97 conferences), recruiting offers
js/draft.js          the lottery and draft order, a prospect's stock, the draft itself
js/sample-data.js    SAMPLE players, scores and schedule (made-up numbers)
js/data.js           the data layer every page goes through
js/auth.js           who is logged in
js/shell.js          header, bell, ticker and footer shared by every view
js/router.js         reads the # address and draws that view
js/pages/*.js        one script per view
tools/calibrate.js   checks the overall against the ladder (node tools/calibrate.js)
tools/economy-sim.js plays out whole careers to check the economy (node tools/economy-sim.js)
tools/league-sim.js  lets the 30 front offices run 20 seasons to check the AI (node tools/league-sim.js)
tools/timeline-check.js checks the calendar, the six's road, the era and the lottery (node tools/timeline-check.js)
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

## XP and cash

Two currencies. **XP** buys ratings (rating points, offseason training) and
boosters. **Cash** buys card packs and nothing else.

- **Games** pay both. Each game is graded against what the player's overall
  should produce in those minutes (Game Score against an expected Game
  Score), not against the league, so a star and a role player having the
  same kind of night are paid the same.
- **Sponsors** (pros only) pay XP or cash each time the player hits a
  criterion (5+ threes in a game, make the All-Star team), plus a signing
  bonus. Offers are sized to the player, three deals at once, 1 to 10
  seasons.
- **XP salary**: every NBA offseason a contract pays XP, fixed when it's
  signed: full at market worth, much less at a discount (worth $30.0M,
  signed for $23.0M: about 45%), +20% for a max deal, −30% for a veteran minimum.
- **Prices** climb steeply near 99. **Aging** starts at 28: Athletics first,
  then the skills built on them, then everything else.

`node tools/economy-sim.js` plays out careers (high-school junior 1995-96 to
age 37) for five spending styles and checks them against the development
ladder in Website.md: the smartest spender peaks around 92 at 29-30, a
"raise the lowest core skill" spender around 84, someone who buys favourite
skills around 76, and nobody hits 99. It also shows the balance fix: an
85-89 player earns about 1.3x the XP of a 70-74 player a season (under EGE
Football's rules, 2.1x; `--nfl` prints both). Every knob is in `TUNE` at the
top of `js/economy.js`; try values with `--set xpUnit=6,salaryXp=450`.

## Front-office AI

Every computer-run team picks one of five modes each offseason from its
roster on paper (expected wins, the age of its top three, whether it has a
future star): **rebuilding**, **developing**, **playoff hopeful**,
**contending** or **declining**. A player's value to a team is five scores
from 0 to 100 (current ability, potential, system fit, roster needs, asset
value) weighted by Sam's mode weights times Sam's venue weights (draft,
trade, free agency). Fit counts in proportion to talent, so a contender
won't swap a 93 for an 82 who fits better. Roster needs are by archetype:
the team drops a typical player of each of the 18 archetypes into its
rotation and measures what it adds for its identity, against a plain player
of the same overall. Sam's example (a five-out, three-heavy contender with
no interior defense) comes out stretch defensive center first, non-shooting
post scorer last.

`node tools/league-sim.js` runs the league for 20 seasons from the sample
league with the real draft, re-signings, free agency (soft cap, mid-level,
minimums) and trades (salaries within 125%), and checks that every mode
shows up and lasts, rebuilders draft for upside and collect picks,
contenders trade for proven players, declining teams sign short deals, no
team owns the league, rebuilding works, talent holds steady, and Sam's
example ranks right. `--runs 3` for several leagues, `--log` prints every
trade and big signing. The league is still made-up players from
`js/league.js`; see the timeline below for the real one.

## Timeline

The sim starts in the six's junior year of high school (1995-96). They
graduate in 1997, play their first college season in 1997-98, and the 1998
draft is the first they can enter. Each one has his own road: he signs with
a college in his senior year (early signing period in November to May 15),
then each spring he can declare for the draft by the early-entry deadline
(60 days out) and take his name back once, up to 10 days before the draft.
After four college seasons he's in the draft automatically. The NBA side
starts in 1997-98 with the real calendar: the 1998-99 lockout (50 games,
February start), the 2011-12 lockout (66 games, Christmas Day), Charlotte
as the 30th team in 2004, the 13- then 14-team lottery with the era's odds,
and the age limit from the 2006 draft.

Front offices fit the era. Identities come from era curves
(`js/identities.js`), so almost nobody runs a high-volume three-point
offense in 1997 and it ramps up toward 2010, and the baseline every front
office weighs moves with the league: spacing counts less in 1997 and more
by 2016, post scoring the other way. `node tools/timeline-check.js` checks
all of it.

Until the league is live the site runs on a **preview date** (`#timeline`):
junior year, signing day, the freshman season, the 1998 early-entry window,
or the rookie season (the default). Every page follows it. The sample
colleges, draft classes and drafts are placeholders: the real 1997-98
rosters and the real draft classes from 1998 on (rated from real stats,
with the six drafted in among them) replace `EGE.league.sample` and
`EGE.league.draftClass` once the data is loaded.

## The data is a stub for now

The database is **Neon**. Until its tables and Data API are set up, `js/data.js`
serves the sample data and keeps XP, cash, purchases, boosters, sponsors and cards in your browser
(`localStorage`). "Reset sample data" in the footer clears them. The login is a
stub too: it accepts any password of 6+ characters.

Going live means filling in `js/config.js` and swapping each function in
`js/data.js` and `js/auth.js` for a real call; each one has a comment naming
the table or RPC it should hit. Anything that spends XP or cash or rolls dice
(points, boosters, training, packs, signing a sponsor) has to run in a
Postgres function so the browser can't cheat.

Unknowns (teams, positions, heights, jerseys) stay **TBD**.
