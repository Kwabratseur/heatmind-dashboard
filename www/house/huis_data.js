// What every HeatMind page and card knows about this house: one way to fetch it, one way to read it.
//
//   HM_DATA.get(file)        mpc.json, live.json or anything next to them; throws when no place has it
//   HM_DATA.use(D)           a fresh mpc.json, made ready: D.system is always there and "P" is always what the heat source
//                            takes in, whatever that is (W of electricity, gas or heat). What it takes in electricity
//                            only stays in P_el. Call it once per file, before anything draws.
//   HM_DATA.live(nv)         the same for the now_values of live.json
//   HM_DATA.heat             the heat source: { type, model, carrier, eta, outdoor, known_by, price_kwh }
//   HM_DATA.pump / .burns    is it a heat pump; does it run on something other than electricity
//   HM_DATA.swap(text)       the texts are written for a heat pump; this names what really stands here, in both languages
//   HM_DATA.on(fn)           called when the heat source turns out to be another one
(function () {
  if (window.HM_DATA) return;
  const PUMP = { type: "heat_pump", model: "monoblock", carrier: "electricity", eta: null, outdoor: true, known_by: null };
  const NAME = {      // [name, what it uses, what goes in, the part that switches on and off]; Dutch, English
    gas_boiler: [["cv-ketel", "gasverbruik", "gas", "brander"], ["gas boiler", "gas use", "gas", "burner"]],
    district: [["stadsverwarming", "warmteverbruik", "warmte", "verwarming"], ["district heating", "heat use", "heat", "heating"]],
    electric: [["elektrische ketel", "stroomverbruik", "stroom", "verwarming"], ["electric boiler", "power use", "power", "heating"]] };
  // longer phrases first; the first letter keeps its case. {n} name, {u} use, {i} what goes in, {p} the part that switches
  const NL = [
    ["Hij maakt er drie tot vijf keer zoveel warmte van.", "Bijna alles daarvan wordt warmte."],
    ["Zijn stroomverbruik en hoe hard de compressor draait. 30 Hz is rustig, 90 Hz is hard werken.", "Wat hij gebruikt en hoeveel warmte hij daarvan geeft."],
    ["Elke graad koeler water scheelt 2 tot 3 % stroom.", "Koeler water scheelt {i}."],
    ["wat de warmtepomp nu aan stroom gebruikt", "wat de {n} nu gebruikt"], ["zijn stroomverbruik", "zijn verbruik"], ["de stroom die hij gebruikt", "het {i} dat hij gebruikt"],
    ["elektrisch vermogen warmtepomp", "{u} {n}"], ["elektriciteit warmtepomp per dag", "{u} {n} per dag"], ["warmtepomp elektrisch", "{u} {n}"], ["stroom van de warmtepomp", "{u} van de {n}"],
    ["huis + warmtepomp", "huis"], [" − warmtepomp", ""], ["(warmtepomp + ", "("], ["gemeten warmtepompvermogen", "gemeten warmte"], ["thermisch warmtepompvermogen", "thermisch vermogen"], ["warmtepompvermogen", "vermogen van de {n}"],
    ["warmtepompfit", "fit van de warmtebron"], ["warmtepompdata", "gegevens van de warmtebron"], ["warmtepompverbruik", "verwarmen"], ["compressorstarts", "starts"], ["compressor", "{p}"],
    ["een warmtepomp", "een {n}"], ["warmtepomp", "{n}"]];
  const EN = [
    ["It makes three to five times as much heat from it.", "Nearly all of it becomes heat."],
    ["Its power use and how fast the compressor runs. 30 Hz is easy, 90 Hz is hard work.", "What it uses and how much heat it gives for that."],
    ["Each degree cooler saves 2 to 3 % of the power.", "Cooler water saves {i}."],
    ["how much power the heat pump uses now", "what the {n} uses now"], ["the power it uses", "the {i} it uses"],
    ["heat pump electric power", "{n} {u}"], ["heat pump electrical power", "{n} {u}"], ["heat pump electricity per day", "{n} {u} per day"], ["heat pump electric", "{n} {u}"], ["power of the heat pump", "{u} of the {n}"],
    ["house + heat pump", "house"], [" − heat pump", ""], ["(heat pump + ", "("], ["measured heat pump power", "measured heat"], ["thermal heat pump power", "thermal power"],
    ["heat pump fit", "heat source fit"], ["heat pump data", "heat source data"], ["simultaneous heat pump use", "simultaneous heating"], ["compressor starts", "starts"], ["compressor", "{p}"],
    ["a heat pump", "a {n}"], ["heat pump", "{n}"]];
  const me = { heat: PUMP, pump: true, burns: false, system: null }, told = []; let swaps = null;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), up = s => s.charAt(0).toUpperCase() + s.slice(1);
  function words(type) {
    const N = NAME[type]; if (!N) return null; const to = new Map(), fill = (s, w) => s.replace("{n}", w[0]).replace("{u}", w[1]).replace("{i}", w[2]).replace("{p}", w[3]);
    [[NL, N[0]], [EN, N[1]]].forEach(([list, w]) => list.forEach(([a, b]) => to.set(a.toLowerCase(), fill(b, w))));
    const both = [["nl", N[0][3]], ["en", N[1][3]]];      // "compressor" is the same word in both languages
    if (type === "electric") for (const k of ["huis + warmtepomp", "house + heat pump", " − warmtepomp", " − heat pump", "(warmtepomp + ", "(heat pump + "]) to.set(k, k.replace("warmtepomp", N[0][0]).replace("heat pump", N[1][0]));
    if (type === "electric") to.set("a heat pump", "an electric boiler");
    if (type === "district") { to.set("een warmtepomp", "stadsverwarming"); to.set("a heat pump", "district heating"); to.set("the heat pump", "district heating"); }
    const keys = [...to.keys()].sort((a, b) => b.length - a.length);      // never inside the name of an entity
    const some = l => l.map(esc).join("|"), word = k => /^\p{L}/u.test(k);
    return { to, both: Object.fromEntries(both), re: new RegExp("(?:" + some(keys.filter(k => !word(k))) + "|(?<![\\p{L}\\d_.])(?:" + some(keys.filter(word)) + "))(?![\\w]*_)", "giu") };
  }
  // the name must match whole words in Dutch compounds too ("warmtepomp-integratie"), so only what comes before is looked at
  me.swap = (s, lang) => !swaps || typeof s !== "string" || !/pump|warmtepomp|compressor|stroom|power|graad|degree/i.test(s) ? s
    : s.replace(swaps.re, m => { const k = m.toLowerCase(), t = k === "compressor" ? swaps.both[lang === "nl" || !lang && /^nl/.test(document.documentElement.lang) ? "nl" : "en"] : swaps.to.get(k); return t === undefined ? m : m.trim() && m.trim()[0] !== m.trim()[0].toLowerCase() ? up(t) : t; });
  me.word = (k, lang) => { const N = NAME[me.heat.type], i = lang === "nl" ? 0 : 1; return N ? N[i][k] : [["warmtepomp", "stroomverbruik", "stroom", "compressor"], ["heat pump", "power use", "power", "compressor"]][i][k]; };
  me.on = fn => { told.push(fn); };
  me.set = heat => { const h = { ...PUMP, carrier: { gas_boiler: "gas", district: "heat" }[(heat || {}).type] || "electricity", ...(heat || {}) }, other = h.type !== me.heat.type; me.heat = h; me.pump = h.type === "heat_pump"; me.burns = h.carrier !== "electricity"; if (other) { swaps = words(h.type); told.forEach(f => { try { f(); } catch (e) { console.error(e); } }); } };
  const some = a => Array.isArray(a) && a.some(v => v !== null && v !== undefined);
  me.use = D => {
    if (!D || D.P_ready) return D; D.P_ready = true;
    D.system = D.system || { heat: PUMP, old: true };      // an engine from before 1.34 only knew heat pumps
    me.system = D.system; me.set(D.system.heat);
    if (me.burns) {
      const p = D.past = D.past || {}, f = D.future = D.future || {}, o = D.outlook, empty = a => (a || []).map(() => null);
      p.P_el = p.P; p.P = p.F || empty(p.P); p.P_plan = p.F_plan || empty(p.P_plan);
      f.P_el = f.P; f.P = some(f.F) ? f.F : f.P; f.P_base = some(f.F_base) ? f.F_base : f.P_base;
      if (o && o.F) { o.P_el = o.P; o.P = o.F; }
    }
    if (!me.pump) { for (const k of ["past", "future"]) if (D[k] && D[k].cop) D[k].cop = D[k].cop.map(() => null); if (D.outlook) D.outlook.cop = null; }
    me.live(D.now_values); return D;
  };
  me.live = nv => {
    const s = nv && nv.source; if (!s || nv.P_ready) return nv; nv.P_ready = true;
    if (me.burns && s.in_w !== null && s.in_w !== undefined) { nv.P_el = nv.P; nv.P = nv.hp_power_w = s.in_w; }
    if (!me.pump) nv.cop = null; return nv;
  };
  me.get = async file => {
    const tried = [];
    for (const c of ["/local/house/" + file, file, "/hacsfiles/heatmind-dashboard/www/house/" + file]) {
      try { const r = await fetch(c + "?t=" + Date.now(), { cache: "no-store" }); if (r.ok) return await r.json(); tried.push(`${c} -> HTTP ${r.status}`); }
      catch (e) { tried.push(`${c} -> ${e.message}`); }
    }
    throw new Error(`${file}: ${tried.join(" · ")}`);
  };
  window.HM_DATA = me;
})();
