/* ==========================================================================
   EGE '99: the one-colour pixel icons, inlined so they take the text
   colour. Generated from icons/*.svg (12 x 12 grid). Keep them at 12, 24,
   36 or 48 px.  EGE.icon('bell')  EGE.icon('xp', 12)
   The four tab icons (tab-home, tab-cards, tab-league, tab-me) have more in
   them, so they're on a 15 x 15 grid: 30 px.  EGE.icon('tab-home', 30)
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  var PATHS = {
    "back": "M7 1h2v1h-2zM6 2h3v1h-3zM5 3h3v1h-3zM4 4h3v1h-3zM3 5h3v1h-3zM3 6h3v1h-3zM4 7h3v1h-3zM5 8h3v1h-3zM6 9h3v1h-3zM7 10h2v1h-2z",
    "camp": "M5 1h2v1h-2zM5 2h2v1h-2zM4 3h4v1h-4zM4 4h4v1h-4zM3 5h6v1h-6zM3 6h6v1h-6zM2 7h8v1h-8zM2 8h3v1h-3zM7 8h3v1h-3zM1 9h4v1h-4zM7 9h4v1h-4zM0 10h5v1h-5zM7 10h5v1h-5z",
    "cash": "M5 1h2v1h-2zM2 2h8v1h-8zM1 3h2v1h-2zM5 3h2v1h-2zM9 3h2v1h-2zM1 4h2v1h-2zM5 4h2v1h-2zM2 5h7v1h-7zM4 6h7v1h-7zM5 7h2v1h-2zM9 7h2v1h-2zM1 8h2v1h-2zM5 8h2v1h-2zM9 8h2v1h-2zM2 9h8v1h-8zM5 10h2v1h-2z",
    "bell": "M5 0h2v1h-2zM4 1h4v1h-4zM3 2h6v1h-6zM2 3h8v1h-8zM2 4h8v1h-8zM2 5h8v1h-8zM2 6h8v1h-8zM1 7h10v1h-10zM0 8h12v1h-12zM4 10h4v1h-4zM5 11h2v1h-2z",
    "booster": "M6 0h4v1h-4zM5 1h4v1h-4zM4 2h4v1h-4zM3 3h4v1h-4zM2 4h9v1h-9zM1 5h9v1h-9zM6 6h4v1h-4zM5 7h4v1h-4zM4 8h3v1h-3zM3 9h2v1h-2zM2 10h1v1h-1z",
    "cards": "M5 0h6v1h-6zM5 1h1v1h-1zM10 1h1v1h-1zM1 2h7v1h-7zM10 2h1v1h-1zM1 3h7v1h-7zM10 3h1v1h-1zM1 4h7v1h-7zM10 4h1v1h-1zM1 5h7v1h-7zM10 5h1v1h-1zM1 6h7v1h-7zM10 6h1v1h-1zM1 7h7v1h-7zM10 7h1v1h-1zM1 8h7v1h-7zM9 8h2v1h-2zM1 9h7v1h-7zM1 10h7v1h-7z",
    "defense": "M5 0h2v1h-2zM3 1h6v1h-6zM1 2h10v1h-10zM1 3h4v1h-4zM7 3h4v1h-4zM1 4h3v1h-3zM8 4h3v1h-3zM1 5h4v1h-4zM7 5h4v1h-4zM1 6h4v1h-4zM7 6h4v1h-4zM1 7h10v1h-10zM2 8h8v1h-8zM3 9h6v1h-6zM4 10h4v1h-4zM5 11h2v1h-2z",
    "finishing": "M0 0h12v1h-12zM0 1h1v1h-1zM11 1h1v1h-1zM0 2h1v1h-1zM3 2h6v1h-6zM11 2h1v1h-1zM0 3h1v1h-1zM3 3h1v1h-1zM8 3h1v1h-1zM11 3h1v1h-1zM0 4h1v1h-1zM3 4h1v1h-1zM8 4h1v1h-1zM11 4h1v1h-1zM0 5h12v1h-12zM2 6h8v1h-8zM2 7h1v1h-1zM4 7h1v1h-1zM7 7h1v1h-1zM9 7h1v1h-1zM3 8h1v1h-1zM5 8h2v1h-2zM8 8h1v1h-1zM3 9h1v1h-1zM5 9h2v1h-2zM8 9h1v1h-1zM4 10h1v1h-1zM7 10h1v1h-1zM4 11h4v1h-4z",
    "close": "M1 1h2v1h-2zM9 1h2v1h-2zM1 2h3v1h-3zM8 2h3v1h-3zM2 3h3v1h-3zM7 3h3v1h-3zM3 4h6v1h-6zM4 5h4v1h-4zM4 6h4v1h-4zM3 7h6v1h-6zM2 8h3v1h-3zM7 8h3v1h-3zM1 9h3v1h-3zM8 9h3v1h-3zM1 10h2v1h-2zM9 10h2v1h-2z",
    "contract": "M1 0h8v1h-8zM1 1h1v1h-1zM8 1h2v1h-2zM1 2h1v1h-1zM3 2h4v1h-4zM8 2h3v1h-3zM1 3h1v1h-1zM10 3h1v1h-1zM1 4h1v1h-1zM3 4h6v1h-6zM10 4h1v1h-1zM1 5h1v1h-1zM10 5h1v1h-1zM1 6h1v1h-1zM3 6h6v1h-6zM10 6h1v1h-1zM1 7h1v1h-1zM10 7h1v1h-1zM1 8h1v1h-1zM5 8h2v1h-2zM8 8h1v1h-1zM10 8h1v1h-1zM1 9h1v1h-1zM3 9h2v1h-2zM7 9h1v1h-1zM10 9h1v1h-1zM1 10h1v1h-1zM10 10h1v1h-1zM1 11h10v1h-10z",
    "hot-streak": "M5 0h1v1h-1zM5 1h2v1h-2zM4 2h3v1h-3zM4 3h4v1h-4zM3 4h5v1h-5zM9 4h1v1h-1zM3 5h7v1h-7zM2 6h9v1h-9zM1 7h4v1h-4zM6 7h5v1h-5zM1 8h3v1h-3zM7 8h4v1h-4zM1 9h3v1h-3zM7 9h4v1h-4zM2 10h3v1h-3zM6 10h4v1h-4zM3 11h6v1h-6z",
    "injury": "M4 1h4v1h-4zM4 2h4v1h-4zM4 3h4v1h-4zM0 4h12v1h-12zM0 5h12v1h-12zM0 6h12v1h-12zM0 7h12v1h-12zM4 8h4v1h-4zM4 9h4v1h-4zM4 10h4v1h-4z",
    "iq": "M4 0h4v1h-4zM2 1h2v1h-2zM8 1h2v1h-2zM1 2h1v1h-1zM10 2h1v1h-1zM1 3h1v1h-1zM4 3h1v1h-1zM7 3h1v1h-1zM10 3h1v1h-1zM1 4h1v1h-1zM4 4h4v1h-4zM10 4h1v1h-1zM1 5h1v1h-1zM5 5h2v1h-2zM10 5h1v1h-1zM2 6h1v1h-1zM5 6h2v1h-2zM9 6h1v1h-1zM3 7h1v1h-1zM5 7h2v1h-2zM8 7h1v1h-1zM3 8h6v1h-6zM3 10h6v1h-6zM4 11h4v1h-4z",
    "jersey": "M1 1h3v1h-3zM8 1h3v1h-3zM1 2h3v1h-3zM8 2h3v1h-3zM2 3h2v1h-2zM8 3h2v1h-2zM2 4h3v1h-3zM7 4h3v1h-3zM2 5h8v1h-8zM1 6h4v1h-4zM7 6h4v1h-4zM1 7h3v1h-3zM7 7h4v1h-4zM1 8h4v1h-4zM7 8h4v1h-4zM1 9h4v1h-4zM7 9h4v1h-4zM1 10h3v1h-3zM8 10h3v1h-3zM1 11h10v1h-10z",
    "league": "M2 0h8v1h-8zM0 1h2v1h-2zM3 1h6v1h-6zM10 1h2v1h-2zM0 2h1v1h-1zM3 2h6v1h-6zM11 2h1v1h-1zM0 3h2v1h-2zM3 3h6v1h-6zM10 3h2v1h-2zM3 4h6v1h-6zM4 5h4v1h-4zM5 6h2v1h-2zM5 7h2v1h-2zM4 8h4v1h-4zM3 9h6v1h-6zM3 10h6v1h-6z",
    "log-in": "M6 0h6v1h-6zM11 1h1v1h-1zM4 2h1v1h-1zM11 2h1v1h-1zM4 3h2v1h-2zM11 3h1v1h-1zM0 4h7v1h-7zM11 4h1v1h-1zM0 5h8v1h-8zM11 5h1v1h-1zM0 6h7v1h-7zM11 6h1v1h-1zM4 7h2v1h-2zM11 7h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM11 9h1v1h-1zM6 10h6v1h-6z",
    "log-out": "M0 0h6v1h-6zM0 1h1v1h-1zM0 2h1v1h-1zM8 2h1v1h-1zM0 3h1v1h-1zM8 3h2v1h-2zM0 4h1v1h-1zM3 4h8v1h-8zM0 5h1v1h-1zM3 5h9v1h-9zM0 6h1v1h-1zM3 6h8v1h-8zM0 7h1v1h-1zM8 7h2v1h-2zM0 8h1v1h-1zM8 8h1v1h-1zM0 9h1v1h-1zM0 10h6v1h-6z",
    "media": "M0 0h11v1h-11zM0 1h1v1h-1zM10 1h2v1h-2zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h3v1h-3zM10 2h2v1h-2zM0 3h1v1h-1zM2 3h3v1h-3zM10 3h2v1h-2zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h3v1h-3zM10 4h2v1h-2zM0 5h1v1h-1zM10 5h2v1h-2zM0 6h1v1h-1zM2 6h7v1h-7zM10 6h2v1h-2zM0 7h1v1h-1zM10 7h2v1h-2zM0 8h1v1h-1zM2 8h7v1h-7zM10 8h2v1h-2zM0 9h1v1h-1zM10 9h2v1h-2zM0 10h12v1h-12z",
    "moon": "M4 0h4v1h-4zM2 1h4v1h-4zM1 2h4v1h-4zM1 3h3v1h-3zM0 4h4v1h-4zM0 5h4v1h-4zM0 6h4v1h-4zM0 7h5v1h-5zM11 7h1v1h-1zM1 8h4v1h-4zM10 8h2v1h-2zM1 9h10v1h-10zM2 10h8v1h-8zM4 11h4v1h-4z",
    "players": "M4 0h4v1h-4zM3 1h6v1h-6zM3 2h6v1h-6zM3 3h6v1h-6zM4 4h4v1h-4zM1 6h10v1h-10zM0 7h12v1h-12zM0 8h12v1h-12zM0 9h12v1h-12zM0 10h12v1h-12z",
    "range": "M2 0h8v1h-8zM1 1h1v1h-1zM10 1h1v1h-1zM0 2h1v1h-1zM11 2h1v1h-1zM0 3h1v1h-1zM4 3h4v1h-4zM11 3h1v1h-1zM0 4h1v1h-1zM3 4h1v1h-1zM8 4h1v1h-1zM11 4h1v1h-1zM0 5h1v1h-1zM2 5h1v1h-1zM9 5h1v1h-1zM11 5h1v1h-1zM0 6h1v1h-1zM2 6h1v1h-1zM5 6h2v1h-2zM9 6h1v1h-1zM11 6h1v1h-1zM0 7h1v1h-1zM2 7h1v1h-1zM5 7h2v1h-2zM9 7h1v1h-1zM11 7h1v1h-1zM0 8h1v1h-1zM2 8h1v1h-1zM9 8h1v1h-1zM11 8h1v1h-1zM0 10h12v1h-12zM0 11h12v1h-12z",
    "rebounding": "M5 0h2v1h-2zM4 1h4v1h-4zM3 2h6v1h-6zM5 3h2v1h-2zM5 4h2v1h-2zM3 6h6v1h-6zM2 7h2v1h-2zM5 7h2v1h-2zM8 7h2v1h-2zM1 8h2v1h-2zM5 8h2v1h-2zM9 8h2v1h-2zM1 9h10v1h-10zM2 10h2v1h-2zM5 10h2v1h-2zM8 10h2v1h-2zM3 11h6v1h-6z",
    "risk-roll": "M1 1h10v1h-10zM0 2h12v1h-12zM0 3h2v1h-2zM4 3h4v1h-4zM10 3h2v1h-2zM0 4h2v1h-2zM4 4h4v1h-4zM10 4h2v1h-2zM0 5h5v1h-5zM7 5h5v1h-5zM0 6h5v1h-5zM7 6h5v1h-5zM0 7h2v1h-2zM4 7h4v1h-4zM10 7h2v1h-2zM0 8h2v1h-2zM4 8h4v1h-4zM10 8h2v1h-2zM0 9h12v1h-12zM1 10h10v1h-10z",
    "schedule": "M2 0h2v1h-2zM8 0h2v1h-2zM0 1h12v1h-12zM0 2h12v1h-12zM0 3h1v1h-1zM11 3h1v1h-1zM0 4h1v1h-1zM2 4h2v1h-2zM5 4h2v1h-2zM8 4h2v1h-2zM11 4h1v1h-1zM0 5h1v1h-1zM11 5h1v1h-1zM0 6h1v1h-1zM2 6h2v1h-2zM5 6h2v1h-2zM8 6h2v1h-2zM11 6h1v1h-1zM0 7h1v1h-1zM11 7h1v1h-1zM0 8h1v1h-1zM2 8h2v1h-2zM5 8h2v1h-2zM11 8h1v1h-1zM0 9h1v1h-1zM11 9h1v1h-1zM0 10h12v1h-12z",
    "search": "M2 0h4v1h-4zM1 1h6v1h-6zM0 2h2v1h-2zM6 2h2v1h-2zM0 3h2v1h-2zM6 3h2v1h-2zM0 4h2v1h-2zM6 4h2v1h-2zM0 5h2v1h-2zM6 5h2v1h-2zM1 6h6v1h-6zM2 7h4v1h-4zM7 7h2v1h-2zM7 8h3v1h-3zM8 9h3v1h-3zM9 10h3v1h-3zM10 11h2v1h-2z",
    "share": "M6 0h6v1h-6zM6 1h6v1h-6zM0 2h4v1h-4zM8 2h4v1h-4zM0 3h4v1h-4zM7 3h5v1h-5zM0 4h2v1h-2zM6 4h3v1h-3zM10 4h2v1h-2zM0 5h2v1h-2zM5 5h3v1h-3zM10 5h2v1h-2zM0 6h2v1h-2zM4 6h3v1h-3zM0 7h2v1h-2zM4 7h2v1h-2zM0 8h2v1h-2zM8 8h2v1h-2zM0 9h2v1h-2zM8 9h2v1h-2zM0 10h10v1h-10zM0 11h10v1h-10z",
    "shooting": "M4 0h4v1h-4zM2 1h2v1h-2zM8 1h2v1h-2zM1 2h1v1h-1zM10 2h1v1h-1zM1 3h1v1h-1zM5 3h2v1h-2zM10 3h1v1h-1zM0 4h1v1h-1zM4 4h4v1h-4zM11 4h1v1h-1zM0 5h1v1h-1zM3 5h6v1h-6zM11 5h1v1h-1zM0 6h1v1h-1zM3 6h6v1h-6zM11 6h1v1h-1zM0 7h1v1h-1zM4 7h4v1h-4zM11 7h1v1h-1zM1 8h1v1h-1zM5 8h2v1h-2zM10 8h1v1h-1zM1 9h1v1h-1zM10 9h1v1h-1zM2 10h2v1h-2zM8 10h2v1h-2zM4 11h4v1h-4z",
    "shop": "M4 0h4v1h-4zM3 1h1v1h-1zM8 1h1v1h-1zM3 2h1v1h-1zM8 2h1v1h-1zM1 3h10v1h-10zM1 4h10v1h-10zM1 5h10v1h-10zM1 6h10v1h-10zM1 7h10v1h-10zM1 8h10v1h-10zM1 9h10v1h-10zM1 10h10v1h-10z",
    "show-password": "M4 2h4v1h-4zM2 3h2v1h-2zM8 3h2v1h-2zM1 4h1v1h-1zM5 4h2v1h-2zM10 4h1v1h-1zM0 5h1v1h-1zM4 5h4v1h-4zM11 5h1v1h-1zM0 6h1v1h-1zM4 6h4v1h-4zM11 6h1v1h-1zM1 7h1v1h-1zM5 7h2v1h-2zM10 7h1v1h-1zM2 8h2v1h-2zM8 8h2v1h-2zM4 9h4v1h-4z",
    "stats": "M8 1h3v1h-3zM8 2h3v1h-3zM8 3h3v1h-3zM4 4h3v1h-3zM8 4h3v1h-3zM4 5h3v1h-3zM8 5h3v1h-3zM4 6h3v1h-3zM8 6h3v1h-3zM0 7h3v1h-3zM4 7h3v1h-3zM8 7h3v1h-3zM0 8h3v1h-3zM4 8h3v1h-3zM8 8h3v1h-3zM0 9h3v1h-3zM4 9h3v1h-3zM8 9h3v1h-3zM0 10h3v1h-3zM4 10h3v1h-3zM8 10h3v1h-3z",
    "sun": "M5 0h2v1h-2zM1 1h1v1h-1zM10 1h1v1h-1zM4 2h4v1h-4zM3 3h6v1h-6zM2 4h8v1h-8zM0 5h1v1h-1zM2 5h8v1h-8zM11 5h1v1h-1zM0 6h1v1h-1zM2 6h8v1h-8zM11 6h1v1h-1zM2 7h8v1h-8zM3 8h6v1h-6zM4 9h4v1h-4zM1 10h1v1h-1zM10 10h1v1h-1zM5 11h2v1h-2z",
    "teams": "M1 1h3v1h-3zM8 1h3v1h-3zM1 2h3v1h-3zM8 2h3v1h-3zM1 3h3v1h-3zM8 3h3v1h-3zM0 5h5v1h-5zM7 5h5v1h-5zM0 6h5v1h-5zM7 6h5v1h-5zM0 7h5v1h-5zM7 7h5v1h-5zM0 8h5v1h-5zM7 8h5v1h-5zM0 9h5v1h-5zM7 9h5v1h-5z",
    "training": "M1 3h2v1h-2zM9 3h2v1h-2zM0 4h3v1h-3zM9 4h3v1h-3zM0 5h12v1h-12zM0 6h12v1h-12zM0 7h3v1h-3zM9 7h3v1h-3zM1 8h2v1h-2zM9 8h2v1h-2z",
    "xp": "M0 2h12v1h-12zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM10 3h2v1h-2zM0 4h2v1h-2zM3 4h1v1h-1zM5 4h2v1h-2zM8 4h2v1h-2zM11 4h1v1h-1zM0 5h3v1h-3zM4 5h3v1h-3zM8 5h2v1h-2zM11 5h1v1h-1zM0 6h3v1h-3zM4 6h3v1h-3zM10 6h2v1h-2zM0 7h2v1h-2zM3 7h1v1h-1zM5 7h2v1h-2zM8 7h4v1h-4zM0 8h1v1h-1zM2 8h3v1h-3zM6 8h1v1h-1zM8 8h4v1h-4zM0 9h12v1h-12z"
  };

  var TABS = {
    "tab-home": "M7 0h1v1h-1zM6 1h3v1h-3zM5 2h5v1h-5zM4 3h7v1h-7zM3 4h9v1h-9zM2 5h11v1h-11zM1 6h13v1h-13zM0 7h15v1h-15zM2 8h11v1h-11zM2 9h11v1h-11zM2 10h4v1h-4zM9 10h4v1h-4zM2 11h4v1h-4zM9 11h4v1h-4zM2 12h4v1h-4zM9 12h4v1h-4zM2 13h4v1h-4zM9 13h4v1h-4zM2 14h4v1h-4zM9 14h4v1h-4z",
    "tab-cards": "M6 0h7v1h-7zM5 1h9v1h-9zM5 2h9v1h-9zM5 3h9v1h-9zM10 4h4v1h-4zM2 5h7v1h-7zM11 5h3v1h-3zM1 6h9v1h-9zM11 6h3v1h-3zM1 7h9v1h-9zM11 7h3v1h-3zM1 8h9v1h-9zM11 8h3v1h-3zM1 9h9v1h-9zM11 9h3v1h-3zM1 10h9v1h-9zM11 10h2v1h-2zM1 11h9v1h-9zM1 12h9v1h-9zM1 13h9v1h-9zM2 14h7v1h-7z",
    "tab-league": "M5 0h2v1h-2zM8 0h2v1h-2zM3 1h4v1h-4zM8 1h4v1h-4zM2 2h5v1h-5zM8 2h5v1h-5zM1 3h1v1h-1zM3 3h4v1h-4zM8 3h4v1h-4zM13 3h1v1h-1zM1 4h2v1h-2zM4 4h3v1h-3zM8 4h3v1h-3zM12 4h2v1h-2zM0 5h3v1h-3zM4 5h3v1h-3zM8 5h3v1h-3zM12 5h3v1h-3zM0 6h4v1h-4zM5 6h2v1h-2zM8 6h2v1h-2zM11 6h4v1h-4zM0 8h4v1h-4zM5 8h2v1h-2zM8 8h2v1h-2zM11 8h4v1h-4zM0 9h3v1h-3zM4 9h3v1h-3zM8 9h3v1h-3zM12 9h3v1h-3zM1 10h2v1h-2zM4 10h3v1h-3zM8 10h3v1h-3zM12 10h2v1h-2zM1 11h1v1h-1zM3 11h4v1h-4zM8 11h4v1h-4zM13 11h1v1h-1zM2 12h5v1h-5zM8 12h5v1h-5zM3 13h4v1h-4zM8 13h4v1h-4zM5 14h2v1h-2zM8 14h2v1h-2z",
    "tab-me": "M5 0h5v1h-5zM4 1h7v1h-7zM4 2h7v1h-7zM4 3h7v1h-7zM4 4h7v1h-7zM4 5h7v1h-7zM5 6h5v1h-5zM3 8h9v1h-9zM2 9h11v1h-11zM1 10h13v1h-13zM0 11h15v1h-15zM0 12h15v1h-15zM0 13h15v1h-15zM0 14h15v1h-15z"
  };

  EGE.icon = function (name, size) {
    var d = PATHS[name] || TABS[name];
    var grid = TABS[name] ? 15 : 12;
    if (!d) { return ''; }
    var cls = 'icon' + (size && size !== 24 ? ' icon--' + size : '');
    return '<svg class="' + cls + '" viewBox="0 0 ' + grid + ' ' + grid + '" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>';
  };
}());
