# Het korrelhuis

Een proef: een 3D-speelomgeving waarin zo'n 23.000 korrels samen alle beelden van HeatMind vormen. Dezelfde korrel
hoort steeds bij dezelfde kamer (of hetzelfde apparaat) en hetzelfde uur; een ander beeld is alleen een andere ordening.

Het huis, het weer en de prijzen zijn verzonnen. De planner is een klein model dat in de browser rekent. Het is niet de
regeling van HeatMind en de pagina leest niets uit Home Assistant.

| Bestand | Inhoud |
|---|---|
| `sim.js` | warmtemodel van acht ruimten, planner, accu, auto, boiler, gewone thermostaat, 48 alternatieven, week, leerreeks |
| `zwerm.js` | de korrels met hun veren, camera, licht en tekenen (three.js 0.170.0) |
| `beelden.js` | per beeld een functie die elke korrel een plek geeft, plus labels, stromen en uitleg |
| `app.js` | toestand, bediening, tijdlijn, aanwijzen en de lus |

Openen: `python3 -m http.server` in deze map en dan `http://localhost:8000`. Three.js en het lettertype komen van een CDN.

Toetsen: 1 tot 9 beelden, spatie tijd afspelen, pijltjes een uur verder of terug, Esc terug. Slepen draait, scrollen
zoomt, shift en slepen verschuift.

## Roadmap

1. **Derde pagina in het dashboard**, naast Huis en Regeling (MPC). Gegevens uit `mpc.json` en `live.json`, bediening via
   Home Assistant, kamers en apparaten uit het eigen huis, three.js en lettertype meegeleverd, vertaald.
2. **App voor Linux (Fedora)** als RPM en AppImage: inloggen op de eigen Home Assistant, daarna dezelfde pagina live en
   op volledig scherm.
3. **Onderzoek in de app** (later): moprecont op de eigen computer, met het eigen huis als startpunt, naast de live weergave.
