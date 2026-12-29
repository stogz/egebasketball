/* ==========================================================================
   EGE '99: tapping twice doesn't zoom the page
   css/style.css says so too (touch-action), and that's enough for buttons and
   links. But an iPhone doesn't promise it for plain text and empty space, so
   there the second of two quick taps is called off here. Pinching still zooms.
   ========================================================================== */

(function () {
  'use strict';

  var QUICK = 400;      /* ms between the two taps */
  var NEAR = 40;        /* px apart, at most */
  var PRESSABLE = 'a, button, input, select, textarea, label, summary, .tabbar';
  var last = null;

  document.addEventListener('touchend', function (e) {
    var t = e.changedTouches[0];
    if (e.touches.length || e.changedTouches.length > 1) { last = null; return; }      /* a pinch */
    var tap = { at: e.timeStamp, x: t.clientX, y: t.clientY };
    if (last && tap.at - last.at < QUICK && Math.hypot(tap.x - last.x, tap.y - last.y) < NEAR &&
        e.cancelable && !e.target.closest(PRESSABLE)) { e.preventDefault(); }
    last = tap;
  }, { passive: false });
}());
