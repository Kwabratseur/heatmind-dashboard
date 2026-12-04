// static i18n scan: string literals / template literals / text between tags in the pages,
// run through the real translator, report what still contains Dutch words
const fs = require('fs'), vm = require('vm');
const dir = process.argv[2];
const ctx = { window: {} }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(dir + '/i18n_table.js', 'utf8'), ctx);
const tr = ctx.window.HM_makeTr(ctx.window.HM_I18N.P, ctx.window.HM_I18N.TPL);
const NL = /(?<!\p{L})(de|het|een|van|voor|naar|geen|niet|nog|uur|fout|vooruit|ingesteld|huisthermostaat|geplande|huistemperatuur|kamer|kamers|zonder|met|bij|wordt|worden|nu|dag|dagen|graden|warmtepomp|verwarming|aanvoer|binnen|buiten|zon|prijs|uit|aan|op|ook|alleen|meer|minder|laatste|volgende|gemiddeld|verwacht|gemeten|handmatig|tot|vanaf|sinds|keer|draait|stuurt|regelt|rekent|ermee|buren|voorspelt|deze)(?!\p{L})/iu;
const out = new Map();
for (const f of process.argv.slice(3)) {
  const src = fs.readFileSync(dir + '/' + f, 'utf8').replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, ' ');
  const lits = [];
  for (const m of src.matchAll(/`((?:[^`\\]|\\.)*)`/g)) lits.push(m[1].replace(/\$\{(?:[^{}]|\{[^{}]*\})*\}/g, '7'));
  for (const m of src.matchAll(/"((?:[^"\\\n]|\\.){3,})"/g)) lits.push(m[1]);
  for (const m of src.matchAll(/>([^<>{}`"\n]{3,})</g)) lits.push(m[1]);
  for (let l of lits) {
    for (const seg of l.split(/<[^>]*>/)) {
      const s = seg.trim(); if (!/\p{L}{3}/u.test(s) || /^[\w.#\-\s:]+$/.test(s) && !/\s/.test(s)) continue;
      const t = tr(s);
      if (NL.test(t)) out.set(s, (out.get(s) || 0) + 1);
    }
  }
}
for (const [k] of out) console.log(k.slice(0, 110), " => ", tr(k).slice(0, 110));
console.error(out.size, 'untranslated');
