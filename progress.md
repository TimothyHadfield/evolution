# Evolution Lab: progress

## START HERE
2027-01-01: shared kits updated (`online.js` e980ca45, profile 2.5.2, fx 1.0.4). In `js/app.js`: a room the kit still remembers is kept after a reload without internet (`kitRoom()`); Back while still asking a host stops asking, with no message, and the form is free again (`net.snap = null` on leaving). Checked with two headless WebKit phones on the Firebase emulator: join and leave, reload without internet, host reload right after a friend's move. Not on a real iPhone.
Read in this order: this file → `CLAUDE.md` → `docs/rules-check.md` → `docs/ideas.md` → `chat.md`.
2026-12-30 (branch `start-screen`, data-version 37, app.js ?v=37): **the site opens on a picture card per version** (Tim: match "our new catan menu"). `js/start.js` + `css/start.css` are the same files in Ticket to Ride and Checkers: change them in all three. The pictures (`js/start-art.js`) and words (`VER_SUB`) are this game's. A card opens the setup with that version; "Continue" is the game you left. `ui.cards` = the cards are showing: the table and the computers wait. URLs: nothing = the cards, `#play` = straight in (a reload in the middle of a game keeps it), an online room goes straight in. Something new over a saved game asks first (`freshStart`). Check: `node tests/start-ui.mjs [shotDir]`. leaf-ui has 1 failure ("leaf order", a sheet button below 659 px), the same without this change.
2026-12-14 (build 28): **game log + challenge games** (profile kit 2.0, copied unchanged). `logSync()` in `js/app.js` runs on every `renderPlay()`; names and per-game numbers are `LOG`/`details` in `js/evoprofile.js`. A challenge game has no Undo, hint or food odds (threat marks stay: they only read the table). Online games are now logged (not rated); not checked on live Firebase. Test: `node tests/challenge-ui.mjs <url> <outDir>`.
2026-12-01 (build 26): log lines for a player with no name read right ("You play", "Your Long Neck", not "You plays", "You’s"): `youText()` in engine.js, applied only where the log is shown. Never change the raw log wording: `game-fx.js` parses it for sounds.
Last updated: 2026-11-28 (fit pass round 3, live 9ad0a9b: every held card's name readable in its visible strip, laptop big hand in two rows; all suites green incl. leaf-ui 3/3). Round 2 (live a867d05): crowded phone at 393 now meets 10 px hand names / 12 px opponent numbers, 320x568 opponents no longer scroll; `tests/fit-ui.mjs` 15/15 with raised phone targets; leaf-ui still 1 fail, same on main). Round 1 live 15841c1. Before: 2026-11-26 (laptop table redesign, see Decisions; all suites green: engine 35, fx 10, edge 4, fluid 11, climate 32, flight 36, tutorial 9, online 8, layout 13, fluid-ui 2, leaf-ui 3, tutorial-ui 18). Older: 2026-10-28 (wave 3: leaf-trait order chosen by the owner, Videos tab in the Rules sheet). Kit sweep 2 (10-28): `_coach` 1.2.0 + `_pwa` 1.4.0 byte copies, offer `place:'auto', avoid:['[data-go="start"]']` (the `--coach-offer-bottom` override is gone; offer measured clear of the tab bar and Start at 393x659, 320x568, 659x393), pwa data-version 14, Settings 320px no sideways scroll, no `<select>`. `tests/leaf-ui.mjs` leaf-order check fails on main too ("Other order" button at y 624-684 of 659, under the fold): not fixed in the sweep.

## Goal right now
Evolution (North Star Games, base game, 2nd edition) as a site with:
- play against Easy / Medium / Hard computers or friends online;
- odds at each decision;
- study notes with points lost;
- a Lab of trait data from simulation.

Live: https://timothyhadfield.github.io/evolution/

## Status
| Part | State |
|---|---|
| End view 2026-12-09 (app.js v26, pwa 27) | Tim: "Once a game finishes, the user wants to be able to see how everything went ... or just have a picture of the board". The final-scores box covered the table (a tap outside hid it, with no way back). Now it has "See the board": the box goes away, every species in view, and the action bar shows "Game over · <result> · Show result", which brings the box back (Study, New game). Study and the Log were already there. Reset on a new game (`ui.hideOver`). `node tests/endview-ui.mjs [url] [--shots dir]` (serves itself; a real 3-player game by Hard computers; WebKit 393x659 + Chromium 1280x800): failed on the old live build, passes now. Online not tested with two browsers. |
| Deck (129 cards, 17 traits, exact food numbers) | Done, tested |
| Rules engine (2017 rulebook, Quick Play variant, 2–6 players) | Done, 35 tests |
| Computers (Easy, Medium, Hard) | Done. 2 players: Hard beats Easy 99%, Medium 73%; Medium beats Easy 77% (1,400 games). At a 4-player table against three Medium: Hard wins 52% (fair share 25%) |
| Odds (hole forecast, food needed, threat map) | Done |
| Lab (traits, pairs, "Can it eat?", food deck) | Done (600 Hard games) |
| Study (notes against Hard, score race, rounds) | Done |
| Online seats (shared `_online` layer, re-copied at 0b193d8) | Done: 7 node tests + two headless WebKit browsers played a full game with a reload mid-game, same result on both, no console errors |
| QA pass (fresh agent, 2026-10-20) | 6 findings, all fixed except: deck emptying exactly at 0 during a deal doesn't end the game that round (rule reading: there were enough cards) |
| Sound & effects (2026-10-20) | Done. `js/fx.js` (shared `_fx` copy, never edit) + `js/game-fx.js` (event map). Settings > "Sound & effects". 8 tests in `tests/fx.test.js`, 3 mutations seen failing |
| Design pass (2026-10-20) | Done. 4–6 players on phone: opponents in two compact columns, no scrolling (measured 175/175 px at 393 px). Opponent trait icons on family colours, gold phase title on your turn, red glowing prey while attacking, open trait slots, soft-hyphen trait names, bigger desktop board. Screens: scratchpad `design/evolution/before` + `after` |
| Real-table look (2026-10-20) | Done. Dark wood table seen from my seat: opponents' seats across the top (name plate, fan of card backs, food bag, mini species boards), the Watering Hole board in the middle with the draw deck (thickness shrinks) on the left and a messy discard pile on the right, my species boards in front of me (Body/Population tracks 1–6 with brown/green cubes, food tokens on the board, trait cards tucked above), my hand held as a fan. Cards at 63:88 with our own art and back. Deal = ghost backs fly from the deck; food cards turn over one by one at the reveal. Shared kit `css/table.css` + `js/table.js` (copies of `_table`, never edit). Phone sideways: hand moves to the right edge. Checked 320, 393, 659×393, 1280 |
| Edge pass (2026-10-20) | Done, live at 0c96243. 54 weird scenarios, ~60 checks, 13 failed, all fixed but one (see below). 4 tests in `tests/edge.test.js` |
| Visibility pass (2026-10-20) | Done, merged at 98f8351. Opponents, my boards and hand grow (CSS `zoom`) into empty wood, never cutting a name or species; hand no longer slides in from the left after each tap; laptop food cards no longer hide names; bigger phone food numbers. 393 px 4 players: opp cubes 14→17 px; 2 players 16→26; 1440 laptop 24→38. 6 players on phone unchanged (packed; tap a species for the big sheet). 10 tests in `tests/layout.test.mjs` (WebKit + Chrome). Shots: scratchpad `vis/evolution/before` + `after` |

| Improvement pass (2026-10-27) | Live (620e47d, 5b9f2d5, then review fixes). **Guided first game** (`js/tutorial.js` + shared `_coach`: stacked round 1 vs one Easy computer, 16 steps: food card, new species, Carnivore, Body +1, feed, attack, bag), offered once on a fresh visit, replay in Settings > How to play. **Rules sheet** in our own words (7 tabs, trait tables). **My stats** (`_profile` 1.1.0 + `js/evoprofile.js`: Easy 1200 / Medium 1410 / Hard 1580, 9 achievements, **Daily game** = you + 2 Medium, same deal for everyone). **Undo** vs computer (not Daily/guided/online). **Home-screen install + offline** (`_pwa` 1.2.0, `tools/pwa-check.mjs` 18/18). **Card art**: family scene behind each drawing + paper grain. **Key moments**: jaws close on the prey, extinction dust + "EXTINCT" (animations on + no reduced motion only). Ladder at 3/4/6 players measured, no AI change needed (see Decisions) |
| Wave 3 (2026-10-28) | **Leaf-trait order** now follows the rulebook (p.6: the owner chooses): when a person's Fertile / Fat Tissue / Long Neck orders give different results, the action bar shows "Best order" + "Other order" (a sheet listing each different result); computers take the best order. Measured: 23 of 1,944 player-reveals (300 games) are affected. **Intelligence** checked: the 2017 rulebook says "during any of their feeding turns", which the engine already did. **Videos** tab in the Rules sheet (4 YouTube videos, oEmbed-checked). No new cards/house rules (none qualify, see Rejected). Settings/iPhone checked, no gaps (see Decisions) |

| Fluid play (2026-11-09) | Live b8c3bee. New games: food card placed during your play turn (`s.fluid`); tap card → species / watering hole / discard pile (then Body, Pop or + glow); take back by tapping, Undo, or the discard-pile sheet. Guided game stays two-step. Ladder unchanged (400 games) |
| Card directions + Card info (2026-11-09) | Live 68fecfe. Icons: Symbiosis + Cooperation show →, Warning Call both sides (engine was already right). "Card info" button on a lifted card |
| Fit pass 2026-11-27 | Live 15841c1 (2026-11-28). Late game, 6 players, 5 species x 3 traits: at 393 px all 5 of my boards now on screen (5th was off), opponents one per line with no inner scroll (was 20 px), hand names 6.8→7.8 px, hand food 7.8→9.7, opponent cubes 9→9.6; laptop 1280 my traits 7.5→10+, cubes 8.1→12+, 5 boards in one row. `tests/fit-ui.mjs` 15 cases (3 states x 5 sizes), 14 failed on old code. **Round 2 (a867d05):** 393 6p hand names 7.6→10.6, hand food 9.7→13.5, opponent cubes 9.6→12, hand counts 9.6→12.8; 320x568 6p opponents' inner scroll 93→0 (cubes 6.8→8.3); 3 players / 6 species at 393 hand names 8.7→10.6. Tightened test failed 5/15 on round-1 main. **Round 3 (9ad0a9b):** overlapped hand names were cut from the left ("nbush", "nivore"); now each name sits top-right in its card's visible strip (393: 10.1 px, all 9 whole), laptop 9-card hand = two rows side by side (names 10-11.8 px, food 12.6-15). New fit-ui check (name on its own card, no mid-word split) failed 14/15 on round-2 main |
| Expansions (2026-11-09) | Live f7c6bdf. Picker "Game version": Base / Base + Flight / Climate, plus Add-ons (Promo I + II exact, extras + Promo III traits as "estimated food numbers", 6 scenarios). Flight: `js/flight.js`, 36 tests. Climate: `js/climate.js`, 9 zones, 30 events, 32 tests. Promos off under Climate. Data + sources: `docs/expansions-research.md`/`.json`. Ladder (200 games): Flight Hard>Medium 94%, Hard vs 3 Medium 71% (lopsided); Climate 65.5% / 49% |

## Edge pass: weird scenarios (2026-10-20)
Scenario list and scripts: scratchpad `edge/evolution/` (scenarios.md, layout.mjs, behave.mjs). Re-run on live: layout 32/35 ok, behave 41/41 PASS.
| Scenario | Before | After |
|---|---|---|
| Deck and discard both empty (every card in play) | game never ended | counts as deck run out; last round |
| 6 players at 320 / 393 / sideways / 640×400 | opponents scrolled | fit (`.tight` tier) |
| 6 players at 568×320 (iPhone SE sideways) | scrolled | still scrolls inside the opponents' area (only leftover) |
| Setup in phone landscape | Start / Play online cut off | two columns, fits |
| Back button with a sheet or confirm open | left the site | closes the sheet; in an online room asks "Leave this room?" |
| Reload mid-turn with planned plays | plays lost | kept (`store.game.draft`) |
| Same game open in two tabs | overwrote each other | synced by the `storage` event |
| Tab hidden while computers move | raced in background | computers wait until visible |
| Shared win not including me | named only the first winner | "X and Y share the win" |
| Discard pile with few cards | drew more cards than it held | drawn at its real size |
| Opponent with 5+ species | 5th hidden | wraps |
| 30–40-card hand | slivers only | scrolls sideways, every card readable |
| Empty hand at the food step | stuck | "No cards to place as food." + Go on |
| Emoji / 40-char names | emoji cut in half | cut by whole characters |
| Online play while offline | raw browser error, twice | "Online play couldn’t load. Check your internet." once |
| Three-way tie | — | goes to population (test) |

## Authorized next steps
- 2026-11-09 · Tim (direct go in chat): "make the card playing stage more fluid for the user so that they can choose to do any order of the playing cards, upgrading, etc. This means they can pick a card, either place it on a species, discard pile, or watering hole, or go back and take the card the placed back before they're finally done and are ready for the next phase of the game. If they discard a card from their hand, highlight species body size, population, or new species card which they need to pick. Basically keep everything the same except allow the user to choose when they place it in the watering hole" → builder on branch `fluid-play` (wt `C:/Users/timha/AppData/Local/Temp/claude/wt/evolution-fluid`): engine `s.fluid` (food card chosen inside your play turn), bots, UI with take-back sheet. Guided game stays non-fluid.
- 2026-11-09 · Tim: "Also could you build all expansion versions with flight, event cards, and varius other cards? Allow the user to choose if they're using expansion or varius versions. Make sure game machanics are still functional." → overrides the old "Rejected: Flight, Climate…" entries. Step 1: research agent writes `docs/expansions-research.md` + `docs/expansions-data.json`; step 2: an expansions builder on top of `fluid-play` once it merges.

## Standing instructions (Tim's words)
- "build regular play online with a computer or other online players for all the games and their common varients that match exactly the play of the in-person game"
- "Really work on the webdesign… art, fitting it with an iphone and computer… make sure that everything works properlly without errors"
- "Make sure to get everything right like rules and artwork and specific numbers of cards, routes, details, etc."
- "add opptional sounds you can add to the games that reflect what's happening in the game accurately as well as win celebrations, and other fun annimations to go along with everything. Just make sure everything is customizable in the settings so the user can play as preffered." (2026-10-20)
- "could you also make sure that each of the games also have a look to them so that the game (either board or card layout) looks almost identical to how the board or card layout looks like in real life, so it's easy to understand if you've already played it before, and also so it feels more like you're actually playing in real life rather than you're playing it online. Even things like how youre cards or other things are laid out infront of you, make it look like they are actual cards laid out similar to how it looks like in real life. Make the decks look like actual decks. Make the board have the same design as it does in real life with the same layouts. It should look kind of like you're looking through a camera that is connected to a user's glasses that is playing in real life (not actually, but the layout and style of everything should be similar)." (2026-10-20)
- "I've noticed the games often have good user interfaces but could be improved especially when a scenario happens that the game might've not really thought about or whatnot. Could you focus on making each game perfect especially in scenarios that the game doesn't expect or are a little weird." (2026-10-20)
- "for a lot of the games the cards or board layout is too small to easily see what's going on. Some games just need small design imporvements like filling the screen with the board view and fitting the cards and other things in the empty space, some have severe errors like TTR. Fix this so the view of what's happening and where everything is is very clear. Consider parts of the board that are dense in what's happening and if the user can reasonably see it." (2026-10-20)

## Sound map (event → sound, animation)
Driven by `EvoFx.diff(prevView, nextView, me)` on every table render, so computers and online players sound the same as on this device (theirs at 0.8 volume, never louder). My own card plays sound when I tap (they are planned locally), not again on Done.
| Event | Sound | Animation |
|---|---|---|
| New game | `shuffle`, then `cardDeal` per card | card backs fly from the deck stack into the hand |
| Deal at a round start / cards drawn for an extinct species | `cardDeal` per new card (max 7) | same fly-in |
| Food card placed at the watering hole (me on tap, others on change) | `cardSlide` | my card glides to the hole; face-down pile pops |
| Trait card played onto a species (tuck) | `tuck` (defined here) | card glides to the species, species pops |
| New species board | `place` | card glides to the +; board pops in |
| Body size / population +1 | `grow` (body lower pitch) | species pops |
| Discard a trait / Undo | `cardSlide` | — |
| Reveal: food cards (and traits) flip | `cardFlip` × food cards (max 4) | "+N"/"−N" floats on the food number |
| Plant food taken (also Long Neck, Intelligence) | `crunch` (defined here) | eater pops, "+N" floats |
| Cooperation / chain feeding | `pop`, rising pitch per extra species | each pops in turn, "+1" floats |
| Carnivore attack | `snap` (defined here) then `hit`; meat eaten = `crunch` lower | SVG jaws close on the prey (only when one attack in the step), prey shakes (or its owner's row if it died) |
| Horns | `hit` (higher, softer) | attacker shakes |
| Scavenger | `pop` | scavenger pops |
| Species extinct | `extinct` (defined here; max 2 sounds per step) | owner's row darkens, dust bursts, "EXTINCT" rises (plain red flash with animations off) |
| Starving | `miss` (max 2 per step) | — |
| Becomes MY turn (not every turn) | `turn` | phase title pulses |
| Illegal tap / rejected move | `error` | species shakes |
| Big moment (my carnivore eats 4+ meat, my species reaches 6) | `celebrate big` | sparkles at the species |
| Game over | `drumroll` while totals count up, then `celebrate win` (my colour) or `lose` | confetti / dim |
One step's sounds are squeezed into ~1.8 s (0.8 s before a result) so sound never lags the table.

## Traps
- **2026-12-30: profile kit 2.4.2 + shared `online.js` a77165e1** (build 32; a winner who leaves a finished online game keeps their name): the phone's Back closes My stats and Rules instead of leaving the site (the rules share the sheets' own history entry, `overlayOpened`/`overlayClosed`). Games between friends aren't wired here, so that part of the kit stays off.
- **2026-12-30: game-pwa kit 1.5.0** (build 30): the "New version" check no longer fires on a deploy that didn't happen. A newer server date is only a hint now; the live files must really differ (`js/pwa.js`, `sw.js`, `tools/pwa-check.mjs` copied unchanged).
- **online.js cache stamp (2026-10-27):** every import of `js/online.js` uses `?v=9e5f984d` (2026-12-16: + "Find players" button, 2-digit codes), the `_online` content stamp. After a re-copy: put the new stamp from `node ../_online/tools/stamp.mjs` there, bump the importing file's `?v=` (and pwa.js `data-version`), then `node ../_online/tools/stamp.mjs --check .` must say OK.
- Table size = `zoomTable` in `js/app.js`: CSS `zoom` on `.opps`/`.mine`/`.hand`, searched only when the screen or species counts change (`ui.zoom.key`), each try ~10 ms in WebKit. It refuses any size that cuts a name not cut at zoom 1 (`cut0`). New layout CSS must keep `tests/layout.test.mjs` green (needs Playwright in `~/.claude/tools/node_modules`, else it skips).
- `layTable` adds `.settle` to the hand around `TB.fan` so cards don't transition from x=0 on redraw. Don't remove it.
- `bank_Evolution.html` in the parent folder is a different project. Don't touch it.
- The online layer is a copy. Re-copy `_online/online.js` when `_online` changes. Never edit it here.
- In the online public view, `canPass` is always false (the view is for seat −1). The screen works it out from `feedOptions` itself.
- The game-over card (`#over`) covers only the play view, so the tabs stay usable. Tapping its dark backdrop hides it.
- Before 1.1, the computers put Carnivore on body-1 species and never grew them, so carnivores starved (Lab showed 0.03 food a round). `choosePlays` now grows a carnivore until it has prey. Watch for this if bots change.
- `js/fx.js` is a byte-for-byte copy of `_fx/fx.js`. Never edit it; re-copy it. Game sounds the library lacks go in `js/game-fx.js` `define()`.
- fx.js injects its own `.switch`/`.seg` styles; `#set-fx` rules in index.html put the site's own look back. Check Settings if fx.js is re-copied.
- fx.js before 1.0.1 moved confetti per frame, so it crawled in headless WebKit; 1.0.3 (copied here) is time-based. Keep the copy current.
- Local port 8473 is often taken by other game sites. Use another port for local serving.
- A local test server must send `charset=utf-8`, or the log shows "Youâ€™s" (GitHub Pages already does).
- Phone layout: the opps row is `minmax(0, max-content)` and the hand row takes the free space. With 4+ players, `.opps.many` (two columns) and `#game.crowd` turn on. If opponent minis grow, re-measure at 393 px with 6 players. My boards' row is `max-content` (never squeezed); the opps row gives way and scrolls instead.
- `css/table.css`, `js/table.js` and `js/fx.js` are byte copies of `_table` / `_fx` (`.gitattributes` marks them `-text`). Re-copy, never edit; check with `cmp`.
- The kit's `.tbl-flip` 3-D card shows the BACK when face up in WebKit (Chrome is fine). So food cards don't use it: `turnOver()` in app.js turns the card edge-on, swaps the face in, turns it back. `ui.reveal` keeps unturned cards face down if a computer's move redraws mid-reveal.
- The hand fan stacks each card ON the one to its right (`--z` + `!important` over the kit's z-index) so every food leaf (bottom right) stays visible.
- `fitTable()` in app.js adds `#game.tight` when `.opps` overflows on a phone; it stays on per `innerWidth x innerHeight : players` (`ui.fit.key`). Re-measure if opponent minis change.
- A hand whose fan step drops under 16 px becomes `#hand.wide` (inner `.fanrow`, sideways scroll, position kept in `ui.handScroll`).
- Sheets and confirms push a history entry (`overlayOpened`/`overlayClosed`, `ui.ovHist`, `ui.skipPop`) so Back closes them; the online screen pushes `{on:1}`. Touch popstate carefully.
- Two tabs sync via the `storage` event on `evolution:v1`; planned plays live in `store.game.draft`.
- Shared `online.js` `humanError` passes module-import failures through as raw browser text; `toast()` in app.js rewrites them. Fix belongs in `_online`.
- Deal animations start at `#deck` (game-fx.js `from`); the hand cards are hidden until their ghost lands (4 s safety unhide).
- Kit copies, never edit (`.gitattributes -text`): `js/coach.js`, `css/coach.css`, `js/profile.js`, `css/profile.css`, `js/pwa.js`, `sw.js`, `tools/make-icons.mjs`, `tools/pwa-check.mjs`. Re-copied 2026-10-27 (kitsweep): `_coach` 1.1.0, `_pwa` 1.3.0, pwa build 12, pwa-check 18/18 WebKit. The kit wraps the rules tabs itself now, so the old `.coach-rules-nav` override in index.html is gone.
- Saved-game fields (`meta()` in app.js): gid, moved, helped, recorded, daily, tut, undo. A save without `gid` is from before My stats: loaded as recorded-if-over, so it is never recorded late. Undo/Hint set `helped` (counted, not rated). Leaving after a move = a loss (`abandon()`). Guided game (`tut`) never counts.
- The tutorial deal depends on `TU.SEED = 1` and the engine/bots: `tests/tutorial.test.js` proves the Carnivore still has prey after the scripted plays. If bots or the deal change and it fails, search a new seed.
- Every build bump: `?v=` on changed scripts and pwa.js `data-version` in index.html (now 11). Leave the online.js stamp alone.
- Tests: `tests/tutorial.test.js` (9, node), `tests/tutorial-ui.mjs` (18, WebKit iPhone: full guided game, Undo, rules tabs, old saves, stale Daily), `tests/leaf-ui.mjs` (3, WebKit iPhone: leaf order choice + Undo + reload, Videos tab at 393/320), `node tools/pwa-check.mjs` (18).
- **Leaf phase (2026-10-28):** between play and feed there is a phase `leaf` while a PERSON picks the order of their leaf traits (`s.leaf[seat]` = list of different results, best first; action `{t:'leaf', k}`). Computers never stop there (engine applies the best order for them); `bots.decide` answers `{t:'leaf',k:0}` for a seat handed to a computer online. `leafChoices` tries every order of up to 6 leaf cards on a small copy (more than 6: best order only). Food cards stay face down in `leaf` (view `hidingFood`). Any new phase code must handle `leaf`.
- **Fit pass (2026-11-28):** phone `.opps.many.rows` = one opponent per line, chosen in `fitTable` when shorter than two columns (cached `ui.fit.rowsKey`). `--hmax` on `#game` (46% / 38% at 4 species / 26% at 5+) caps the laptop hand column. My boards flex (min 50px phone, 100px laptop) with container queries hiding trait icons when narrow; on the laptop `fixBoards()` in zoomTable freezes them to `--spw` per zoom, and in plus mode (hand card lifted) `.mine.plus` freezes them to the zoom-time width so the + slots don't reflow the row. Keep `tests/fit-ui.mjs` (late game, 6 players, 5 sizes; `ONLY=`, `SHOTS=`, `VERBOSE=1` prints sizes + zooms) and layout.test green after any table CSS change. Round 2: rows lines never wrap (`.ospc` nowrap); `fitTable` compares rows height scaled by `ui.fit.rowsZ` (width fit) and the phone fallback lets rows go down to that zoom (min 0.5) instead of 0.75; zoomTable on a phone first tries the hand zoom where names read 10 px (phone h cap 1.4); `handNeed` lift room stops scaling past h 1.1. Round 3: `handNames()` (after `TB.fan` in layTable) puts `#hand.lap` (name right-aligned, `--strip` width, `--tnf` font = strip / 3.22, the widest name piece "Climb-") or, when that reads under 10 px (7.5 on small screens) and two rows can hold 10 px, `#hand.rows2` (two `.fanrow` fans, `--card-w` per card, `--tnf`/`--fdf` floors). `SOFT` in app.js now breaks every long word (Am-bush, Climb-ing, De-fen-sive...): a new trait name needs its breaks there, or the strip math fails.
- Rules-sheet links sit on cream paper: `.coach-rules .vids a` is dark blue (#2a4f9e) in index.html; the site's own link colour is unreadable there.

## Decisions
- 2026-11-25 (Catan lessons wave): a game that ends while you watch stays on the table 4.5 s (2.5 s on fast), the winner's place glowing gold (inset, so the opponents' row can't clip it), then the score pad with its count-up and celebration; another player's carnivore attacking your species shows a short toast (the log line, "attacks your 1/1."). Verified by playing real end rounds in WebKit at 393×659 and 1280×720 (pad 4.57 s / 2.76 s fast after "Game over", 0 errors, no overflow).
- 2026-11-25 · Laptop table overlap fixed (Tim: "the top section with the other computers ... interlap with the watering hole plate ... looks ugly"). Cause (measured, same state in builds 1a099aa / bd3063f / e1f53ed): NOT a recent change; on desktop `zoomTable` only grew from zoom 1, so when even 1 didn't fit (3+ computers on a short/narrow window: 1024×680, 1366×650, even 1280×720 late game) the opponents scrolled/ran over the watering hole and my boards climbed into it. Now desktop shrinks all three together (0.95→0.55) until it fits, then each part grows back. New layout.test.mjs case (3 sizes) fails on e1f53ed, passes now; 13/13. app v19, pwa build 20.
- 2026-11-26 · Laptop table redesign (Tim: "evolution feels extreamly poorly designed right now with spacing and size ... So much is so tiny it's hard to read"). Laptop grid now: status / opps / hole full width, then **my boards (right-aligned) beside my hand** (hand column width follows the card count via `--hn` on `#game`), side panel 290px (230px under 1200px). Watering-hole food cards 46→62px. Zoom caps m 1.5 / h 1.3; my boards grow first. Desktop `ok()` now checks my boards + the two + buttons (104px) fit at EVERY size, and when not, only my boards shrink first (0.95→0.75) before everything shrinks: before that, tapping a hand card at 1280×800 made the + slots wrap and the opponents dropped 1.35→0.95 (caught by layout.test "tapping a hand card"). Phone layout unchanged. app v20, pwa build 21.
- 2026-11-28 · Fit pass (spacing/size only, no restyle): crowded phone table puts opponents one per line (name wraps to 2 lines) when that is shorter; my boards shrink to share one row instead of running off screen; laptop hand column narrows as my species grow so 5 boards stay in one row. Phone targets relaxed where the space isn't there (hand names ≥7.5 px, opponent pieces ≥9.5 px at 393; smaller at 320x568) — the brief's 10/12 px are met on the laptop. app v21, pwa build 22.
- 2nd edition, 2017 rulebook; the 1st printing is parked.
- Quick Play is a Settings switch, forced on at 6 players.
- One simplification left: Scavengers take meat clockwise from the attacker (can't change a result; the food bank is unlimited, reasoned).
- Meat is capped at hunger plus fat room (reasoned).
- 2026-10-28: leaf-trait order is the owner's choice (rulebook p.6), asked only when orders give different results (~1% of reveals with 2+ leaf cards); "Best order" is one tap. Intelligence stays on your own feeding turns: that IS the 2017 rulebook ("during any of their feeding turns"); the older designer post allowing any time predates it.
- 2026-10-28: all-computer games are identical to before the leaf change (300/300 same results), so the ladder stands; re-measured 2 players, 400 games each: Hard beats Easy 99%, Hard beats Medium 73%, Medium beats Easy 77%.
- 2026-10-28: practical settings already cover computer speed, sound/volume/animations/celebrations (fx kit), odds, threat marks, hints, Quick Play, name, remembered setup (opponents + level). Nothing added. 6 players measured: 393×659, 320×568 (opps 1 px), 659×393, 1280, 1440 all fit with no page scroll; first-visit coach offer sits 10 px above the tab bar at 393/320/landscape.
- Computer ladder holds at every table size (2026-10-27, 300 games each, one of X among the rest): Medium among Easy 65% / 53% / 34% at 3 / 4 / 6 players (fair 33 / 25 / 17); Hard among Medium 56% / 56% / 57%; Hard among Easy 99% / 93% / 71%. 2-player: Hard beats Medium 73%. No AI change.
- Daily game: you + 2 Medium computers, standard rules, no Undo. Online games are not recorded in My stats.

## NOT verified
- 2026-11-28 fit pass (after round 2): 393 meets 10/12 px; 320x568 with 6 players fits but small (opponent cubes 8.3, hand names 8); narrow boards' trait names should now break at the new soft hyphens (not re-measured on boards); phone hand names are right-aligned and the 3rd line ("ing") can sit over the card art; expansion trait names (Flight, Climate, promos) have no extra breaks, so in an overlapped hand they may still split mid-word; landscape crowded: my boards at zoom ~0.8; laptop hand cards overlap so most card names are half hidden (by design of the fan); watering-hole food cards still small on phone. Not seen on Tim's real phone/laptop.
- 2026-11-26 laptop redesign: when the + slots appear on a hand tap (play phase), my boards' row grows ~24px, so the watering hole shifts up a little (zoom stays; measured 1280×800). Not fixed. 1024×680 with 3 computers: opponents still smallish. Not seen on Tim's real laptop.
- 2026-11-09: fluid play, Flight and Climate on a real iPhone and in real two-phone online rooms (adapter tests only); Flight food numbers rest on one card scan (+8 rulebook samples match); 8 promo traits' food numbers are estimates; Flight games: Hard much stronger than Medium (94%) — maybe tune.
- On Tim's real iPhone (only checked in WebKit at 393 px).
- Visibility pass: zoom search time on an old/slow iPhone (laptop WebKit: median ~23 ms per redraw, worst ~330 ms on a new species count).
- A full online game between two real phones.
- Whether food numbers changed in printings after 2017.
- How the sounds actually sound (headless browsers have no audio): only checked by node tests with a fake AudioContext.
- Confetti and animations on a real iPhone (checked in WebKit at 393 px only).
- Sounds in a real two-phone online game (same diff code as local, reasoned).
- Page with storage blocked (fx.js and the app both wrap storage in try/catch; reasoned, not run).
- Real-table look on a real iPhone (WebKit at 393/320/landscape only).
- 6 players at 568×320 (iPhone SE sideways): the opponents' area still scrolls inside (by 4–41 px). All other sizes fit.
- Edge-pass Back-button and two-tab behaviour on a real iPhone (WebKit headless only); real two-phone online not rerun.
- Wave 3: the leaf-order choice in a real two-phone online game (node online-path test + local WebKit only); whether the 4 videos teach the 2nd edition exactly (titles checked, contents not watched).
- Improvement pass: home-screen install on a real iPhone (pwa-check is WebKit headless); jaws/extinction look mid-game in a real attack (shots were triggered by hand at 393 + 1440); the guided game on a real phone.

## Rejected / parked
- Flight + Climate: UN-parked and built 2026-11-09 (card data read from Tabletop Simulator saves + official rulebooks). Oceans / New World / The Beginning: separate games, not built.
- ~~1st printing deck~~: only 3 traits' old values are known.
- ~~Promo traits~~ (2026-10-28): the Biodiversity / Alone and Unafraid / Arms Race traits are digital-only (Switch app); the physical promos (Hibernation, Night Prowler) have no public food values to cross-check.
- ~~Evolution: The Beginning rules~~ (2026-10-28): a separate 88-card game whose cards play differently and include Flight traits; no public card list.
- ~~House rules~~ (2026-10-28): searched; no commonly used, documented house rule beyond the rulebook's Quick Play (already built).
