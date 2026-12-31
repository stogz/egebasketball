/* ==========================================================================
   EGE '99: the four tabs

     Home               #home
     Cards              #cards
     League             #league
     Player Dashboard   #me

   The tab bar sits at the bottom of the screen on a phone and in the header
   on a PC. Tap an icon, or hold it and drag along the bar (js/slide.js).

   A page says which tab it belongs to when it registers:
     EGE.view('scores', { title: 'Scores', tab: 'league' })
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE;

  var TABS = [
    { key: 'home', href: '#home', label: 'Home' },
    { key: 'cards', href: '#cards', label: 'Cards' },
    { key: 'league', href: '#league', label: 'League' },
    { key: 'me', href: '#me', label: 'Player Dashboard' }
  ];

  var bar = document.querySelector('.tabbar');
  bar.innerHTML = TABS.map(function (t) {
    return '<a class="slide__tab" href="' + t.href + '" data-tab="' + t.key + '" aria-label="' + t.label + '" draggable="false">' + EGE.icon('tab-' + t.key, 30) + '</a>';
  }).join('');
  /* a tab opens its front page, or goes back to the top if that's the one up */
  var slider = EGE.slide(bar, function (link) {
    var href = link.getAttribute('href');
    if (location.hash === href || (!location.hash && href === '#home')) { window.scrollTo(0, 0); } else { location.hash = href; }
  });

  EGE.tabs = {
    /* a page was drawn (js/router.js): its tab lights up, or none for a page
       outside the four */
    mark: function (tab) { slider.mark(bar.querySelector('[data-tab="' + tab + '"]')); }
  };
}());
