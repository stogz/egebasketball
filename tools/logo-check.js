/* ==========================================================================
   EGE in the NBA: team logo checks
     node tools/logo-check.js

   Checks js/logos.js against img/logos: every listed file exists, every
   file is listed, and every team-season from 1997-98 to 2019-20 gets the
   newest logo its nickname has up to that year. Prints which logo each
   team wears when, and the seasons that borrow a slightly later one (early).
   ========================================================================== */

'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..');
var sandbox = { window: {} };
vm.createContext(sandbox);
['js/franchises.js', 'js/logos.js'].forEach(function (f) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
});
var EGE = sandbox.window.EGE;
var failed = 0;
function check(ok, what) {
  if (!ok) { failed += 1; }
  console.log((ok ? 'ok    ' : 'FAIL  ') + what);
}

var listed = [];
Object.keys(EGE.logos.years).forEach(function (k) {
  EGE.logos.years[k].forEach(function (y) { listed.push(k + y + '.svg'); });
});
var files = fs.readdirSync(path.join(ROOT, 'img/logos'));
var missing = listed.filter(function (f) { return files.indexOf(f) < 0; });
var extra = files.filter(function (f) { return listed.indexOf(f) < 0; });
check(!missing.length, listed.length + ' listed logos exist' + (missing.length ? ': missing ' + missing.join(', ') : ''));
check(!extra.length, 'no file in img/logos is unlisted' + (extra.length ? ': ' + extra.join(', ') : ''));

var FIRST = EGE.franchises.firstSeason;
var LAST = 2019;
var runs = {};
var wrong = [];
var none = [];
for (var y = FIRST; y <= LAST; y += 1) {
  EGE.franchises.forSeason(y).forEach(function (t) {
    var nick = t.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    var src = EGE.logos.src(t.name, y);
    var name = src ? path.basename(src, '.svg') : 'NONE';
    var from = src ? Number(name.slice(-4)) : null;
    if (!src) { none.push(t.abbr + ' ' + y); } else {
      var newer = files.some(function (f) { var fy = Number(f.slice(-8, -4)); return f.slice(0, -8) === nick && fy > from && fy <= y; });
      if (name.slice(0, -4) !== nick || files.indexOf(name + '.svg') < 0 || newer) { wrong.push(t.abbr + ' ' + y + ' ' + name); }
    }
    var list = runs[t.id] = runs[t.id] || [];
    var tag = name + (from > y ? ' (early)' : '');
    if (!list.length || list[list.length - 1].tag !== tag) { list.push({ tag: tag, from: y }); }
  });
}
check(!none.length, 'every team-season has a logo' + (none.length ? ': not ' + none.join(', ') : ''));
check(!wrong.length, 'every team-season wears its own nickname\'s newest logo' + (wrong.length ? ': ' + wrong.join(', ') : ''));

console.log('');
Object.keys(runs).forEach(function (id) {
  console.log(id + '  ' + runs[id].map(function (r) { return r.from + ' ' + r.tag; }).join(' | '));
});
process.exit(failed ? 1 : 0);
