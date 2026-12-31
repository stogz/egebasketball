# EGE '99
created by Sam Stogsdill

Six careers, simulated one week at a time. A static site in plain HTML, CSS and
JavaScript (no build step). Open `index.html` through any static server (or
GitHub Pages).

## Publishing

`.github/workflows/pages.yml` publishes the site to GitHub Pages on every
push to `main`. It needs Settings > Pages > Source set to **GitHub Actions**
(once). To redeploy by hand: Actions > "Deploy site to GitHub Pages" > Run
workflow.

## The interface

**It was cleared on December 29, 2026 to be built again from the start.** What's
left is the frame: the spinning ball and title, the four tabs, the light switch and,
while you're logged in, the bell with your notifications. The Player Dashboard shows
the login until you log in, and then its tabs. What the bell opens is plain
text until it gets a design. Home and the Player Dashboard have widgets. Every other page is blank.
Nothing under the hood changed: the ratings, the engine, the league, the
camps, the saves and every function in `js/data.js` are as they were.

**The old interface** is commit [`000a14b`](https://github.com/stogz/egebasketball/tree/000a14be983fdb7642f769d7b69c7431d10b79ad). To see
how a page did something, or bring a part of it back:

```
git show 000a14b:js/pages/shop.js        one page's script
git show 000a14b:index.html              its <template id="view-shop">
git show 000a14b:css/style.css           its styles
```

The sections below still say what the old pages showed (`#sim`, `#admin`,
`#camps` ...). The rules in them hold; the buttons are gone until those pages are
rebuilt. Until then nobody can sign up for a camp, pick a college, declare for the draft,
open packs, play or publish weeks, or use the admin portal from the site. Ratings, training,
boosters and sponsors are back, on the Player Dashboard.

**Pages.** It's one page, like EGE Football: the part after `#` picks what you
see, and changing it swaps the page without reloading the site. All the old
addresses work, light up their tab and show a blank page.

| Tab | Its pages |
| --- | --- |
| Home | `#home` (or nothing) |
| Cards | `#cards` |
| League | `#league`, `#scores`, `#game/<id>`, `#live/<id>`, `#teams/98`, `#team/lal98`, `#players`, `#rankings`, `#timeline`, and the admin's `#admin`, `#sim`, `#office` |
| Player Dashboard | `#me` (Stats; `#dashboard` and `#login` too), `#me/progression` (`#shop` too), `#me/contracts`, `#me/awards`, `#me/locker`, the rest of the six's at `#stogsdill`, `#stogsdill/progression` and so on, and still blank: `#camps`, `#ratings` |

**Every page is made of widgets** (`js/widgets.js`): a header with an icon, a title and
a button that minimizes it or opens it again, over whatever is in it. This browser
remembers which ones you minimized. Write only the inside, and the header goes on by itself:

```
<section class="widget" data-widget="home-averages" data-icon="stats" data-title="Averages"> ... </section>
```

`data-share="#stogsdill"` adds a share button left of the minimize one that goes there
(`data-share-label` says what's there), and `data-close="#me"` an X right of it.

**Home** (`js/pages/home.js`) has a widget for each of the six, best overall first (the
share button opens his Player Dashboard, or your own if it's you), then
Performance of the week (the best Game Score), Averages and News. The numbers are MOCK
ones from `js/sample-data.js` (it says so on the page) until the real season has games.

**The Player Dashboard** (`js/pages/me.js`) opens with a widget about you: headshot, name,
height, weight, age, team and overall, laid out like the players' widgets on Home. A weight
shows as TBD until it's in `js/sample-data.js`. Under it are tabs, each in a file:

- **Stats** (`me-stats.js`): season averages, the last three games (or all of the last week's),
  the schedule, and the whole career, a season a row: per game, and in totals. The schedule
  (`me-schedule.js`) is for who doesn't care for tables: this season on a calendar, the
  opponent's logo of that season (`js/logos.js`; a school gets its three letters) on each day,
  the score and his best three stats on the ones he played, the opponent's record and how tough
  they are on the ones to come, and marks for a booster, a hot streak and an injury. Over it are
  the last game and the next; tap another day to put it there, and put a booster on one to come.
  The games are `EGE.data.getSchedule()`; a real NBA game doesn't take a booster yet. The tables
  sort by any column,
  have a career row at the bottom and a switch for the regular season or the playoffs. Under them
  the game log: every game of the season you pick, first to last, the playoffs in the same list
  (no switch there), the ones he missed and why, with shooting as
  makes and attempts (Field goal data on) or as percentages, and a Hoop score at the end: points,
  1.2 a rebound, 1.5 an assist, 3 a steal or a block, minus turnovers (`hoop`, the NBA's and
  Yahoo's fantasy scoring). The seasons are `EGE.data.getSeasons()`, the games
  `EGE.data.getGameLog()`. The sim has no injuries yet, so only the demo has any. **DEMO for now:** `js/demo-stats.js` makes up a career for
  each of the six and the tab shows that instead (it says so). Delete that file and its line in
  `index.html` and the real games are back. In the demo it's March 2009, so there are games to
  come, and the boosters are pretend ones.
- **Progression** (`me-progression.js`): a shop like EGE Football's. How close you
  are to your next overall, the three boosters, and a widget in its own colour for each of the seven
  skill groups, with +1, +2 and +4 on every rating. Athletics is trained, not bought.
  Nothing is bought as you go: it all goes into a plan (kept in this browser), the page shows
  the build you'd have, and **Lock in** buys the lot at once (`buyPlan` in `js/data.js`: all of
  it or none). Training's die is rolled then. Boosters aren't part of the plan: Buy, then
  Confirm in the same button, buys one on the spot, with XP the plan leaves. The XP you have
  is in the header while you're on this tab.
  At the bottom, **Shades of...** is the player the planned build resembles (`js/shades.js`):
  out of the NBA's players from 80 overall up and 18 all-time greats in their best seasons
  (`js/legends.js`, made by `tools/build-legends.js`). It compares what you stand out in and
  your NBA height. How good you are, or he is, doesn't matter.
  His picture is from [TheSportsDB](https://www.thesportsdb.com) (`js/shots.js`, asked for by
  the browser and remembered for a month): the full-body one, or the cutout, or nba.com's
  headshot if they don't have him. Their terms: a picture that isn't marked Creative Commons
  hasn't been cleared for reuse.
- **Contracts** (`me-contracts.js`): sponsorships to sign or pass on, the decisions coming up
  (college, the draft, free agency) and your contracts. The decisions are only listed so far.
- **Awards** (`me-awards.js`): a trophy for everything there is to win in high school, college
  and the NBA, dark until it's won. Nothing in the sim hands out awards yet.
- **Locker** (`me-locker.js`): an open locker with a jersey in it for every team so far, shut
  ones for what's next. A picture goes in `img/jerseys/` and its name in `PICTURES`; until a
  team has one, a drawn jersey in the player's colour hangs there.

Awards and Locker are written but not on the page yet: their tabs say there's nothing there.
Take `soon: true` out of their lines in `TABS` in `me.js` and they're back.

The tabs are all as wide. Up to 830 px they're icons alone, wider screens show the names too.
Tap one or drag along them. Only what's in the tab changes, and the screen stays where it is.
The highlight is the player's colour.

**Somebody else's Player Dashboard** is at `#stogsdill`, `#stogsdill/progression` and so on, and
Home's share buttons go there, logged in or not. It shows their Stats and Progression:
every rating and their Shades of..., with nothing to press, no boosters, no XP and no
progress to the next overall, and an empty Contracts tab for now. An X on the top widget goes back to
your own. This only keeps things off the page: the saves in the database can be read by
everybody's browser (`neon/schema.sql`).

To add a tab, write a file like those and give it a line in `TABS` in `me.js`.

**To build a page**, give it a script in `js/pages/` that calls `EGE.view()`, a
`<template id="view-NAME">` in `index.html` if it wants one, and take its line out of
`js/pages/blank.js` (which shows how). The standings and team pages stay the
admin's until 1997-98: ask `EGE.shell.teamsLocked()`.

**Colours, light and dark.** Midnight blue in the dark, pale blue and white in the light.
Blue is the site's own colour (`--main`) and orange is what's on or what to press
(`--accent`). The icons at the top are blue; the bell turns orange when something in it is
unread. For telling things apart there are seven more: put `data-color="pink"` (or
blue, cyan, purple, red, orange, yellow) on a widget, or on anything else, and it takes
that colour. Each of the six has his own, `color` in `js/sample-data.js`. They're all
variables at the top of `css/style.css`; build pages with those and both modes work. The
page's own colour (`--bg`) is in `index.html` and `js/theme.js` too. The site
follows the computer or phone until you use the sun or moon by the bell
(`js/theme.js`), then this browser remembers your pick. Phones don't have that button until
there's a settings page to put it on.

**Starting up.** The frame never waits for the database, which sleeps when nobody's on
and can take seconds to wake: your tab lights up and the bell is there at once. After
2.5 seconds the page starts from the copy of the saves in this browser, and the
database's answer goes in when it comes (`boot()` in `js/neon.js`).

**On an iPhone** the page has a strip of its own colour along the top
(`.top-edge`), because from iOS 26 a site opened from the home screen gets a blur
there unless something fixed has a solid background. Keep it on top of everything.

**Fonts**: FF Gothic for the logo, widget titles and orange labels (caps only), Silkscreen for
buttons and menus, Share Tech Mono for sentences and what you type.

**The scrollbar's space is always kept** (`scrollbar-gutter` at the top of
`css/style.css`), so a short page is laid out exactly like a long one and nothing
moves when you change tabs.

**The tab bar** (`js/tabs.js`) is at the bottom of the screen on a phone, in the
header on a computer. Click or tap a tab, or press and drag along the bar; the
tab under your thumb opens when you let go. A mouse has to pull a few pixels
before a click turns into a drag. The Player Dashboard's tabs work the same way
(`js/slide.js` does both).

## Files

```
css/style.css        the colours of both modes, the frame (logo, tab bar, bell), widgets, Home, login
fonts/               FF Gothic One Two Condensed, display font, ALL CAPS only
img/                 the spinning logo ball (+ a still frame for reduced motion)
img/logos/           team logos, <nickname><first season>.svg: pistons2005.svg is Detroit
                     from 2005-06 until pistons2017.svg takes over
img/headshots/       the six, <player id>.webp, 600x440 with a clear background. They're in
                     football jerseys for now: put the real ones here under the same names
                     (the real players' load from cdn.nba.com, by the nba.com id in
                     js/real-data.js; no picture there: his initials)
icons/*.svg          one-colour pixel icons, 12x12 (the four tabs 15x15); js/icons.js inlines them
js/config.js         settings and the Neon URLs
js/neon.js           logins, reading and saving rows (neon/schema.sql)
neon/functions/login the login server: a password only works once an email says it's you
js/rng.js            seeded random numbers (sample data, sample identities)
js/timeline.js       the calendar 1995-96 to 2018-19 (high school, college, NBA),
                     era rules, lockouts, lottery odds, draft deadlines, each
                     player's stage and draft eligibility, the preview date
js/attributes.js     the 45 ratings, what a number means, position-weighted
                     overall, composites, archetypes, tiers
js/economy.js        XP and cash: prices, game pay, contracts and XP salary,
                     sponsors, boosters, aging (every number in one place)
js/lineup.js         five players as a unit: spacing, playmaking, lobs, matchups
js/franchises.js     the 29 (then 30) franchises from 1997-98, moves, front-office themes,
                     and each team's address in a season (lal98)
js/logos.js          which logo each team wore in which season (files in img/logos)
js/identities.js     team identities: 5 philosophies, era curves, tendencies, system fit
js/management.js     the front-office AI: five modes, what a team weighs in the
                     draft/trades/FA, roster needs by archetype, trade targets
js/league.js         the SAMPLE league: made-up rosters (before 1997-98, or without real data)
js/real-data.js      GENERATED by tools/build-real.js: real 1997-98 rosters, real draft
                     classes 1998-2019, ratings, hidden potential and careers, bios
js/real.js           the real league season by season: drafts, progression, retirements,
                     free agents and the admin's signings
js/season-1996.js    GENERATED by tools/build-1996.js: the real 1996-97 rosters and stats
js/past.js           1996-97 in the shapes the team pages use
js/sim-model.js      GENERATED by tools/fit-sim.js: how ratings turn into what a player does
                     on the floor, and the real league's averages every season
js/game.js           the game engine: one game, possession by possession, from a seed
js/season.js         a season: schedule, two-week batches, standings, playoffs,
                     boosters, LIVES
js/sim-data.js       the season's data (EGE.data.sim*): preview, publish, games, LIVES,
                     signing free agents, what's on a player's card
js/office.js         the league office: the draft, trades, re-signings, free agency,
                     cuts and the next season, on a league that's plain data
js/test-league.js    the admin's private test league: saved in his browser only,
                     played on js/season.js, shown instead of the real one while it's on
js/highschool.js     high school: program levels, made-up teams, generic seasons, Rep
js/class-1997.js     the real class of 1997: 111 players, their schools, colleges and honors
js/prospects.js      puts that class in order and ranks the six in it; what a state rank pays
js/streaks.js        hot streaks: tiers, skills, what a camp hands out
js/camps.js          the five summer training camps: dates, camp games, grading a week, XP, Rep, streaks, offers
js/legends.js        GENERATED by tools/build-legends.js: 18 all-time greats in their best seasons
js/shades.js         "Shades of...": the real player a build resembles
js/shots.js          pictures of real players, from TheSportsDB or nba.com
js/schools.js        the six's high schools and ~100 D-I programs (1996-97 conferences), recruiting offers
js/draft.js          the lottery and draft order, a prospect's stock, the draft itself
js/sample-data.js    SAMPLE players, scores and schedule (made-up numbers)
js/data.js           the data layer every page goes through
js/auth.js           who is logged in
js/shell.js          who's logged in and the bell, shared by every page
js/slide.js          a bar of tabs you tap or drag: the four tabs and the Player Dashboard's
js/tabs.js           the four tabs
js/theme.js          light and dark
js/taps.js           tapping twice doesn't zoom the page on a phone
js/router.js         reads the # address and draws that page
js/widgets.js        the header on every widget, and minimizing it
js/pages/home.js     Home: the six best first, the performance of the week, averages, news (MOCK)
js/pages/blank.js    every page that's blank for now: its name, title and tab
js/pages/login.js    the login
js/pages/me.js       the Player Dashboard: only the log out button so far
tools/calibrate.js   checks the overall against the ladder (node tools/calibrate.js)
tools/economy-sim.js plays out whole careers to check the economy (node tools/economy-sim.js)
tools/build-check.js checks that skill prices by height are balanced, and the six's schools and heights (node tools/build-check.js)
tools/league-sim.js  lets the 30 front offices run 20 seasons to check the AI (node tools/league-sim.js)
tools/timeline-check.js checks the calendar, the six's road, the era and the lottery (node tools/timeline-check.js)
tools/build-real.js  rates the real players from the real stats and writes js/real-data.js
tools/build-1996.js  writes js/season-1996.js from the real 1996-97 stats
tools/build-legends.js  writes js/legends.js from the same stats
tools/real-check.js  checks the real league against what really happened (node tools/real-check.js)
tools/fit-sim.js     fits the game engine to the real players and writes js/sim-model.js
tools/sim-check.js   plays whole 1997-98 seasons and checks them against the real ones (node tools/sim-check.js)
tools/season-check.js checks schedules, batches, playoffs, boosters and LIVES (node tools/season-check.js)
tools/signing-check.js checks free agents, signings and depth charts (node tools/signing-check.js)
tools/office-check.js checks the league office and that a test league never touches the real one (node tools/office-check.js)
tools/hs-check.js    checks high-school games, Rep, offers and game grades (node tools/hs-check.js)
tools/prospect-check.js checks the class rankings, the state bonus and who sees what (node tools/prospect-check.js; --list prints the class)
tools/streak-check.js checks hot streaks in the rules, the game and the data (node tools/streak-check.js)
tools/camp-check.js  checks the camps against the spec, the grading on the engine, the payouts and the data (node tools/camp-check.js)
tools/logo-check.js  checks the team logos and prints which one each team wears when (node tools/logo-check.js)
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
- **The salary cap** is the real one every season, and the salary floor the
  real share of it: 75%, 85% in 2011-12 and 2012-13, 90% since
  (`salaryFloor`). A team's page lists its salaries for six seasons
  (`capSheet`); the seasons move up with the league's year. A deal pays the
  same every year. Nothing enforces the cap or the floor yet.
- **Prices** climb steeply near 99, and depend on **height** (`BUILDS` in
  `js/economy.js`). Up to 6-5, shooting costs 5 to 12% less, and rebounding,
  hustle, rim protection and shot blocking cost 60 to 120% more. Past 6-8 the
  three gets dearer with every inch (+80% at 7-0) while the mid-range stays
  at the standard price and the inside skills cost 10% less. The six pay for
  the height they'll be in the NBA from the start, so nobody buys a guard's
  skills cheap before he grows. A player who
  hasn't picked a height pays the standard price. `node tools/build-check.js`
  measures what a 50, a 60, a 73, an 85 and a 92 overall cost at every
  height: within 10% of each other. `node tools/economy-sim.js --heights`
  plays the same careers at four heights.
- **Aging** starts at 28: Athletics first,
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
junior year, the summer after it, signing day, February of the senior year,
the freshman season, the 1998 early-entry window,
or the rookie season (the default). Every page follows it.

## Real players

From 1997-98 the league is the real one: every team's real roster (the 15
who played the most for it), and every June the real draft class, real
players only for now (the six join the real drafts later; until then their
own drafts are placeholders). `js/real.js` carries the league from season
to season until the Simulation section plays the games and saves them.

**Ratings come from real stats.** Each season's value is RAPTOR per 100
possessions, regressed by minutes, plus playing time and box-score
production, smoothed with the seasons either side (so one injured or fluky
year doesn't decide it). Seasons are ranked league-wide and mapped onto the
ladder: the best player of a season is 97-98, a quality starter about 85,
a rookie about 73, and 99 stays once in a generation (Jordan 1995-96, Shaq
1999-00, LeBron 2012-13). The 45 ratings take their shape from what the
player did (shooting, passing, rebounding, defense by position, height and
weight).

**Every real player carries hidden potential**: the best he really became
(his top two seasons). With it come his real prime (the ages he was near
it), what he lost a year after it, and his last real season. Those drive
his progression: he grows toward his potential until his prime starts,
holds it through the prime, then declines the way he really did, with a
point or two of luck each season, and retires when he really did.
Draft-and-stash picks stay abroad until they really came over.

**Front offices never see any of that.** They see a scouting report for a
prospect (mostly the average rookie at his real draft slot, a little of
what he was) and a ceiling from his slot, and learn a little more of the
truth every season he plays. So the sim's drafts look like the real ones,
with each front office still picking by its own mode and needs, and nobody
drafts with hindsight. The draft page shows where each player really went.

**Positions** are the ones he really played that season: his own, and a
second one if he had one (the other position he played most, if it was a
real share of his minutes, or NBA.com's listing). Shaq never had one, so
he's always a center. A player starts at one of his positions unless his
team has nobody else for the spot; a center with no second one only ever
plays center.

**Free agents** are whoever has no team. In 1997-98 that's the 105 real
players who were in the league around then and not on one of the 15-man
rosters (hurt, overseas, between teams); after that it's whoever the front
offices didn't sign, until he retires or three seasons go by. The admin can
sign one from a team's page (`#team/lal`, the plus under the last player)
for what he asks: his market value, for two seasons, or one from 33 on. A
team with 15 has to release someone, who becomes a free agent. He plays from
the next two weeks on, so games already played stay as they were, and until
those two weeks are published the signing can be taken back on his card.
Rosters are set once the playoffs start. `node tools/signing-check.js`
checks all that.

**The league office** (`#office`, admins only) is where the offseason
happens. For now it runs a test league: a private copy of the NBA from
1997-98 on that lives in the admin's own browser (IndexedDB), is never
sent to Neon, and can be redone from opening night, from the end of the
last season, or from scratch. While it's on, a yellow bar says so and the
Teams, Scores and player pages show it instead of the real league.

- The season is played two weeks at a time on the real engine, to the
  deadline, to the playoffs or to the end.
- Trades: the front offices look for them during the season, at the draft
  and in the summer. They only ever propose. Nothing happens until the
  admin approves it. The trade machine takes any trade, shows what both
  teams make of it and which rules it breaks. Stars are off limits (91 and
  up, the best man of a team that's trying to win, a kid the scouts see
  becoming a star); the admin can force it anyway.
- The draft: the lottery, then the admin makes the picks with the four
  players that front office would take next to each one, or lets it pick,
  skips ahead to a team, or has them finish it.
- July 1: everyone gets a year older, some retire, deals run out. Every
  team says who it wants back, and the admin can change it. Then ten days
  of free agency, camp cuts to 15, and opening night.

`node tools/office-check.js` takes a league through all of it.

Rebuild the data with `node tools/build-real.js [data folder]` (`--report`
prints the checks without writing). `node tools/real-check.js` checks the
result: famous players, team strength against the real net ratings, the
drafts, careers, retirements, positions and lineups, and the league's shape
every season to 2018-19.

Data: [FiveThirtyEight NBA player advanced metrics](https://github.com/fivethirtyeight/nba-player-advanced-metrics)
(CC BY 4.0, built from Basketball-Reference), and the NBA.com player index
for heights, weights, colleges, countries and draft slots.

**1996-97**, the season before the sim, can be looked at on the team pages
(`#team/chi97`, `#teams/97`): the real records, ratings, rosters, starting
fives and stats, regular season and playoffs. It has no salaries or front
offices. Playoff totals and the top scorers' seasons are exact; the rest
come from per-game figures, so a season total can be off by up to 3.
Plus-minus is worked out from the on-court rating, and shows as a dash for
the ones who played the least, where it isn't known. Games started are
known for everyone. Rebuild it with
`node tools/build-1996.js [data folder]`. Data:
[Basketball-Reference](https://www.basketball-reference.com/leagues/NBA_1997_totals.html) and
[Land of Basketball](https://www.landofbasketball.com/).

## Simulation and LIVES

**Every game is played possession by possession** (`js/game.js`). Each
trip down the floor picks who shoots from how much of the offense runs
through him, where from (rim, paint, mid-range, three) from his shot mix
and his team's identity, then the defense in front of him, fouls, blocks,
steals, turnovers, assists, rebounds, putbacks, the shot clock and the end
of quarters. Coaches play their best nine: the five who fit the positions
best start (each at one he really plays), minutes follow rank, and tired or foul-troubled players sit.

How a rating turns into a rate is fitted on the real NBA, 1997-98 to
2003-04 (`node tools/fit-sim.js` writes `js/sim-model.js`), against that
season's league average, so the same shooter takes more threes in 2016 than
in 1998. `node tools/sim-check.js` plays five whole 1997-98 seasons and
holds them to the real one: points per 100 possessions 105.3 (real 105.0),
2P% .473, 3P% .350, free throws, rebounds, assists, turnovers, steals and
blocks, every player against his own real numbers, team strength against
the real net ratings (r 0.82), home teams winning about 57%, and about 3
overtimes in 100 games. A game takes about 3 ms.

**A season** (`js/season.js`) runs on the real calendar of its era: 82 games
(50 in 1998-99, 66 in 2011-12), division and conference opponents the way
the NBA set them, no three nights running, off on Christmas Eve and the
All-Star break. Then the playoffs: 16 teams, best-of-5 first rounds until
2003, home court 2-2-1-1-1 (2-3-2 in the Finals through 2013).

**The bracket** under the standings (drawn by the old `js/bracket.js`, from `data.bracket(year)`)
is little windows on the site's dark desk: every series with the games each
team won, the champion's road in yellow. Until the playoffs start
it's a preview of who would meet if the season ended today: a team is gray
while it could still miss the playoffs, in color once it's in, and its seed
turns navy once it can't change (`picture()` in `js/season.js`; never too
early, at most a game or two late). 1996-97 has the real 1997 playoffs
(`js/past.js`).

**The admin plays it two weeks at a time** (`#sim`). Play the next two
weeks, look over every score, box score and play-by-play, play any game
again (or the whole two weeks), then publish. Nobody else sees a game until
it is published. Publishing writes the post for Discord (scores, the six's
lines, the top lines of the two weeks; LIVES without their scores) in
messages short enough for Discord to take. It goes out through the bot,
like EGE Football's, so the webhook never sits in this public repo.

**Boosters** work like EGE Football's: a boosted game is played again until
the player has the night his booster asks for, which it gets 80% of the
time; otherwise the game stands as first played. Silver (1.5x) aims for a
regular to slightly above average game, gold (2.0x) slightly above average
to great, holo (2.5x) great to amazing, graded the way game pay grades a
night. In the check, holo lands its band 83% of the time (12% unboosted).

**LIVES**: each of the six gets 5 a season, assigned the moment the
schedule comes out, one in each fifth of the season, at least 8 games
apart. A LIVE's score is held back from the publish and the scores page
until the admin starts it (`#live/<game>`); then everyone watching sees it
from tip-off together. The clock runs twice as fast as a real one (a
quarter in about 7 minutes), with a short break between quarters and a
longer one at the half: about 30 minutes a game.

**The six aren't on NBA rosters yet**, so the sim plays the real league,
and boosters, the six's play-by-play and LIVES are tested on stand-ins
(any real player on `#sim`). They switch on for real when the six join the
drafts.

**Every game has play-by-play without storing it.** A game is decided by its
seed (season, game, take), the rosters of those two weeks (the season's
opening ones plus the admin's signings so far) and the engine version, so a box score and play-by-play are played again exactly when
someone opens a game, and checked against the published score. Stored, a
game's play-by-play is about 500 plays (16 KB); all 1,300 games a season for
20 years would be over 400 MB, most of the free database. So only the six's
games keep theirs in the database; the rest keep the score, box lines and
take. The engine is version 2: a player who fouls out now leaves the floor
at once. Change `js/game.js` only between seasons, and bump `VERSION` when you
do: the game page says so if a replay no longer matches.

Every player's and every team's totals (points and possessions, its own and
its opponents') are kept as the games are played, regular season and
playoffs apart: the team pages' stats and ratings (points per 100
possessions). A LIVE nobody has watched yet is left out of them. Before the
first game the standings are in last season's order: the real 1996-97 finish
for 1997-98 (`js/franchises.js`), the sim's own after that.

The schedule is worked out again in every browser, so it must come out the
same in all of them: shuffle with `shuffle()` in `js/season.js`, never with
a sort by random numbers.

`node tools/season-check.js` checks the schedules of every era, that two
weeks at a time plays the same as a whole season, that a re-roll changes
only its game, the playoffs, boosters and LIVES.

## High school and Rep

**The six picked their own schools** (`js/schools.js`): Paxon at Rainier
Beach in Seattle, Isaac at Bloomington in Illinois, Cooper at Santa Monica
(Samohi), Jaykeb at Willits in California, Sam at Morgan Park in Chicago, and
Andrew at Mount Zion in Durham, North Carolina, Tracy McGrady's school. One who
hasn't picked goes on `undecided`: no city, no state and opponents TBD. Their
hometowns and heights are in `js/sample-data.js` (`from`, `height` in inches,
null while undecided). `height` is how tall they are in the NBA. They're still
growing before that: `grows` is their height as a junior, as a senior and in
1997-98, and the site shows the one for the season it's in (`heightAt` in
`js/data.js`).

A program is a level of competition (`js/highschool.js`):
a national power, a state power, a big-school program, an average program
or a small school. Each sets how good the team around you is, how good the
teams you play are, and how many scouts see you. For now all six play at a
big-school program, so nobody's Rep gains or loses from the size of the
school they picked.

**High-school games** are played by the same engine at high-school level
(`LEVELS.hs` in `js/game.js`), by the mid-90s rules: 8-minute quarters,
4-minute overtime, no shot clock, out on the fifth foul, and the one-and-one from the
seventh team foul of a half. A team scores about 54, shoots 42% (32% from
three) and turns it over 14 times. Those are estimates from typical 1990s
varsity box scores, since no national numbers exist. Until the admin sims
real ones, each of the six plays a sample season at a big-school program,
which is what his game log, his averages and his Rep show.

**Rep** (1 to 100) is what college recruiters think of you, and it's only
shown to you, on your dashboard and your Career tab (`#ratings/rep`
explains it). Your junior year sets the base:
- your numbers (game score per 32 minutes), read against the competition
  and your teammates;
- the scouts' eye (your overall), half and half;
- your program (+8 at a national power down to -8 at a small school, whose
  numbers recruiters only half believe);
- winning, a little.

The result lands on a recruiting ladder: about 30 for an ordinary varsity
starter, 70 for about No. 150 in the country (the Nike All-American Camp's
line), 100 for a LeBron. After that, every game pulls it 4% of the way
toward what that game showed. Getting better raises it too, because the
eye sees your new overall. College offers follow it: the blue bloods want
80+, and a ★ program will take a 30 from nearby.

High-school game grades (and so XP and cash) are measured on these games.
A tougher schedule grades a little lower and pays a little less, and a
small school's a little higher: the price of being seen.
`node tools/hs-check.js` checks the games, Rep, offers and grades, and that
the NBA plays exactly as before. The summer after the junior year is camp
season (below).

## The class of 1997

The six finish high school in the spring of 1997, so they're ranked in the
real class of 1997 (`#rankings`): in the nation, in their state and at their
position. Places are public; Rep stays private.

- **Where the list comes from.** 247Sports has a page for 1997 with nobody
  on it, the RSCI consensus starts with 1998, and the Hoop Scoop's final top
  100 is behind a subscription. So `js/class-1997.js` holds 111 real players
  with what they won that season (McDonald's, Parade, USA Today, the national
  and state player of the year awards, the Nike Hoop Summit, Sports
  Illustrated's preseason top 25) and who signed them, and `js/prospects.js`
  (`SCORE`) puts them in order. The 42 with a national honor are ranked 1 to
  42. The rest are placed by state awards and how big a program signed them,
  so theirs are estimates ("about No. 60"), spread out down to No. 400.
- **Stars are estimates for everyone**: nobody gave them out in 1997. The
  top 25 are five-star, the top 100 four, the top 300 three.
- **How the six rank.** Everyone has a grade on the Rep scale (`CURVE`:
  No. 10 is 88, No. 50 is 80, No. 150 is 70). A player's grade is his Rep
  before the state bonus, and a higher grade ranks higher. Past the list a
  rank is an estimate from the curve and the state's share of the 1996
  population.
- **The state bonus.** Being near the top of your state pays extra Rep: up
  to +8 for No. 1, less for each place below, down to the top 15 in
  California, 7 in Illinois, 6 in North Carolina or 5 in Washington. It
  counts less near 100 like every bonus, and it isn't part of the grade, so
  it can't push you up the ranking that pays it. It does count for the Nike
  invitation and for college offers. No high school picked means no state
  rank and no bonus.
- **Rep is worked out for all six together** (`repAll` in `js/data.js`),
  because one of them can be the player another has to pass.

A real list can replace ours: put the order in `js/class-1997.js` and
rank by it in `js/prospects.js`. `node tools/prospect-check.js` checks it.

## Summer camps

After the junior year each of the six picks one summer training camp
(`js/camps.js`, `#camps`). Sign-ups open the day after the junior state
finals (March 17, 1996) and close the day before the camp. The dates and
places are the real 1996 ones.

| Camp | When, where | Games | XP | Rep | Streaks | Offers |
| --- | --- | --- | --- | --- | --- | --- |
| Nike All-American (70 Rep, invite only) | Jul 7-11, Indianapolis | 8 | 3/5: 120-480 by play | 5/5: -5 to +15, about +5 | 2/5 | 3 dominant, 2 standout, 1 solid |
| Adidas ABCD | Jul 7-11, Hackensack, N.J. | 8 | 3/5: 120-480 by play | 4/5: -5 to +15, about +4 | 3/5 | 2 dominant, 1 standout |
| Five-Star | Jul 14-20, Honesdale, Pa. | 6 | 5/5: 500 flat | 2/5: +2 flat | 3: flaming, hot, hot | a dominant week, 1 in 3 times |
| University | Jul 21-24, a D-I campus | 4 | 3/5: 300 flat | 3/5: 0 to +8, about +3 | 3/5 | 1 guaranteed (see below) |
| Regional Skills | Jul 22-26, near home | 4 | 5/5: 500 flat | 1/5: +1 flat | 5: blazing, 2 flaming, 2 hot | none |

- **The week is real games.** You play the camp's games on made-up camp
  teams drawn from its field (the Nike field is about a 62 overall, the
  Regional one 46), by high-school rules with even minutes. Your game
  score per 32 minutes is read against what a camper of your overall
  should put up there (measured on the engine), so a week is graded on
  how you played, not how good you are: dominant (about 1 in 10), standout
  (2 in 10), solid (4 in 10), quiet (2 in 10), rough (1 in 10).
- **The grade drives the pay** at Nike and ABCD (XP, Rep and the odds of a
  blazing streak) and at University (its offer). Five-Star and the Regional
  camp pay the same whatever happens. A Rep gain shrinks near the top of
  the ladder and never passes 100; a loss counts in full.
- **Offers** come from the programs that watched, on your Rep after the
  camp plus a reach (a big camp shows you to schools a notch above your
  Rep). The University camp always offers a solid D-I program (prestige 2
  or 3, near home if it can); a standout week makes it a prestige-4
  program and adds one more; a dominant week gets Duke or Kentucky. Camp
  offers stay on your recruiting list for good.
- **Your ratings on the day you sign up** are the ones that play, so
  points bought before signing up count at the camp.
- **The sample.** Until the six sign up themselves, each has a sample pick
  (Stogsdill Five-Star, Stewart Nike (ABCD below 70 Rep), Parr and Vitel ABCD, Clark University,
  Hatch Regional) that counts for Rep and offers but pays no XP or streaks.
  The `hs-camp` preview (August 5, 1996) shows the summer after the camps.

`node tools/camp-check.js` checks the camps against the spec, measures the
grading on the engine, works out the average pay of each camp and checks
the data layer (`--fit` measures the grading again).

## Hot streaks

A hot streak (`js/streaks.js`) is a short boost to one skill: light it and,
from your next game, that skill's ratings go up for a set number of games,
then back. Three tiers:

| Tier | Boost | Games |
| --- | --- | --- |
| Hot | +5 | 6 (the spec's example) |
| Flaming | +8 | 8 |
| Blazing (blue fire) | +12 | 10 |

- **A skill is the ratings that make it**, raised together (three-point
  shooting: Three-point, Spot-up and Off-screen), because one rating on its
  own barely changes a game. Nine skills: three-point shooting, finishing
  at the rim, post scoring, free throws, playmaking, ball handling,
  rebounding, rim protection and lockdown defense. Athletics stay out
  (training only), and so do Pass vision and the mid-range ratings, which
  would do nothing or hurt in the sim.
- **Two can burn at once**, never two of the same skill, and a streak ends
  with the season (the page warns you before you light one late).
- **The overall doesn't move**, so a streak shows up as better game grades
  (more XP) and better numbers for Rep. Your ratings show the boost while it
  burns, and flames mark the games on the schedule and the game log.
- **In a game** the boost rides on top of the level's ratings (`heat()` in
  `js/game.js`), so the high-school shift's 99 cap doesn't swallow it.
  Covered games are played again from their own seeds with the boost; the
  rest stay exactly as they were.
- **For now they count in high-school games only.** College and NBA games
  will use them once the six play in the sim.
- **Where they come from:** the summer training camps, by each camp's Hot
  Streaks score out of five: that many streaks, in skills your position
  uses. Five-Star and the Regional camp always hand out the same tiers;
  at the other three a better week means better odds of the big ones.
  Nobody has any before the camps (the sample sets are gone).

On average a streak lifts a game's grade by about 0.06 (hot), 0.08 (flaming)
and 0.12 (blazing): over the whole streak, close to what a silver, gold or
holo booster adds to one game. Its own number moves a lot more: a blazing free-throw streak is
about +9 FT%. `node tools/streak-check.js` checks the rules, measures every
skill and tier in the engine against the table the help page shows, and
plays a sample senior year with streaks lit.

## Accounts and saves (Neon)

The site is live on **Neon** (project `summer-frost-55284735`, branch `production`):

- **Logins** are Neon Auth (Better Auth). You pick yourself and type a password
  (8+ characters). The first time you save one, an email with a link goes to you,
  and the password works once that link is opened, so nobody can take your player.
  - The six's emails are in `private.player_emails`, which the site can't read, and
    never in this repo (it's public). The browser only talks to a small server, the
    Neon Function in `neon/functions/login`, which looks the email up, signs up or in
    with Neon Auth and hands back the session token `js/neon.js` keeps.
  - The link ends on the site with a one-time key (`?player=hatch&key=...`). Only the
    newest link counts, for a day. One email a minute, ten a day; 20 wrong passwords
    lock a player for 15 minutes. The rules are the `private.login_*` functions at
    the end of `neon/schema.sql`.
  - Forgotten password: the admin frees the player (`ege_release`; his save stays) and
    he saves a new one by email.
  - `#me`, `#shop` and `#camps` show the login (`js/pages/login.js`) until you log in.
- **Saves**: each player's XP, cash, purchases, boosters, sponsors, cards, streaks
  and camps are one row in `saves`, read by everyone and written only by that
  player, through the `save_player` function (it checks who you are and refuses
  a save made from a stale copy). If a save fails, the bell opens and says why.
- **The sim**: each published season is a row in `league_state` (`sim:1999`, with the
  free agents the admin signed), read by everyone; the two weeks waiting on the admin are `sim-preview`, which only
  admins can read. Only admins (`players.is_admin`, Sam to start) see `#sim` and
  can save the league. A LIVE page checks every 15 seconds for the admin's start.
- Rows are cached in the browser with their version, so a visit only downloads
  what changed (the free plan has 5 GB a month of egress).

**The blank slate**: live, every player starts with all 45 ratings at 25 (in
every season, so the past is blank too) and 5,000 XP, enough to buy up to about a
50 overall (`node tools/blank-slate.js`: 4,170 to 4,830 spent well, by position),
$1,500 cash, and no boosters, cards or streaks. The site starts on the junior year
of high school.

**The admin portal** (`#admin`, admins only): edit any player's XP,
cash, Rep (an adjustment added on top of what the games earn), boosters and all 45
ratings; give everyone XP or cash; reset a player or everyone to the blank slate;
free a forgotten login (his Neon Auth user is deleted, his save stays); set the
site's date for everyone (`league_state` 'settings'; the timeline switcher is
locked for everyone else); and open the sim (`#sim`). Saves for other players go
through `admin_save_player`, which checks `players.is_admin`.

**Publishing weeks** (`#admin`, THIS_WEEK): the league's date sits on a Monday
(`league_state` 'settings' `{ date }`; it started at Nov 20, 1995, the week the
junior season opens). In high school each of the six plays one game a week. "Play
the week" plays the six's games with the ratings they have right then (and any hot
streak they've lit). Nobody else sees them while you look them over and re-roll any
game (↻) or all of them. "Publish the week" keeps the results for good
(`league_state` 'hs:<year>'), pays each player his game's XP and cash (noted in his
history), posts the week to Discord and moves the date to the next Monday. "Jump to"
moves the date anywhere, and weeks of games on the way are played and published
without a post. **Take back the last week** reverses a publish: the games come off the site, the pay
comes back off each player, the date goes back to that week's Monday, and the games
wait on the admin again (re-roll any, publish again for a new Discord post). It can
be done again and again, a week at a time. On `#sim`, **Take back the last two
weeks** does the same for the NBA (the last 4 publishes a season; the season's state
before each is kept in the admin-only 'sim-preview' row). Any post on `#admin` can
be posted to Discord again. College and NBA weeks for the six aren't built yet. The NBA league
itself still plays two weeks at a time on `#sim`.

**Discord** (`#admin`, DISCORD): paste a channel webhook (channel settings ›
Integrations › Webhooks). It's kept in `league_state` 'discord', which only admins
can read. Publishing a week on `#admin` or `#sim` sends the post straight from your
browser, and the last 40 posts are kept with whether they went out, so one that
didn't can be sent again.

**Setting it up** (once):

1. Run `neon/schema.sql` in the Neon SQL editor on the `production` branch.
2. Put the six's emails in, there and nowhere else:
   `insert into private.player_emails (player_id, email) values ('hatch', '...'), ...;`
3. Deploy the login server: `neon functions deploy login --src neon/functions/login/index.mjs`,
   and put its URL in `js/config.js` (`neonLoginUrl`). It needs no settings.
4. Add the site's address (`https://stogz.github.io`) under Neon Auth > Settings >
   trusted domains, and name the application EGE '99 (it's in the emails).

Neon's own sender can only send links worded as a password reset, and only a few at
a time. To send "verify your email" from an address of your own: Settings > Better
Auth > Custom SMTP provider (Gmail works, with an app password), set verification to
links, then deploy the function again with `--config-var EMAIL=verify`.

**Sample mode**: add `?demo` to the address to use the old sample data in this
browser only (`?live` switches back). The site also falls back to it, with a note
on the login page, if Neon can't be reached. `EGE.data.resetDemo()` in the
browser's console clears it. The tools in `tools/` always run in sample mode.

**Still to do**: purchases are worked out in the browser and the whole save is
sent, so the server checks *who* saves but not *what* they bought. Each function in
`js/data.js` names the Postgres function (RPC) that should take over, so XP and
cash can't be edited by hand.

Unknowns (teams, positions, jerseys, a height or a school nobody has picked
yet) stay **TBD**.
