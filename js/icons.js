/* ==========================================================================
   EGE in the NBA: the one-colour pixel icons, inlined so they take the text
   colour. Generated from icons/*.svg (12 x 12 grid). Keep them at 12, 24,
   36 or 48 px.  EGE.icon('bell')  EGE.icon('xp', 12)
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  var PATHS = {
    "camp": "M5 1h2v1h-2zM5 2h2v1h-2zM4 3h4v1h-4zM4 4h4v1h-4zM3 5h6v1h-6zM3 6h6v1h-6zM2 7h8v1h-8zM2 8h3v1h-3zM7 8h3v1h-3zM1 9h4v1h-4zM7 9h4v1h-4zM0 10h5v1h-5zM7 10h5v1h-5z",
    "cash": "M5 1h2v1h-2zM2 2h8v1h-8zM1 3h2v1h-2zM5 3h2v1h-2zM9 3h2v1h-2zM1 4h2v1h-2zM5 4h2v1h-2zM2 5h7v1h-7zM4 6h7v1h-7zM5 7h2v1h-2zM9 7h2v1h-2zM1 8h2v1h-2zM5 8h2v1h-2zM9 8h2v1h-2zM2 9h8v1h-8zM5 10h2v1h-2z",
    "bell": "M5 0h2v1h-2zM4 1h4v1h-4zM3 2h6v1h-6zM2 3h8v1h-8zM2 4h8v1h-8zM2 5h8v1h-8zM2 6h8v1h-8zM1 7h10v1h-10zM0 8h12v1h-12zM4 10h4v1h-4zM5 11h2v1h-2z",
    "booster": "M6 0h4v1h-4zM5 1h4v1h-4zM4 2h4v1h-4zM3 3h4v1h-4zM2 4h9v1h-9zM1 5h9v1h-9zM6 6h4v1h-4zM5 7h4v1h-4zM4 8h3v1h-3zM3 9h2v1h-2zM2 10h1v1h-1z",
    "cards": "M5 0h6v1h-6zM5 1h1v1h-1zM10 1h1v1h-1zM1 2h7v1h-7zM10 2h1v1h-1zM1 3h7v1h-7zM10 3h1v1h-1zM1 4h7v1h-7zM10 4h1v1h-1zM1 5h7v1h-7zM10 5h1v1h-1zM1 6h7v1h-7zM10 6h1v1h-1zM1 7h7v1h-7zM10 7h1v1h-1zM1 8h7v1h-7zM9 8h2v1h-2zM1 9h7v1h-7zM1 10h7v1h-7z",
    "hot-streak": "M5 0h1v1h-1zM5 1h2v1h-2zM4 2h3v1h-3zM4 3h4v1h-4zM3 4h5v1h-5zM9 4h1v1h-1zM3 5h7v1h-7zM2 6h9v1h-9zM1 7h4v1h-4zM6 7h5v1h-5zM1 8h3v1h-3zM7 8h4v1h-4zM1 9h3v1h-3zM7 9h4v1h-4zM2 10h3v1h-3zM6 10h4v1h-4zM3 11h6v1h-6z",
    "injury": "M4 1h4v1h-4zM4 2h4v1h-4zM4 3h4v1h-4zM0 4h12v1h-12zM0 5h12v1h-12zM0 6h12v1h-12zM0 7h12v1h-12zM4 8h4v1h-4zM4 9h4v1h-4zM4 10h4v1h-4z",
    "league": "M2 0h8v1h-8zM0 1h2v1h-2zM3 1h6v1h-6zM10 1h2v1h-2zM0 2h1v1h-1zM3 2h6v1h-6zM11 2h1v1h-1zM0 3h2v1h-2zM3 3h6v1h-6zM10 3h2v1h-2zM3 4h6v1h-6zM4 5h4v1h-4zM5 6h2v1h-2zM5 7h2v1h-2zM4 8h4v1h-4zM3 9h6v1h-6zM3 10h6v1h-6z",
    "log-in": "M6 0h6v1h-6zM11 1h1v1h-1zM4 2h1v1h-1zM11 2h1v1h-1zM4 3h2v1h-2zM11 3h1v1h-1zM0 4h7v1h-7zM11 4h1v1h-1zM0 5h8v1h-8zM11 5h1v1h-1zM0 6h7v1h-7zM11 6h1v1h-1zM4 7h2v1h-2zM11 7h1v1h-1zM4 8h1v1h-1zM11 8h1v1h-1zM11 9h1v1h-1zM6 10h6v1h-6z",
    "log-out": "M0 0h6v1h-6zM0 1h1v1h-1zM0 2h1v1h-1zM8 2h1v1h-1zM0 3h1v1h-1zM8 3h2v1h-2zM0 4h1v1h-1zM3 4h8v1h-8zM0 5h1v1h-1zM3 5h9v1h-9zM0 6h1v1h-1zM3 6h8v1h-8zM0 7h1v1h-1zM8 7h2v1h-2zM0 8h1v1h-1zM8 8h1v1h-1zM0 9h1v1h-1zM0 10h6v1h-6z",
    "media": "M0 0h11v1h-11zM0 1h1v1h-1zM10 1h2v1h-2zM0 2h1v1h-1zM2 2h3v1h-3zM6 2h3v1h-3zM10 2h2v1h-2zM0 3h1v1h-1zM2 3h3v1h-3zM10 3h2v1h-2zM0 4h1v1h-1zM2 4h3v1h-3zM6 4h3v1h-3zM10 4h2v1h-2zM0 5h1v1h-1zM10 5h2v1h-2zM0 6h1v1h-1zM2 6h7v1h-7zM10 6h2v1h-2zM0 7h1v1h-1zM10 7h2v1h-2zM0 8h1v1h-1zM2 8h7v1h-7zM10 8h2v1h-2zM0 9h1v1h-1zM10 9h2v1h-2zM0 10h12v1h-12z",
    "players": "M4 0h4v1h-4zM3 1h6v1h-6zM3 2h6v1h-6zM3 3h6v1h-6zM4 4h4v1h-4zM1 6h10v1h-10zM0 7h12v1h-12zM0 8h12v1h-12zM0 9h12v1h-12zM0 10h12v1h-12z",
    "risk-roll": "M1 1h10v1h-10zM0 2h12v1h-12zM0 3h2v1h-2zM4 3h4v1h-4zM10 3h2v1h-2zM0 4h2v1h-2zM4 4h4v1h-4zM10 4h2v1h-2zM0 5h5v1h-5zM7 5h5v1h-5zM0 6h5v1h-5zM7 6h5v1h-5zM0 7h2v1h-2zM4 7h4v1h-4zM10 7h2v1h-2zM0 8h2v1h-2zM4 8h4v1h-4zM10 8h2v1h-2zM0 9h12v1h-12zM1 10h10v1h-10z",
    "schedule": "M2 0h2v1h-2zM8 0h2v1h-2zM0 1h12v1h-12zM0 2h12v1h-12zM0 3h1v1h-1zM11 3h1v1h-1zM0 4h1v1h-1zM2 4h2v1h-2zM5 4h2v1h-2zM8 4h2v1h-2zM11 4h1v1h-1zM0 5h1v1h-1zM11 5h1v1h-1zM0 6h1v1h-1zM2 6h2v1h-2zM5 6h2v1h-2zM8 6h2v1h-2zM11 6h1v1h-1zM0 7h1v1h-1zM11 7h1v1h-1zM0 8h1v1h-1zM2 8h2v1h-2zM5 8h2v1h-2zM11 8h1v1h-1zM0 9h1v1h-1zM11 9h1v1h-1zM0 10h12v1h-12z",
    "search": "M2 0h4v1h-4zM1 1h6v1h-6zM0 2h2v1h-2zM6 2h2v1h-2zM0 3h2v1h-2zM6 3h2v1h-2zM0 4h2v1h-2zM6 4h2v1h-2zM0 5h2v1h-2zM6 5h2v1h-2zM1 6h6v1h-6zM2 7h4v1h-4zM7 7h2v1h-2zM7 8h3v1h-3zM8 9h3v1h-3zM9 10h3v1h-3zM10 11h2v1h-2z",
    "shop": "M4 0h4v1h-4zM3 1h1v1h-1zM8 1h1v1h-1zM3 2h1v1h-1zM8 2h1v1h-1zM1 3h10v1h-10zM1 4h10v1h-10zM1 5h10v1h-10zM1 6h10v1h-10zM1 7h10v1h-10zM1 8h10v1h-10zM1 9h10v1h-10zM1 10h10v1h-10z",
    "show-password": "M4 2h4v1h-4zM2 3h2v1h-2zM8 3h2v1h-2zM1 4h1v1h-1zM5 4h2v1h-2zM10 4h1v1h-1zM0 5h1v1h-1zM4 5h4v1h-4zM11 5h1v1h-1zM0 6h1v1h-1zM4 6h4v1h-4zM11 6h1v1h-1zM1 7h1v1h-1zM5 7h2v1h-2zM10 7h1v1h-1zM2 8h2v1h-2zM8 8h2v1h-2zM4 9h4v1h-4z",
    "teams": "M1 1h3v1h-3zM8 1h3v1h-3zM1 2h3v1h-3zM8 2h3v1h-3zM1 3h3v1h-3zM8 3h3v1h-3zM0 5h5v1h-5zM7 5h5v1h-5zM0 6h5v1h-5zM7 6h5v1h-5zM0 7h5v1h-5zM7 7h5v1h-5zM0 8h5v1h-5zM7 8h5v1h-5zM0 9h5v1h-5zM7 9h5v1h-5z",
    "training": "M1 3h2v1h-2zM9 3h2v1h-2zM0 4h3v1h-3zM9 4h3v1h-3zM0 5h12v1h-12zM0 6h12v1h-12zM0 7h3v1h-3zM9 7h3v1h-3zM1 8h2v1h-2zM9 8h2v1h-2z",
    "xp": "M0 2h12v1h-12zM0 3h1v1h-1zM2 3h3v1h-3zM6 3h1v1h-1zM10 3h2v1h-2zM0 4h2v1h-2zM3 4h1v1h-1zM5 4h2v1h-2zM8 4h2v1h-2zM11 4h1v1h-1zM0 5h3v1h-3zM4 5h3v1h-3zM8 5h2v1h-2zM11 5h1v1h-1zM0 6h3v1h-3zM4 6h3v1h-3zM10 6h2v1h-2zM0 7h2v1h-2zM3 7h1v1h-1zM5 7h2v1h-2zM8 7h4v1h-4zM0 8h1v1h-1zM2 8h3v1h-3zM6 8h1v1h-1zM8 8h4v1h-4zM0 9h12v1h-12z"
  };

  EGE.icon = function (name, size) {
    var d = PATHS[name];
    if (!d) { return ''; }
    var cls = 'icon' + (size && size !== 24 ? ' icon--' + size : '');
    return '<svg class="' + cls + '" viewBox="0 0 12 12" aria-hidden="true" focusable="false"><path d="' + d + '"/></svg>';
  };
}());
