# Game lab notes

There are 16 new handmade games plus `cap-toss`. Eight Gemini 4 Neon children (thought_level medium) built them, 2 each, from the brief in `LAB-BRIEF.md`.
I reviewed every game with the checker, two screenshots (about 5 s and about 18 s into play) and a short read of the code.
The order is the `order` field in each meta.json. 1 is the top of the feed. `cap-toss` stays at 1 and was not modified.

| order | slug | product | mechanic | verdict | why |
|---|---|---|---|---|---|
| 1 | cap-toss | cap-white | flick | kept | Reference / hero game. |
| 2 | raincloud-chase | raincoat-yellow | drag-follow | kept | The user-favourite idea. Readable instantly: one uncoated person in a yellow-coat crowd, and the target dodges in later stages. |
| 3 | sponge-scrub | sponge-green | rub (drag speed) | kept | The demo game. Pans on two belts, grease HP drains with rub speed, "SPARKLING!" combos. |
| 4 | ice-catch | bottle-teal | drag-catch | kept | Ice melts as it falls, so catching it early scores more. Target raised to 380 (bot scored 377). Chilli hazard, and the bottle cycles through the variants. **Fixed:** idling scored over the target, so most cubes now drop away from the parked bottle. |
| 5 | slipper-swat | slippers-blue | flick / lob | kept | A slapstick SMACK with lead-the-target skill. **Fixed:** random input never scored, so a miss is now -5. |
| 6 | noodle-timer | noodles-cup | tap-timing | kept | 3–4 dials at different speeds and a narrowing 3:00 zone. Graded PERFECT/GOOD/SOGGY. |
| 7 | cap-gust | cap-white | tap / swipe-catch | kept | Wind blows the variant caps off heads, and you snatch them back. A quick-catch bonus rewards skill. |
| 8 | sunscreen-shield | sunscreen-spf50 | tap-aim squirt | kept | A sweeping sunbeam, and saving someone at the last moment pays more. Target raised to 420 because random taps score about 485. |
| 9 | fan-cool | fan-mini | hold / drag | kept | A wind cone over the sweatiest commuters. Fainting is a penalty. |
| 10 | sock-match | socks-stripe | tap pairs | kept | Drifting socks, and the number of colours ramps from 2 to 5. The socks are a bit small (about 40 px) but still tappable. |
| 11 | bolt-rescue | powerbank-black | flick | kept | Battery icons drain, and clutch saves are worth more. People are a little small. Target raised to 400 (bot scored 555). |
| 12 | umbrella-pop | umbrella-navy | tap-timing | kept | Telegraphed rain columns. You open the umbrella right as the rain hits. |
| 13 | rider-raincoat | raincoat-yellow | flick | kept | Coat the riders before the storm cloud. Target raised to 380 (bot scored 415). |
| 14 | bento-pack | lunchbox-bento | tap / drag-drop | kept | Conveyor of foods into the right compartment, then a "LEAKPROOF!" lid snap. The food sprites are small. |
| 15 | sock-sort | socks-stripe | drag-steer | kept | Steer each sock into its colour basket, and the baskets shuffle in later stages. Simpler than sock-match, so it sits lower in the feed. |
| 16 | slipper-hop | slippers-blue | tap / hold jump | kept | An auto-runner. The "GRIP!" on puddles sells anti-slip. It's the least novel mechanic, so it goes last. |
| 50 | bottle-pass | bottle-teal | flick colour-match | **hidden** | The runners are tiny in the back lane and the thought bubbles are hard to read. It overlaps with cap-toss (colour flick) and with ice-catch (same product). |

Products covered: all 12. At most 2 visible games per product (cap, raincoat, bottle, socks, slippers have 2).

## SDK requests (for the app agent)
1. **`api.draw.person` props / hats**: several games hand-draw helmets, hoods and chef hats on `bean`. A small set of `hat` presets (helmet, hood, chef, cap) would cut about 30 lines per game and keep the look consistent.
2. **`api.draw.product(g, x, y, s)`**: a per-product cartoon renderer (sponge, bottle, fan, slipper, etc.) would make the product look the same in every game and in AI-generated ones. Today each game redraws it differently.
3. **Checker: an "idle score" check.** Run 6 s with no input and warn if the score is ≥ 50% of `target`. That's how the ice-catch bug was found (by eye).
4. **Checker: flag `target` < the random-bot score**, so targets stay meaningful (bolt-rescue, sunscreen-shield, rider-raincoat, bottle-pass needed bumps).
