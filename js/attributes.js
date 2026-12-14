/* ==========================================================================
   EGE in the NBA: player ratings
   Sam's attribute list (2026-12-14): 42 ratings in 7 groups. The shop sells
   points in every group except Athletics, which only offseason training can
   raise.

   overall() is a plain average for now. Swap in position weights once
   positions are decided (a center's overall shouldn't lean on step-backs).
   ========================================================================== */

(function () {
  'use strict';

  var EGE = window.EGE = window.EGE || {};

  var GROUPS = [
    { key: 'shooting', label: 'Shooting types', short: 'SHOT', items: [
      ['spot_up', 'Spot-up'], ['transition', 'Transition'], ['off_screen', 'Off-screen'],
      ['pull_up', 'Pull-up'], ['step_back', 'Step-back'], ['iso', 'Isolation']
    ] },
    { key: 'range', label: 'Shooting range', short: 'RANGE', items: [
      ['three', 'Three-point'], ['deep_mid', 'Deep mid-range'], ['close_mid', 'Close mid-range'], ['post', 'Post shot']
    ] },
    { key: 'defense', label: 'Defense', short: 'DEF', items: [
      ['poa', 'Point of attack'], ['help', 'Off-ball help'], ['wing', 'Wing defense'], ['rim', 'Rim protection'],
      ['block', 'Shot blocking'], ['steal', 'Passing-lane steal'], ['deflect', 'Deflection']
    ] },
    { key: 'iq', label: 'IQ', short: 'IQ', items: [
      ['vision', 'Pass vision'], ['pass', 'Pass ability'], ['handle', 'Ball handle'], ['security', 'Ball security'],
      ['navigation', 'Navigation'], ['screen_iq', 'Screen IQ'], ['floor_general', 'Floor general'], ['lob_pass', 'Lob passing']
    ] },
    { key: 'athletics', label: 'Athletics', short: 'ATH', trainingOnly: true, items: [
      ['strength', 'Strength'], ['vertical', 'Vertical'], ['speed', 'Speed'], ['first_step', 'First step'], ['accel', 'Acceleration']
    ] },
    { key: 'rebounding', label: 'Rebounding', short: 'REB', items: [
      ['oreb', 'Offensive reb'], ['dreb', 'Defensive reb'], ['hustle', 'Hustle']
    ] },
    { key: 'finishing', label: 'Finishing', short: 'FIN', items: [
      ['euro', 'Euro step'], ['layup', 'Layup'], ['hop_step', 'Hop step'], ['reverse', 'Reverse layup'], ['floater', 'Floater'],
      ['driving', 'Driving'], ['drive_dunk', 'Driving dunk'], ['stand_dunk', 'Standing dunk'], ['lob_finish', 'Lob finishing']
    ] }
  ];

  var LIST = [];
  GROUPS.forEach(function (g) {
    g.items = g.items.map(function (pair) {
      var item = { key: pair[0], label: pair[1], group: g.key, trainingOnly: Boolean(g.trainingOnly) };
      LIST.push(item);
      return item;
    });
  });

  function overall(ratings) {
    var sum = 0;
    LIST.forEach(function (a) { sum += ratings[a.key] || 0; });
    return Math.round(sum / LIST.length);
  }

  function groupAverage(ratings, groupKey) {
    var g = GROUPS.filter(function (x) { return x.key === groupKey; })[0];
    var sum = 0;
    g.items.forEach(function (a) { sum += ratings[a.key] || 0; });
    return Math.round(sum / g.items.length);
  }

  /* 0-74 basic · 75-79 bronze · 80-84 silver · 85-89 gold · 90-94 diamond · 95-98 pink · 99 galaxy */
  function tier(ovr) {
    if (ovr >= 99) { return 'galaxy'; }
    if (ovr >= 95) { return 'pink'; }
    if (ovr >= 90) { return 'diamond'; }
    if (ovr >= 85) { return 'gold'; }
    if (ovr >= 80) { return 'silver'; }
    if (ovr >= 75) { return 'bronze'; }
    return 'basic';
  }

  /* one point costs ceil(100 / (100 - rating)) credits, as in EGE Football */
  function pointCost(rating, steps) {
    var total = 0;
    for (var i = 0; i < steps; i += 1) {
      if (rating + i >= 99) { return Infinity; }
      total += Math.ceil(100 / (100 - (rating + i)));
    }
    return total;
  }

  EGE.attributes = { groups: GROUPS, list: LIST, overall: overall, groupAverage: groupAverage, tier: tier, pointCost: pointCost };
}());
