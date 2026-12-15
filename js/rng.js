/* ==========================================================================
   EGE in the NBA: seeded random numbers
   EGE.rng('some seed') gives a function that returns 0 <= n < 1, the same
   sequence every time for the same seed. Sample ratings and the made-up team
   identities use it so a page looks the same on every visit.
   (Anything that pays out or rolls dice for real must roll in Postgres.)
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  EGE.rng = function (str) {
    str = String(str);
    var h = 1779033703 ^ str.length;
    for (var i = 0; i < str.length; i += 1) {
      h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return function () {
      h = Math.imul(h ^ (h >>> 16), 2246822507);
      h = Math.imul(h ^ (h >>> 13), 3266489909);
      h ^= h >>> 16;
      return (h >>> 0) / 4294967296;
    };
  };
}());
