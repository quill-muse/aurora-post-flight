# aurora-post-flight

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/quill-muse/aurora-post-flight/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/quill-muse/aurora-post-flight/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

**Aurora Post — Sky Courier** is a flight game about carrying the evening
mail across a dusk archipelago under aurora ribbons. You fly a
cream-and-teal high-wing mail plane (AP-07) over recognisable terrain —
coastline, patchwork fields, pine forest, a snow-capped peak, harbour
towns with lit windows, a lighthouse, a windmill and an observatory —
threading glowing gold rings, dropping mail low over towns, photographing
landmarks below 450 ft, and landing on four island runways to refuel and
repair. Throttle, banked turns, rudder, flaps, retractable gear, stall
buffet, fuel burn, hull damage, crosswind gusts and judged touchdowns all
matter: a sortie is a chain of decisions, and the grade at the end (S to D)
remembers how you flew it. Chase and cockpit cameras, a full instrument
HUD (compass tape, airspeed/altitude tapes, artificial horizon, minimap,
fuel/hull/throttle bars) and oscillator engine sound complete the cockpit.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

No build step and no network: `game/index.html` is plain static files
(HTML and ES modules under `game/src/`, one job per file — world, aircraft
physics, missions, rendering, plane art, HUD, input, audio). Any static
HTTP server works. Optional URL parameters: `?shot=cover|cockpit|menu|results`
opens the deterministic preset states used for the screenshots.

## Controls

- **↑ / ↓** or mouse — pitch · **← / →** or mouse — bank (banked turns turn you)
- **Shift / Ctrl**, **W / S**, or mouse wheel — throttle
- **A / D** — rudder and nosewheel steering
- **G** — landing gear · **F** — flaps (cycle) · **Space / B** — wheel brakes
- **C** — chase ⇄ cockpit camera · **P / H** — pause and pilot's notes
- **R** — restart mission · **Esc** — mission board · **M** — mute
- Mission board: click a card, or press **1–5** then **Enter**

## Missions

1. **Ring Courier Run** — thread eight gold rings from Aurora Field to
   Pine Cay, then land and stop on the strip.
2. **Timed Island Delivery** — take off, drop mail low over three towns,
   and be home on the runway inside seven minutes.
3. **Low Survey Flight** — photograph six landmarks, each shot counting
   only below 450 ft above the ground.
4. **Gusty Landing Challenge** — one crosswind approach into Aurora
   Field, judged on sink rate and centreline.
5. **Free Flight** — the whole archipelago, a full tank, no schedule.
   Land on any strip and stop for free fuel and repairs.

Flying well: slow and nose-high stalls the wing; bank to turn, throttle to
climb, pitch for speed. Landing well: gear down, flaps out, about 70 kt,
a gentle sink rate, aim for the centreline, brake to a stop.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
