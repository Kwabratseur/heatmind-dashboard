// HeatMind dashboard language (nl / en).
//
// The pages are written in Dutch. In English this script translates every rendered text node and the
// title / aria-label / placeholder attributes in place, also after each re-render (MutationObserver),
// with the phrase table below: whole phrases first (longest first), then single words on word
// boundaries, so dynamic texts with numbers ("17 starts/dag") are covered by their fixed parts.
//
// Language: the user's Home Assistant profile language (hass.language), "nl*" -> Dutch, anything else
// -> English; a manual choice (the NL/EN button in the header) is remembered per browser.
(function () {
  const KEY = "heatmind_lang";
  function haLang() {
    try { return parent.document.querySelector("home-assistant").hass.language || ""; } catch (e) { return ""; }
  }
  function pick() {
    let v = null;
    try { v = localStorage.getItem(KEY); } catch (e) {}
    if (v === "nl" || v === "en") return v;
    const l = (haLang() || navigator.language || "nl").toLowerCase();
    return l.startsWith("nl") ? "nl" : "en";
  }
  const LANG = pick();
  window.HM_LANG = LANG;
  document.documentElement.lang = LANG;

  // phrase table: Dutch -> English (fixed parts of the page texts)
  const P = {
    // tabs, headers, page chrome
    "Overzicht": "Overview", "Per zone": "Per zone", "7 dagen": "7 days", "Doelen": "Goals", "RC-netwerk": "RC network",
    "Parameters": "Parameters", "Leren": "Learning", "Gezondheid": "Health", "Regelstrategie": "Control strategy",
    "Regeling (MPC)": "Control (MPC)", "Regeling": "Control", "Huis": "House", "Huisoverzicht, gegenereerd uit de HeatMind config flow": "House overview, generated from the HeatMind config flow",
    "Naar de andere pagina van dit dashboard": "To the other page of this dashboard",
    "Deze sectie kan niet worden gerenderd met de huidige data": "This section cannot be rendered with the current data",
    "Geen MPC-data gevonden. Draait de mpc_heating-integratie (HACS) of de AppDaemon-app mpc_engine?": "No MPC data found. Is the mpc_heating integration (HACS) running?",
    "bron onbekend (geen source in mpc.json": "source unknown (no source in mpc.json", "bron onbekend": "source unknown",
    // control bar
    "Slim regelen": "Smart control", "Stand": "Mode", "CV-modus": "Heating mode", "CV-MODUS": "HEATING MODE",
    "Hele huis": "Whole house", "HELE HUIS": "WHOLE HOUSE", "Thuis": "Home", "THUIS": "HOME", "Bezoek": "Visitors", "BEZOEK": "VISITORS",
    "STAND": "MODE", "Nacht koeler": "Cooler at night", "Voorkeur per ruimte": "Preference per room",
    "Aanwezig": "Home", "Afwezig": "Away", "Ik ben weg": "I'm away", "Weg · nog": "Away · still", "weg tot": "away until",
    "u weg": "h away", "weg-timer actief": "away timer active", "Meer…": "More…", "Meer...": "More...",
    "Verwarmen": "Heating", "Koelen": "Cooling", "Uit": "Off", "Auto": "Auto", "Comfort": "Comfort", "Balans": "Balanced",
    "Zuinig": "Economy", "Goedkoop": "Cheap", "Gezonde lucht": "Healthy air", "Zon": "Sun", "Eigen": "Custom",
    "Hele huis koeler": "Whole house cooler", "Hele huis warmer": "Whole house warmer",
    "Eén bezoeker meer": "One more visitor", "Eén bezoeker minder": "One visitor fewer",
    "Duur van 'Ik ben weg' verhogen": "Longer 'I'm away'", "Duur van 'Ik ben weg' verlagen": "Shorter 'I'm away'",
    "Extra mensen in huis: MPC ventileert daarop": "Extra people in the house: MPC ventilates for them",
    "Verschuift de voorkeur van alle ruimtes tegelijk": "Shifts the preference of all rooms at once",
    "Zo dicht mogelijk bij je voorkeurstemperatuur": "As close as possible to your preferred temperature",
    "Een beetje ruimte rond je voorkeur, voor lagere kosten": "A little room around your preference, for lower costs",
    "Meer ruimte rond je voorkeur, zo weinig mogelijk energie": "More room around your preference, as little energy as possible",
    "Stookt als stroom goedkoop is": "Heats when electricity is cheap", "Ventileert meer, ook als dat wat warmte kost": "Ventilates more, even if that costs some heat",
    "Gebruikt eigen zonnestroom om warmte op te slaan": "Uses own solar power to store heat",
    "Eigen instellingen (Regeling > Doelen": "Own settings (Control > Goals",
    "MPC kiest zelf: verwarmen of zomerbeheersing, op seizoen en dauwpunt": "MPC decides: heating or summer control, by season and dew point",
    "Altijd verwarmen, ook als het buiten warm is": "Always heat, even when it is warm outside",
    "Zomerbeheersing: koelvloer, geen verwarmplan": "Summer control: cooling floor, no heating plan",
    "Geen kleppen en geen koelen, de warmtepomp maakt alleen nog tapwater": "No valves and no cooling, the heat pump only makes hot water",
    "Uit: de gewone thermostaatregeling stuurt. Aan: MPC plant vooruit op weer, zon en prijs.": "Off: the normal thermostat control is in charge. On: MPC plans ahead on weather, sun and price.",
    "'s Nachts mag het koeler worden (tijden en ondergrens: Regeling > Doelen": "It may get cooler at night (times and lower limit: Control > Goals",
    "Aanwezig/afwezig — bij afwezigheid verlaagt MPC de setpoints": "Home/away — when away MPC lowers the setpoints",
    "MPC regelt de verwarming": "MPC controls the heating", "MPC stuurt de setpoints": "MPC writes the setpoints",
    "MPC stuurt de verwarming": "MPC controls the heating", "Schaduwmodus: plan wordt alleen berekend": "Shadow mode: the plan is only calculated",
    "warmtepomp vrijgegeven.": "heat pump released.", "warmtepomp geblokkeerd.": "heat pump blocked.", "Gewone regeling.": "Normal control.",
    "autoleermodus": "auto-learning", "thuis": "home", "MPC aan": "MPC on", "MPC uit": "MPC off",
    "Aanpassen kan alleen binnen het Home Assistant-dashboard.": "Changes only work inside the Home Assistant dashboard.",
    "Aanpassen werkt alleen binnen het HA-dashboard": "Changes only work inside the HA dashboard",
    "Bedienen werkt alleen binnen het HA-dashboard": "Controls only work inside the HA dashboard",
    "Bedienen werkt alleen binnen het Home Assistant-dashboard.": "Controls only work inside the Home Assistant dashboard.",
    "Bediening werkt alleen binnen het Home Assistant-dashboard.": "Controls only work inside the Home Assistant dashboard.",
    ". Een HA-gebruiker met beheerrechten is nodig.": ". A HA user with admin rights is needed.",
    "Versturen mislukt": "Sending failed", "✗ Versturen mislukt": "✗ Sending failed", "verstuurd om": "sent at",
    "verstuurd, wachten op de engine…": "sent, waiting for the engine…", "Verwarming laden…": "Loading heating…",
    "Override gewist": "Override cleared", "Terug naar voorkeur": "Back to preference", "Volg weekpatroon": "Follow week pattern",
    "Weekpatroon volgen (override wissen": "Follow week pattern (clear override", "vaste voorkeur": "fixed preference",
    "voorkeur hoger": "preference up", "voorkeur lager": "preference down", "Deze zone staat in handmatige override": "This zone is in a manual override",
    "helper ontbreekt, zie configuration_mpc.yaml": "helper missing", "weekpatroon": "week pattern",
    "Voorkeur = de temperatuur waar MPC omheen regelt.": "Preference = the temperature MPC controls around.",
    "Zonder vaste waarde volgt een ruimte het weekpatroon": "Without a fixed value a room follows the week pattern",
    "wat er vorige week op dit tijdstip gold). Een thermostaat met de hand verstellen geldt tot de volgende": "what applied at this time last week). Changing a thermostat by hand holds until the next",
    "wijziging in het patroon en telt niet mee voor volgende week.": "change in the pattern and does not count for next week.",
    "Verlaging bij afwezigheid 0,5 K hoger": "Setback when away 0.5 K more", "Verlaging bij afwezigheid 0,5 K lager": "Setback when away 0.5 K less",
    "Geleerde presence-predictie aan/uit zetten": "Learned presence prediction on/off", "Predictie: aan": "Prediction: on", "Predictie: uit": "Prediction: off",
    "predictie aan": "prediction on", "predictie uit": "prediction off",
    // KPIs and overview
    "kosten komende": "cost next", "u met MPC, normaal €": "h with MPC, normally €", "kWh in plaats van": "kWh instead of",
    "onder de comfortband": "below the comfort band", "voorspelfout alle zones, 1 u / 6 u vooruit (48 u": "prediction error all zones, 1 h / 6 h ahead (48 h",
    "1 u / 6 u vooruit (48 u": "1 h / 6 h ahead (48 h", "voorspelfout": "prediction error", "starts/dag": "starts/day",
    "compressor, gemiddeld 7 dagen (laatste 24 u": "compressor, 7-day average (last 24 h", "warmteblokken/dag, normaal": "heat blocks/day, normally",
    "warmteblokken per dag, normaal": "heat blocks per day, normally", "plan": "plan",
    "Temperatuur": "Temperature", "Gemeten": "Measured", "Comfortband": "Comfort band", "Gewenst (normaal": "Desired (normal",
    "Setpoint ingesteld": "Setpoint set", "MPC-plan setpoint": "MPC plan setpoint", "MPC-plan (niet uitgevoerd": "MPC plan (not executed",
    "Voorspeld 6 u eerder": "Predicted 6 h earlier", "Voorspeld 1 u eerder": "Predicted 1 h earlier", "Verwacht zonder MPC": "Expected without MPC",
    "Verwacht met MPC": "Expected with MPC", "Zonder MPC": "Without MPC", "Met MPC": "With MPC", "zonder MPC": "without MPC", "met MPC": "with MPC",
    "Elektrisch vermogen warmtepomp": "Heat pump electric power", "Elektrisch vermogen warmtepomp (uurgemiddelde": "Heat pump electric power (hourly mean",
    "Elektrisch vermogen warmtepomp (gemeten + MPC-plan": "Heat pump electric power (measured + MPC plan",
    "Ventilatie": "Ventilation", "Ventilator": "Fan", "Normaal (vorige week": "Normal (last week", "MPC-plan": "MPC plan",
    "CO2 afzuiglucht (huisgemiddelde": "CO2 extract air (house average", "CO2 (afzuiglucht": "CO2 (extract air", "Doel": "Target",
    "Normaal": "Normal", "Zonwering": "Blinds", "Zonwering living": "Blinds living room", "Zon (Solcast, op schaal": "Sun (Solcast, scaled",
    "Zon (Solcast verwachting": "Sun (Solcast forecast", "PV-verwachting (op schaal": "PV forecast (scaled", "PV nu (Solcast": "PV now (Solcast",
    "12 u terug": "12 h back", "24 u terug": "24 h back", "48 u terug": "48 h back", "nu": "now",
    "Buitentemperatuur (gemeten + verwachting": "Outdoor temperature (measured + forecast",
    "Buitentemperatuur (verwachting + onzekerheid": "Outdoor temperature (forecast + uncertainty",
    "Aanvoertemperatuur": "Supply temperature", "Aanvoertemperatuur warmtepomp": "Heat pump supply temperature", "aanvoer gemeten": "supply measured",
    "Prijs": "Price", "Prijs en zon": "Price and sun", "Prijs (ct/kWh": "Price (ct/kWh", "Prijs €/kWh (HAEO": "Price €/kWh (HAEO",
    "Prijs (EnergyZero + voorspelling) en zon": "Price (EnergyZero + forecast) and sun", "Stroomprijs (nu + dagprijzen / voorspelling": "Electricity price (now + day prices / forecast",
    "Stroomprijs: EnergyZero-dagprijzen tot +": "Electricity price: EnergyZero day prices until +",
    "u, daarna voorspeld uit wind, zon, temperatuur, uur en dag": "h, then predicted from wind, sun, temperature, hour and day",
    "einde bekende prijzen": "end of known prices", "einde MPC-plan": "end of MPC plan",
    "Boiler (tapwater": "Boiler (hot water", "°C in de boiler": "°C in the boiler", "Tapwater verschoven": "Hot water shifted",
    "naar de goedkoopste uren van de dag: €": "to the cheapest hours of the day: €", "× geladen in de getoonde periode": "× loaded in the period shown",
    "Water (model": "Water (model", "COP nu verwacht": "COP expected now", "COP warmtepomp (ruimteverwarming": "Heat pump COP (space heating",
    "Ongestuurde kamer: alleen voorspeld": "Uncontrolled room: predicted only", "ongestuurd: alleen voorspeld": "uncontrolled: predicted only",
    "ongestuurd (alleen gemeten": "uncontrolled (measured only", "Voorspeld door model": "Predicted by the model", "Voorspeld en gemeten": "Predicted and measured",
    "geen thermostaat: MPC voorspelt deze kamer en rekent ermee voor": "no thermostat: MPC predicts this room and takes it into account for",
    "de buren": "the neighbours", "Storing in deze zone": "Disturbance in this zone", "W (Kalman": "W (Kalman", "storing (Kalman": "disturbance (Kalman",
    "niet gestuurd": "not controlled", "plan nu": "plan now", "te koud volgens plan (normaal": "too cold according to plan (normal",
    "Plan (als hij draait": "Plan (when it runs", "Plan, warmtepomp aan": "Plan, heat pump on", "kwartieren aan": "quarters on",
    "Dauwpunt / aanvoer": "Dew point / supply", "°C dauwpunt": "°C dew point",
    // 7 days
    "Komende 7 dagen (voorspeld uit het weekpatroon": "Next 7 days (predicted from the week pattern", "Afgelopen 7 dagen (gemeten": "Past 7 days (measured",
    "Elektriciteit warmtepomp per dag": "Heat pump electricity per day", "MPC-plan": "MPC plan", "normaal schema": "normal schedule",
    "tapwater": "hot water", "streep = p10–p90": "bar = p10–p90", "waarvan tapwater": "of which hot water", "koelen": "cooling",
    "Comfortrisico's komende week": "Comfort risks next week", "Comfortrisico's komende week (p10 onder setpoint": "Comfort risks next week (p10 below setpoint",
    "Geen comfortrisico's gemeld voor de komende week.": "No comfort risks reported for the coming week.",
    "Wat elk profiel deze week zou kosten": "What each profile would cost this week", "Wat elk profiel zou kosten": "What each profile would cost",
    "Wat elk profiel nu zou doen": "What each profile would do now", "komende 36 u · klik op een rij om dat profiel te kiezen": "next 36 h · click a row to choose that profile",
    "komende 36 u": "next 36 h", "Aanbevolen EV laadvensters": "Recommended EV charging windows", "aanbevolen laadvensters": "recommended charging windows",
    "Nog geen EV-laadvensters voor de komende 7 dagen.": "No EV charging windows for the next 7 days yet.",
    "Batterijplan 7 dagen": "Battery plan 7 days", "Eilandbedrijf per uitvalsdag": "Island operation per outage day",
    "Eilandbedrijf (als het net nu wegvalt": "Island operation (if the grid fails now", "Bruikbaar in batterij": "Usable in battery",
    "Batterij + zon (p10), met verwarming": "Battery + sun (p10), with heating", "Batterij + zon (p10), zonder": "Battery + sun (p10), without",
    "geen batterij": "no battery", "zonder batterij €": "without battery €", "Thuisbatterij": "Home battery", "Batterij": "Battery",
    "Koufront gedetecteerd in de vooruitblik (sterkte": "Cold snap detected in the outlook (strength",
    "Koufront gedetecteerd in de vooruitblik: p10 zakt tot": "Cold snap detected in the outlook: p10 drops to",
    "K kouder dan nu). Het MPC-plan rekent daarom verder vooruit en waardeert warmte in het huis": "K colder than now). The MPC plan therefore looks further ahead and values heat in the house",
    "aan het eind van de horizon hoger (voorverwarming vóór het koufront).": "at the end of the horizon higher (pre-heating before the cold snap).",
    "verwachting voor alle 7 dagen": "forecast for all 7 days", "verw. per dag p10": "exp. per day p10", "spreiding week-kWh: weer": "spread of week kWh: weather",
    "besparing deze week": "saving this week", "Verwachte besparing": "Expected saving", "Band per bron": "Band per source",
    "Hoe betrouwbaar is de band?": "How reliable is the band?", "Stroom per dag om": "Electricity per day at", "uitval op": "outage on",
    "autonomie p10": "autonomy p10", "autonomie p50": "autonomy p50", "coast p10": "coast p10", "coast p50": "coast p50",
    "Net na PV (p50": "Grid after PV (p50", "°C zonder verwarming": "°C without heating", "kWh per dag": "kWh per day",
    "kWh met MPC": "kWh with MPC", "Totaal verbruik huis (warmtepomp + tapwater + EV + basislast": "Total house consumption (heat pump + hot water + EV + base load",
    "W per uur (ev_max_w).": "W per hour (ev_max_w).", "Per profiel: de eerste": "Per profile: the first",
    "u uit de uurlijkse profielvergelijking, daarna het normale schema van vorige week.": "h from the hourly profile comparison, then last week's normal schedule.",
    "Na de eerste volle dag verschijnt hier de vergelijking (verwarming, zonder tapwater).": "After the first full day the comparison appears here (heating, without hot water).",
    "ct per kWh. Spreiding ±": "ct per kWh. Spread ±", "W (spreiding daggemiddelde storing vorige week": "W (spread of last week's daily mean disturbance",
    "nog geen vergelijking": "no comparison yet", "zonder tapwater": "without hot water", "kWh extra": "kWh extra",
    // goals
    "Profiel": "Profile", "Luchtkwaliteit": "Air quality", "Comfortklasse (ATG": "Comfort class (ATG", "Nachtverlaging": "Night setback",
    "Ruim": "Generous", "Normaal": "Normal", "klasse": "class", "Klasse": "Class", "toegestaan": "allowed", "niet onder": "not below",
    "Nacht vanaf": "Night from", "Nacht tot": "Night until", "Niet kouder dan": "Not colder than",
    "MPC mag in dit venster tot deze grens zakken als dat loont; per zone te overschrijven met night_min in apps.yaml.": "MPC may drop to this limit in this window when it pays off.",
    "Begin en eind zijn gelijk: er is geen nachtvenster.": "Start and end are equal: there is no night window.",
    "°C is erg laag (beginwaarde van de schuif?).": "°C is very low (initial slider value?).",
    "Eigen gewichten": "Own weights", "Ruimte onder setpoint": "Room below setpoint", "Lucht": "Air", "kWh of euro": "kWh or euro",
    "Rust": "Calm", "Eigen zon benutten": "Use own sun", "Pendelen": "Cycling", "MPC stuurt ook": "MPC also controls",
    "Hoeveel K MPC onder je setpoint mag komen (nooit onder de ATG-ondergrens als je de kamer warmer houdt).": "How many K MPC may go below your setpoint (never under the ATG lower limit if you keep the room warmer).",
    "Wat het je waard is om niet onder de band te komen, per K²·u.": "What it is worth to you not to drop below the band, per K²·h.",
    "Per 100 ppm·u boven het CO2-doel.": "Per 100 ppm·h above the CO2 target.",
    "0 = zo weinig mogelijk kWh, 1 = zo weinig mogelijk euro's op de dynamische prijs.": "0 = as few kWh as possible, 1 = as few euros as possible on the dynamic price.",
    "Per start van de warmtepomp; hoger = langer doordraaien, minder pendelen.": "Per heat pump start; higher = longer runs, less cycling.",
    "Stroom tijdens een verwacht PV-overschot telt als terugleverprijs. 0 = uit.": "Electricity during an expected PV surplus counts at the feed-in price. 0 = off.",
    "Minder pendelen is een doel via": "Less cycling is a goal via", "gewicht per start": "weight per start", "bij Eigen zelf te kiezen": "choose yourself with Custom",
    "De kolom \"starts\" in de tabel hieronder laat zien wat elk profiel doet.": "The \"starts\" column in the table below shows what each profile does.",
    "De engine past het per cyclus (±kwartier) toe.": "The engine applies it per cycle (±quarter hour).", "jouw schuiven": "your sliders",
    "Ventilatie": "Ventilation", "Boilertemperatuur": "Boiler temperature", "Zonwering living": "Blinds living room",
    "Zomer & koelen": "Summer & cooling", "Geen ventilator of zonwering ingesteld.": "No fan or blinds configured.",
    "Geen koelstatus beschikbaar (geen sensor.mpc_cooling en geen extras.cooling in sensor.mpc_heating_plan). Stel koeling in via de integratie-opties (stap Koelen).": "No cooling status available. Set up cooling in the integration options.",
    "Koelen onder dauwpunt": "Cooling below dew point", "toegestaan (vereist ventilatoren op de convectoren": "allowed (requires fans on the convectors",
    "Sub-dauwpunt staat aan maar de convector-ventilatoren lijken uit: MPC valt terug op niet-condenserend koelen.": "Sub-dew-point is on but the convector fans seem off: MPC falls back to non-condensing cooling.",
    "Opbouw van de kosten": "Cost breakdown", "Energie": "Energy", "Totaal": "Total", "normaal €": "normally €",
    "Comfortband en lucht": "Comfort band and air", "Lopend gemiddelde buiten": "Running mean outdoor", "Lopend gemiddeld buiten": "Running mean outdoor",
    "ATG-grenzen klasse": "ATG limits class", "Comfort onder de band": "Comfort below the band", "Onder setpoint, binnen band": "Below setpoint, inside band",
    "per K²·u": "per K²·h", "per K·u": "per K·h", "per 100 ppm·u": "per 100 ppm·h", "Ventilatorcurve": "Fan curve",
    "% dynamisch": "% dynamic", "K (ondergrens nooit onder ATG als je de kamer warmer houdt": "K (lower limit never under ATG if you keep the room warmer",
    "doel": "target", "ppm, max": "ppm, max", "K·u onder band": "K·h below band", "K·u onder setpoint": "K·h below setpoint",
    "K·u te warm": "K·h too warm", "ppm·u boven doel": "ppm·h above target", "Berekend": "Calculated", "elk uur": "every hour",
    "Nog geen profielvergelijking beschikbaar (wordt elk uur berekend).": "No profile comparison yet (calculated every hour).",
    "Nog geen doelen-data (HACS publiceert plan/health, geen goals-profiel).": "No goals data yet.",
    "Groen = beste waarde in die kolom.": "Green = best value in that column.",
    "De andere profielen krijgen één optimalisatieronde vanuit het actieve plan; kleine verschillen zijn dus indicatief.": "The other profiles get one optimisation round from the active plan; small differences are indicative.",
    "Presence": "Presence", "Aanwezigheid — gemeten en voorspeld": "Presence — measured and predicted", "personen in HA": "persons in HA",
    "iemand thuis": "someone home", "niemand thuis": "nobody home", "geen person.* entiteiten": "no person.* entities",
    "bij afwezigheid": "when away", "bij afwezig": "when away", "bij afwezigheid gaan alle setpoints": "when away all setpoints go",
    "Afwezigheid": "Away", "Ruimte": "Room", "Instellingen": "Settings", "status": "status", "entiteit": "entity",
    "aanwezig": "home", "afwezig": "away", "voorspeld": "predicted", "massafactor": "mass factor",
    "MPC zoekt elk kwartier het plan met de laagste totale kosten.": "Every quarter hour MPC looks for the plan with the lowest total cost.",
    "Alles telt in euro's: energie volgens de prijs, en comfort, luchtkwaliteit en rustig draaien met het gewicht dat bij je profiel hoort.": "Everything counts in euros: energy at its price, and comfort, air quality and calm running with the weight of your profile.",
    "Je setpoints blijven je voorkeur; het profiel bepaalt hoeveel ruimte MPC eromheen krijgt.": "Your setpoints stay your preference; the profile decides how much room MPC gets around them.",
    "minste kWh, bredere band, rustig": "fewest kWh, wider band, calm", "minste euro's op de dynamische prijs": "fewest euros on the dynamic price",
    "dicht bij je setpoint, ruime lucht": "close to your setpoint, generous air", "stroom uit eigen PV telt als goedkoop": "own PV power counts as cheap",
    // learning
    "Model-leermodus": "Model learning mode", "Fit nu": "Fit now", "Vorig model terugzetten": "Restore previous model", "Huis scannen": "Scan house",
    "Leermodus": "Learning mode", "1 dag": "1 day", "3 dagen": "3 days", "Start leermodus": "Start learning mode", "Leermodus stoppen": "Stop learning mode",
    "Geleerd uit de data": "Learned from the data", "Leermodus & autoleermodus": "Learning mode & auto-learning", "Autoleermodus": "Auto-learning",
    "Master geeft vrij": "Master releases", "master geeft vrij": "master releases", "Master-setpoint": "Master setpoint", "Thermostaat": "Thermostat",
    "nog niet bepaald (na de nachtelijke fit": "not determined yet (after the nightly fit", "nog niet bepaald": "not determined yet",
    "nog niet gemeten (na de eerste fit met warmtepompdata": "not measured yet (after the first fit with heat pump data",
    "bij warmtevraag eigen temperatuur (of huisgemiddelde) +": "when heat is needed own temperature (or house average) +",
    "uit de geleerde vrijgave: x90 + 0,3": "from the learned release: x90 + 0.3", "vast, tot de vrijgave geleerd is": "fixed, until the release is learned",
    "hoogste zone +": "highest zone +", "minimaal eigen temperatuur +": "at least own temperature +", "K als er warmte nodig kan zijn": "K when heat may be needed",
    "houdt": "holds", "K onder setpoint": "K below setpoint", "kwartieren": "quarters", "Zon per PV-watt": "Sun per PV watt",
    "W raamwinst per W PV (per uur geleerd": "W window gain per W PV (learned per hour", "% van de zonnewinst door de ramen": "% of the solar gain through the windows",
    "Status": "Status", "Dagbudget": "Daily budget", "Vandaag": "Today", "Amplitude": "Amplitude",
    "Aan: laag-amplitude variatie (±": "On: low-amplitude variation (±", "× de sessie-amplitude), zolang MPC stuurt; de nachtelijke fit pikt de data op. Een handmatige sessie draait op volle amplitude.": "× the session amplitude) while MPC controls; the nightly fit picks up the data. A manual session runs at full amplitude.",
    "Uit: zet hem aan met de schakelaar hieronder.": "Off: turn it on with the switch below.",
    "Sterkte van de variatie, 1,0 = de amplitude van een handmatige sessie. Standaard 0,25.": "Strength of the variation, 1.0 = the amplitude of a manual session. Default 0.25.",
    "Maximale leerkosten per dag; daarna pauzeert de autoleermodus tot morgen. Standaard € 0,15.": "Maximum learning cost per day; then auto-learning pauses until tomorrow. Default € 0.15.",
    "kwartieren gevarieerd": "quarters varied", "gehalveerd": "halved", "overgeslagen": "skipped", "overgeslagen om comfort": "skipped for comfort",
    "Leerkosten": "Learning cost", "Gevarieerd": "Varied", "Leermodus-voortgang": "Learning progress", "leermodus wacht op metingen": "learning mode waits for measurements",
    "Wacht: MPC stuurt nu niet actief (schaduw of terugval). Instelling": "Waiting: MPC is not actively controlling (shadow or fallback). Setting",
    "Autoleermodus (setpoint + aanvoer": "Auto-learning (setpoint + supply", "aanvoer": "supply", "setpoints": "setpoints",
    "vandaag": "today", "van €": "of €", "van": "of",
    "Apparaten-leermodus & ventilator-banden": "Appliance learning & fan bands", "Apparaten-leermodus nog niet beschikbaar": "Appliance learning not available yet",
    "Ventilator-banden": "Fan bands", "Accepteren": "Accept", "Verwerpen": "Reject", "Herstellen": "Restore", "nu scannen": "scan now",
    "Herscan apparaten": "Rescan appliances", "voorstellen": "proposals", "geaccepteerd": "accepted", "koppelingen": "links", "geen koppelingen": "no links",
    "Nog geen voorstellen of koppelingen.": "No proposals or links yet.", "▲ verwarmt": "▲ warms", "▼ koelt": "▼ cools",
    "metingenteller voortgang": "measurement counter progress", "/uur · analyse vanaf 160": "/hour · analysis from 160", "verzamelt": "collecting",
    "Vorig model": "Previous model", "Er is nog geen vorig model": "There is no previous model yet", "Zet het model van": "Restore the model of",
    "het resultaat verschijnt bij Gebeurtenissen (een fit duurt ongeveer een minuut).": "the result appears under Events (a fit takes about a minute).",
    "Loopt de ruimtes en entiteiten in Home Assistant langs en werkt huis.yaml bij (bestaande kamers blijven zoals ze zijn": "Goes through the areas and entities in Home Assistant and updates the house description (existing rooms stay as they are",
    "Laatste fitpoging": "Last fit attempt", "niet overgenomen, validatie": "not accepted, validation", "Afgewezen refits op rij": "Rejected refits in a row",
    "moet ≥ 5 % beter zijn, of ≥ 10 % in de gesloten lus). Thermostaat-offsets en zonverhouding zijn wel bijgewerkt.": "must be ≥ 5 % better, or ≥ 10 % in the closed loop). Thermostat offsets and sun ratio were updated.",
    "gesloten lus": "closed loop",
    // RC network, parameters
    "RC-netwerk van het huis": "RC network of the house", "Klik op een knoop": "Click a node", "Inzoomen": "Zoom in", "Uitzoomen": "Zoom out",
    "Balk in elke zone: bronnen naar rechts, putten naar links. Knijp of scroll om in te zoomen, sleep om te schuiven.": "Bar in each zone: sources to the right, sinks to the left. Pinch or scroll to zoom, drag to pan.",
    "Alle gefitte weerstanden en capaciteiten van het RC-model, met de warmtestroom nu": "All fitted resistances and capacities of the RC model, with the heat flow now",
    "Alle parameters, R's en C's staan in tabvorm op het tabblad Parameters.": "All parameters, R's and C's are in table form on the Parameters tab.",
    "Hetzelfde model als op het tabblad RC-netwerk, maar dan in tabelvorm.": "The same model as on the RC network tab, in table form.",
    "Sleutelgetallen model": "Model key figures", "Prestatie: waar staat dit huis?": "Performance: where does this house stand?",
    "Weerstanden (R": "Resistances (R", "Capaciteiten (C) per knoop": "Capacities (C) per node", "Verloop gefitte parameters": "History of fitted parameters",
    "Alle gefitte parameters over alle fits (elke nacht en na \"Fit nu\"), als sparkline met huidige waarde en bereik.": "All fitted parameters over all fits (every night and after \"Fit now\"), as a sparkline with current value and range.",
    "Transmissie H_tr": "Transmission H_tr", "Ventilatie H_vent": "Ventilation H_vent", "Totaal incl. ventilatie": "Total incl. ventilation",
    "Thermische tijdconstante C/H": "Thermal time constant C/H", "Tijdconstante τ C/H": "Time constant τ C/H", "Capaciteit C (som": "Capacity C (sum",
    "Rendement t.o.v. Carnot": "Efficiency vs Carnot", "Warmtepomp: rendement t.o.v. Carnot": "Heat pump: efficiency vs Carnot",
    "Gevelfactor k_env": "Facade factor k_env", "Vloer naar kruipruimte H_floor": "Floor to crawl space H_floor", "Plafond/dak Hc": "Ceiling/roof Hc",
    "Vloer tussen massa's H_slab": "Slab between masses H_slab", "Lucht-massa begane grond Hm0": "Air-mass ground floor Hm0",
    "Lucht-massa verdieping Hm1": "Air-mass upper floor Hm1", "Binnenmuur begane grond K0": "Inner wall ground floor K0",
    "Binnenmuur verdieping K1": "Inner wall upper floor K1", "C lucht (gem.": "C air (avg.", "C massa begane grond": "C mass ground floor",
    "C massa verdieping": "C mass upper floor", "Zonfactor (som": "Solar factor (sum", "Interne winst kI": "Internal gain kI",
    "Warmteverlies model": "Model heat loss", "Transmissie model": "Model transmission", "Gemeten H (referentie": "Measured H (reference",
    "Warmteverlies per m² vloer (incl. ventilatie": "Heat loss per m² floor (incl. ventilation", "Vloeroppervlak": "Floor area",
    "Gevel Rc": "Facade Rc", "Dak Rc": "Roof Rc", "Vloer Rc": "Floor Rc", "Ramen U": "Windows U", "indicatieve klassen": "indicative classes",
    "Modelkwaliteit: validatiefout 24 u": "Model quality: validation error 24 h", "Validatiefout": "Validation error",
    "Validatiefout 24 u": "Validation error 24 h", "Validatiefout 6 u": "Validation error 6 h", "Modelfout per zone": "Model error per zone",
    "Model in gebruik": "Model in use", "Stooklijn (gemeten": "Heating curve (measured", "Stooklijn (standaard": "Heating curve (default",
    "COP mediaan": "COP median", "afgifte R²": "emitter R²", "bruikbare kwartieren": "usable quarters", "bruikbaar (warmte aan": "usable (heat on",
    "Warmtepompfit": "Heat pump fit", "η Carnot warmtepomp": "η Carnot heat pump", "Warmtepomp elektrisch": "Heat pump electric",
    "Het model wordt elke nacht opnieuw gefit op de laatste dagen en alleen overgenomen als het de laatste": "The model is refitted every night on the last days and only adopted if it predicts the last",
    "2 dagen beter voorspelt. Kleine afwijkingen vangt het Kalman-filter op als warmtestoring per zone.": "2 days better. Small deviations are absorbed by the Kalman filter as a heat disturbance per zone.",
    "gevel / ramen": "facade / windows", "vloer / plafond": "floor / ceiling", "vloer tussen": "floor between", "vloer tussen massa's": "floor between masses",
    "dak (buiten": "roof (outside", "plafond naar zolder": "ceiling to attic", "Kruipruimte / bodem": "Crawl space / ground", "Zolder / dak": "Attic / roof",
    "Dak (buiten": "Roof (outside", "zonnewinst ramen": "solar gain windows", "interne warmte": "internal heat", "constant (b": "constant (b",
    "warmtebalans nu": "heat balance now", "netto (opwarmen +, afkoelen −": "net (warming +, cooling −", "in model": "in model",
    "telt mee in het model": "counts in the model", "Massa begane grond": "Mass ground floor", "Massa verdieping": "Mass upper floor",
    "Buiten": "Outside", "T buiten": "T outside", "Weer": "Weather", "τ uur": "τ h",
    // health
    "Niveau": "Level", "Controles": "Checks", "Nog geen controles.": "No checks yet.", "Gebeurtenissen": "Events", "Nog geen gebeurtenissen.": "No events yet.",
    "Handmatige overrides": "Manual overrides", "Databronnen (historie": "Data sources (history", "Dekking": "Coverage", "Naam": "Name",
    "Nog geen entiteiten of databronnen.": "No entities or data sources yet.", "Weekhistorie nog niet geladen — wordt na de eerste cyclus uit de recorder gehaald.": "Week history not loaded yet — it is fetched from the recorder after the first cycle.",
    "Dekking per reeks over de laatste": "Coverage per series over the last", "dagen (recorder": "days (recorder", "min geleden opgehaald.": "min ago fetched.",
    "Warmte voor de fit": "Heat for the fit", "gemeten warmtepompvermogen": "measured heat pump power", "elektrisch vermogen × COP": "electric power × COP",
    "ventielstanden × nominaal vermogen": "valve states × nominal power", "klepstand × nominaal vermogen": "valve state × nominal power",
    "Kopieer diagnoserapport": "Copy diagnostic report", "selecteer alles en kopieer handmatig (Ctrl+C": "select all and copy manually (Ctrl+C",
    "Wil je hulp bij de configuratie? Kopieer het rapport en plak het in een AI-assistent of op een forum:": "Want help with the configuration? Copy the report and paste it into an AI assistant or a forum:",
    "het bevat de gemeten feiten, zodat er niet gegokt hoeft te worden.": "it contains the measured facts, so nobody has to guess.",
    "Instellingen die meedoen": "Settings in use", "niet ingesteld": "not configured", "niet actief": "not active", "niet van toepassing": "not applicable",
    "nog geen data": "no data yet", "geen data": "no data", "nog niet": "not yet", "Terugval": "Fallback", "normaal (vangnet": "normal (safety net",
    "MPC stuurt": "MPC controls", "Schakelt": "Switches", "wissels vandaag": "switches today", "Tijdvenster": "Time window",
    "Nog geen metingen — de historie bouwt zich op (een week bewaren).": "No measurements yet — the history is building up (keep a week).",
    "zeer goed": "very good", "min oud": "min old", "s geleden": "s ago", "volgende cyclus over": "next cycle in", "wacht op de volgende cyclus": "waiting for the next cycle",
    "actief (wacht op de volgende cyclus": "active (waiting for the next cycle",
    // house page
    "Huisscan": "House scan", "Weergave": "View", "Bediening": "Controls", "Vandaag": "Today",
    // single words (whole words only)
    "gemeten": "measured", "verwacht": "expected", "kosten": "cost", "dag": "day", "dagen": "days", "uur": "hour", "week": "week",
    "aan": "on", "uit": "off", "geen": "none", "Gemiddeld": "Average", "Mediaan": "Median", "Ingesteld": "Set", "Ondergrens": "Lower limit",
    "Bovengrens": "Upper limit", "Passend": "Fitting", "Band": "Band", "Plan": "Plan", "Setpoint": "Setpoint", "Zone": "Zone", "Model": "Model",
    "Fit": "Fit", "Info": "Info", "Start": "Start", "Stoppen": "Stop", "Totaal": "Total", "Energie": "Energy", "Klasse": "Class", "Doel": "Target",
    "Lucht": "Air", "Ventilator": "Fan", "Thermostaat": "Thermostat", "Zonwering": "Blinds", "Temperatuur": "Temperature",
    "EV laden": "EV charging", "Boilersturing": "Boiler control", "Warmtepomp work mode": "Heat pump work mode", "Master thermostaat (vrijgave warmtepomp": "Master thermostat (heat pump release",
    "Profielvergelijking": "Profile comparison", "HAEO-plan komende 36 u": "HAEO plan next 36 h", "Hot water": "Hot water",
  };

  // NL / EN switch in the page header (or the control bar), remembered per browser
  function addSwitch() {
    const host = document.querySelector("header") || document.querySelector("#ctl .row") || document.body;
    if (!host || document.getElementById("hmLang")) return;
    const b = document.createElement("button");
    b.id = "hmLang"; b.className = "chip"; b.type = "button";
    b.textContent = LANG === "nl" ? "EN" : "NL";
    b.title = LANG === "nl" ? "Switch to English" : "Schakel naar Nederlands";
    b.style.marginLeft = "auto";
    b.addEventListener("click", () => window.HM_setLang(LANG === "nl" ? "en" : "nl"));
    host.appendChild(b);
  }
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", addSwitch) : addSwitch();
  if (LANG === "nl") { window.T = s => s; return; }
  const keys = Object.keys(P).sort((a, b) => b.length - a.length);
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // phrases match anywhere; a key that is a single word only matches as a whole word
  const re = new RegExp(keys.map(k => /\s|[^\p{L}]/u.test(k) ? esc(k) : `(?<!\\p{L})${esc(k)}(?!\\p{L})`).join("|"), "gu");
  const tr = s => (s && /\p{L}/u.test(s)) ? s.replace(re, m => P[m] ?? m) : s;
  window.T = tr;
  const ATTRS = ["title", "aria-label", "placeholder"];
  const done = new WeakMap();
  function walk(root) {
    if (!root) return;
    if (root.nodeType === 3) {
      const v = root.nodeValue;
      if (done.get(root) === v) return;
      const t = tr(v);
      if (t !== v) root.nodeValue = t;
      done.set(root, root.nodeValue);
      return;
    }
    if (root.nodeType !== 1 || root.tagName === "SCRIPT" || root.tagName === "STYLE") return;
    for (const a of ATTRS) if (root.hasAttribute && root.hasAttribute(a)) {
      const v = root.getAttribute(a), t = tr(v);
      if (t !== v) root.setAttribute(a, t);
    }
    for (const c of root.childNodes) walk(c);
  }
  let busy = false;
  const mo = new MutationObserver(muts => {
    if (busy) return;
    busy = true;
    try { for (const m of muts) { if (m.type === "characterData") walk(m.target); else m.addedNodes.forEach(walk); } }
    finally { busy = false; }
  });
  function start() {
    walk(document.body);
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.title = tr(document.title);
  }
  document.readyState === "loading" ? addEventListener("DOMContentLoaded", start) : start();
})();

// NL / EN switch (header button): remembered per browser, reloads the page
window.HM_setLang = function (l) {
  try { localStorage.setItem("heatmind_lang", l); } catch (e) {}
  location.reload();
};
