# Landing page: the daylight model

**Why.** The live page has a good 3D city in its first screen, then ordinary sections, and it never
says in plain words what ThreatScope is for. The new page has to explain the product to anyone,
including the defence commission, in about a minute, and be worth remembering.

**Idea.** A security log and a 3D city are the same data seen from two angles. The page opens looking
straight down on a flat page of log text. Scrolling tips the camera and the words rise into a city.

## What the visitor sees

One 3D scene stays on screen for the whole story. Scrolling moves one camera and one clock.

| # | Chapter | Scene | Incident clock |
|---|---|---|---|
| 0 | There is an attack in here | flat log from above; the attack lines turn red | none |
| 1 | The same log, from another angle | words rise into a white model city | none |
| 2 | It starts with an email | phishing reaches Akimat Portal | 0 to 12 s |
| 3 | Then a password | three login attacks, then the portal calls out | 12 to 22 s |
| 4 | From one machine to the next | portal, gateway, data centre, registry | 22 to 33 s |
| 5 | The records leave | data goes out; 22 warnings came first | 33 to 40 s |
| 6 | The city locks up | ransomware; lights go out; night | 40 to 52 s |
| 7 | Now run it backwards | time rewinds to the first email; this is what the product is for | 52 to 9 s |
| 8 | How one line becomes a picture | city lies flat again; one line lifts off in four layers | none |
| 9 | Your turn | turn the city, scrub the incident, pick a building, open the app | visitor |

After the story, on plain ground: who it helps, a real capture of the app, what it is built with,
release notes, footer.

## Rules

- The model is white. Only the attack has colour (`#FF3D14`). Time of day follows the incident clock.
- Everyday words first; the technical term follows in smaller text.
- Numbers come from `frontend/src/ui/demoScenario.json` and the platform's own risk formula. The data is
  always described as simulated. Ordinary log lines around the attack are filler written for the page.
- The scene is a pure function of scroll position and clock, so it runs backwards exactly.
- Native scrolling. No scroll hijacking.
- Reduced motion: the scene cuts between one still pose per chapter. No WebGL: the page shows one
  picture of the scene per chapter (`landing/src/stills/`), with every caption and the clock.
- Phone: captions sit at the bottom, the scene above; fewer pixels and a smaller shadow map.
- Text contrast at least 4.5:1 in every light. English at `/`, Russian at `/ru/`, Kazakh at `/kk/`.

## Approaches considered

1. **One continuous shot** (chosen): most memorable, one idea carried through; most work.
2. 3D per section: quicker, still reads as separate blocks.
3. Pre-rendered film: polished, heavy, nothing to touch.

Look: daylight model (chosen) over the current dark neon, because most security sites look like that.

## Left out

The simulation lab, MITRE picker, severity filter, eight-capture player and quiz are removed. Their
ideas move into the story (find the attack, timeline) or are available in the app itself.
