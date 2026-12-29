# Decisions and Session Log

## 2026-11-18 — Discovery and first corrections

- **Repository:** `main` at `4371e59`; changes remain local and unpushed.
- **Scope searched:** the current portfolio checkout and bounded name searches in the standard `~/projects`, `~/dev`, and `~/code` roots. No related project repository paths were returned; no broader folders were scanned.
- **Phase 0 findings:**
  - The build generates `/` and `/404.html`; there is no `/explore/` route. The README's Aero Explorer walkthrough was stale, and a local request to `/explore/` returned 404.
  - Project-card links ignored `linkLabel`, so the HVAC Express live-site link was presented as `OPEN SOURCE`.
  - WayBionic's local UI includes a scripted stale/future-state sample lab and a lazy-loaded browser-only 3D simulation. Neither connects to ROS or sends hardware commands.
  - The BlackBox browser demo hashed changing DOM text, displayed truncated hashes, and labeled a mutation without verifying against a stable baseline. Its interface did not clearly explain the limits of the illustration.
  - The two existing mock RViz captures were JPEG bytes under `.png` names and exposed a machine-local path in their title bars. The working copies were cropped to remove that title bar and re-encoded as PNG; the remote version has not been changed.
  - No `docs/` directory existed in the checkout. This log and `asset-register.csv` record sanitized repository-relative references only.
- **Implemented locally:**
  - Project-card links now use authored labels; recruiter actions expose the existing GitHub and LinkedIn destinations alongside resume, email, and the tour.
  - WayBionic's mock/simulation boundary is explicit in the project window.
  - The BlackBox interaction now hashes fixed event records, verifies later edits against an in-memory baseline, reports the first mismatching event, and describes its security limitations.
  - DOM containers use `replaceChildren()`, and the window animation stagger uses `sibling-index()` with the prior `:nth-child()` timings as a fallback.
  - README route claims now reflect the generated routes.
- **Baseline:** Node `v22.23.3`, npm `10.9.9`; dependencies were already installed, so `npm ci` was not run. `npm run check` passed with 0 errors, 0 warnings, and 0 hints. `npm run build` passed and emitted the existing >500 kB chunk advisory.
- **Browser QA:** Firefox was installed for interactive testing. The integrated browser verified BlackBox baseline/mutation/restoration states, the WayBionic evidence boundary and image loads, stale/future diagnostics, recruiter links, command palette, calendar, calculator, and 320/390 px layouts without document-level horizontal overflow.
- **Evidence/permissions still needed:** WayBionic team approval for public screenshots/video; current resume approval/freshness; retained training runs before publishing performance claims; hardware validation before claiming Aircade motion controls work end-to-end.
- **Next task:** continue case-study improvements only where local source or permission-cleared evidence supports the claims; retain local-only changes until explicitly approved for publication.

## 2026-11-18 — Keyboard and terminal follow-up

- **Issue found:** with both Calculator and Terminal open, the document-level calculator key handler intercepted Enter regardless of focus. The terminal form also lacked a submit button, so Enter could not trigger its command handler through native implicit form submission.
- **Fix:** calculator keyboard controls now run only when the event target is inside the Calculator window. The terminal has an accessible, visible `RUN` submit button and supports Enter-to-submit while preserving the existing command handler.
- **Verification:** in the integrated browser, with both windows open, Calculator keyboard input `1 + 2 Enter` displayed `3`; Terminal `help` submitted with Enter, `about` submitted with the `RUN` button, and the input cleared after submission. `npm run check` passed with 0 errors, warnings, or hints; `npm run build` passed with the existing >500 kB chunk advisory; `git diff --check` passed.
- **Dev-server note:** browser navigation produced an existing Vite `Outdated Optimize Dep` 504 for the Three.js development dependency. It did not prevent the tested form interactions or successful production build.
- **Deployment:** all changes remain local; nothing was pushed or deployed.

## 2026-11-18 — Project case-study expansion

- **Content source:** the eight existing Markdown project records already contain problem, system, decision, and next-step fields. The portfolio now exposes those fields in a native, keyboard-operable case-study disclosure on every project card, showing in-progress systems as **CURRENT DESIGN** rather than implying completion.
- **Link and claim cleanup:** the Rover card now uses the source link already present in its project window. The BlackBox card summary describes it as a local-first evidence recorder without asserting that the ongoing project is already secure.
- **Implementation:** shared case-study markup lives in `src/pages/index.astro`; styling lives in `src/styles/global.css`; Rover and BlackBox card metadata are in `src/content/projects/autonomous-rover.md` and `src/content/projects/physical-ai-blackbox.md`.
- **Verification:** generated HTML contains eight case-study disclosures and the Rover source link. Browser QA confirmed a project disclosure opens with Enter, definitions remain within the card at 390/320 px (with subpixel rounding only), and those widths have no document-level horizontal overflow. `npm run check`, `npm run build`, and `git diff --check` passed; the build retains its existing >500 kB chunk advisory.
- **Evidence boundary:** no new project metrics, completion claims, team artifacts, or training results were added. Source repositories, permission-cleared media, and current resume approval remain open evidence tasks.
- **Next build increment:** strengthen project-specific engineering narratives only when corroborated by authorized source code or approved records; make the existing status/architecture fields more precise where needed.

## 2026-11-18 — Source-backed project detail

- **Teach to Game:** checked the public repository README, `learner/runner_training.py`, and its training test. The project record now describes the Gymnasium/Stable-Baselines3 PPO runner, CSV episode logs, deterministic evaluation, and seeded random baseline; the test's target is not presented as a measured result.
- **Snake demo boundary:** the portfolio's 9×9, 72-state tabular Q-learning widget is explicitly distinguished from the repository's Python PPO runner. Its disclosure documents the three relative actions, update settings, reward components, 80-step cap, and that the displayed mean is from the final 10 training episodes—not held-out evaluation—and is not persisted.
- **Soccer Intelligence:** checked the public repository's event pipeline, state aggregation, bounded Poisson-style estimate, evidence-linked insights, tests, and optional Event Hubs adapter. The project record marks input as synthetic and estimates as uncalibrated; no real-match accuracy claim is made.
- **WayBionic:** refined the project record to describe the five-joint RViz digital twin, simulation-default drive path, and monitoring-only mock/live diagnostics panel. It separates commanded/estimated motion from measured physical feedback.
- **Aircade:** added the ninth project using the public team repository and its source/pitch materials. The record describes the five browser games and the Swift CoreMotion/WebSocket components as prototype scope; end-to-end motion control remains explicitly unvalidated and keyboard play remains the reliable fallback.
- **Implementation:** added the `PROTOTYPE` status and updated archive counts; aligned the Teach to Game and Soccer project windows with their evidence limits; documented content provenance and boundaries in README. Existing card contribution summaries remain visible alongside the expanded case-study details. No external project code or media was copied.
- **Validation:** `npm run check` passed with 0 errors, warnings, or hints; `npm run build` passed with the existing >500 kB chunk advisory; `git diff --check` passed. Generated HTML assertions confirmed nine project cards/disclosures and current counts. Playwright browser checks verified keyboard operation of the Aircade and Snake disclosures, Aircade/Soccer/Teach to Game evidence boundaries, no document overflow at 390 px, and zero page errors.
- **Release:** portfolio changes were pushed to `origin/main` as `8bbfa07`, followed by this release note. Hostinger initially served the October 28 build, then updated to a November 18 build. A live HTML check confirmed the nine-item archive, Aircade prototype scope, Snake method disclosure, and Soccer model caveat. The repository has no GitHub Actions workflows or GitHub Pages deployment configured; the observed redeploy was handled by the external Hostinger connection.

## 2026-11-18 — Workcell redesign and content fill

- **Direction:** the main route moved from the retro AjmalOS desktop to a scrolling "Workcell" page: a robot work cell at night, safety-tape yellow for status, and telemetry cyan for live data. The classic desktop is preserved unchanged at `/os/`.
- **Signature moment:** a procedural Three.js arm in the hero tracks the pointer with closed-form IK and a live `/joint_states` readout. It is labelled as a demo arm, not the WayBionic robot.
- **New interactive panels:** a rover obstacle-avoidance re-creation (labelled as not the original Java), a Poisson outcome explorer (labelled as the model family, uncalibrated), and a GitHub activity panel that loads live data and falls back to a dated snapshot. The existing stale-state, hash-chain, Snake, and HVAC demos were re-skinned in place; Snake now reads its palette from CSS custom properties, so `/os` keeps its original look.
- **Content added (sources):** resume bullets for HVAC Express (token CSS migration, multi-domain hosting, credential remediation, SEO); coursework projects from the resume; certifications from the creative brief; SouthPoint (NASA Space Apps) and Proofly (Hack the Change) from their public READMEs, with commit counts from the GitHub contributors API (13 of 81 and 32 of 52 respectively). No metrics, outcomes, or hardware claims were added.
- **Service worker:** pages now load network-first (cache `ajmal-workcell-v4`), so returning visitors get the new build instead of a cached old page.
- **Verification:** `npm run check` reports 0 errors, warnings, or hints; `npm run build` passes. Playwright with Chromium (SwiftShader WebGL) at 375, 768, and 1440 px showed no page errors and no horizontal overflow. Reduced motion leaves all content visible, the keyboard order starts with the skip link, the Ctrl+K terminal runs commands, and `/os/` returns 200.

## 2026-11-18 — The Collection (museum redesign)

- **Direction:** the main route became a scroll-driven museum walk. A Three.js hall sits behind HTML placards; each room's picture lights, curtains, and sculpture motion wake as the visitor arrives. The palette was revised to red and black (crimson damask, ebonised wood, gilt frames) at the owner's request.
- **New evidence used:** the WayBionic old-arm URDF and STL meshes from the team's public, MIT-licensed repository; screenshots captured from local runs of Soccer Lab, SouthPoint, Aircade, Proofly, and Teach to Game, plus the live HVAC Express site; the owner's Schulich Space Rover Team Controls commits (a Damiao CAN motor integration study) for a new exhibit; and the owner's LinkedIn profile and posts. From those: the diagnostics CLI story and its 11 regression tests, the Elections Alberta and TEDxIsmaili roles, the AWS certification, hackathon teammates and events, and the plasma-blade preprint's findings.
- **Interactive exhibits:** URDF joint sliders, a hash-chain tamper control, a sun-angle slider, and a hold-to-spray wash. Kiosks hold the stale-data lab, an arm-bus planner checked against the rover study, the hash-chain demo, the Snake lab, the rover sim, the Poisson explorer, a live Ed25519 sign-and-tamper demo, and the HVAC calculator.
- **Date conflicts left for the owner:** HVAC Express start (resume Mar 2024, LinkedIn Mar 2023), UCalgary graduation (resume 2029, LinkedIn Apr 2030), and MRU Learning Peer dates (resume Feb–May 2026, LinkedIn Oct 2025–Apr 2026). The site follows the resume until these are reconciled.

## 2026-11-25 — One room per scroll, and a pocket guide for phones

- **Problems found:** rooms were 190–200vh tall and the camera only moved in the first 45% of each, so a visitor had to scroll far before a room settled. Between rooms the camera turned to look nine metres down the hall, which is where the room after next hangs, so going from room 1 to 2 briefly showed room 3. Phones ran the full Three.js hall (shadows, per-frame curtain geometry, a >500 kB chunk).
- **Navigation:** every room is one screen and a mandatory snap stop (`scroll-snap-stop: always`). Wheel, trackpad and arrow keys step exactly one room once their direction is clear, swallowing trackpad inertia; touch keeps native snapping. The archive below the hall is one large snap area, so it scrolls freely.
- **Sweep:** the hall no longer flies between rooms. It freezes the current frame, cuts to the next room off-screen and slides in over it, alternating direction (odd rooms from the right, even from the left; walking back reverses). Placard text rises in reading order and title words climb out of masks. Reduced motion cuts with no sweep or reveal.
- **Phones:** portrait or narrow screens and no-WebGL browsers get the pocket guide: photographs of the live hall captured by `scripts/capture-plates.mjs`, the same sweep in CSS, and no Three.js download. Desktop uses the photographs as a loading poster.
- **Placards:** each fits on one screen; problem, system, decision, screenshots and skills moved to a dossier drawer per room. Added an outlined room numeral, a gilt progress thread, film grain, and an entrance scroll cue.
- **Verification:** `npm run check` 0 errors, warnings or hints; `npm run build` passes (Three.js stays a separate chunk loaded only on wide landscape screens). Playwright (Chromium, SwiftShader) at 1440×900, 768×1024 and iPhone 13 showed no page errors and no horizontal overflow, and confirmed one wheel tick per room, entry from and return to the archive, keyboard steps, mid-sweep composition, and that phones request no Three.js.

## 2026-11-26 — Journey Phase 0: the feel test

- **Built at `/journey/`** (unlinked; the museum on `/` is untouched), per docs/09-JOURNEY-PLAN.md: a grey-box world with four stops (home, campus, launch pad, the Moon), the real scroll engine, cards, the trip meter, and the whole launch storyboard.
- **Scroll engine:** native scroll, Lenis smoothing, one GSAP timeline scrubbed by ScrollTrigger. A custom directional snap: one deliberate wheel tick, swipe or arrow key travels one stop either way (including the entire flight from the pad to the Moon); a tiny nudge while parked stays put. The gesture start is read in the capture phase, before Lenis applies the delta.
- **Scenes:** Earth (terrain, winding road, house, campus, pad, a ridge that hides the rocket until the bend, cloud deck), space (Earth's limb with an atmosphere glow, the Moon, a curved transfer with a flip to burn engine-first), and the Moon (cratered south-pole site, low sun, Earth in the sky). Two hidden cuts: a white-out in the cloud deck and a match on the Moon's grey surface.
- **Composition:** the scene slides aside for each card with `camera.setViewOffset`, so framings stay aimed at their subject. A negative frame delta on the first frame once blew this up; the frame clock is now clamped.
- **Verification:** `npm run check` clean; production build passes with the dev-only debug hook stripped. Playwright (Chromium, SwiftShader) at 1440×900, 1280×800, 768×1024 and iPhone 13: no page errors; wheel, keys, trip-meter clicks and touch each land on the expected stop; the no-JS page shows every card; hidden cards are inert; the current stop is announced. Real-device feel on the owner's phone is still to be checked.
- **Over budget:** world JS is about 246 KB gzipped (Three.js 185 KB + journey 62 KB) against the plan's 230 KB; to trim in Phase 5.

## 2026-11-26 — Journey Phase 1: the whole route

- **Feedback from Phase 0:** the scroll felt right, but the launch played too fast to see. The flight now has 7.5 screens of scroll and an 8-second glide per gesture (it was capped at 3.6 seconds). Each stop now sets its own glide time in `src/data/journey.ts`, scaled by how much of the drive is left; trip-meter jumps across several stops stay short.
- **Route (14 stops):** home (title), Chinook Clean, HVAC Express, the thread (three road signs), the Societies gate, WayBionic, BlackBox, the arcade lounge (Teach to Game, Aircade, Proofly), Soccer Intelligence, the rover team garage, the Mars yard, the launch pad (roadmap), SouthPoint on the Moon, and the next wing (contact) at the end of the Moon's paving. This settles the open question from the plan: the garage and the Mars yard stay separate stops.
- **Chapters:** the street (pre-dawn), the foothills under a Chinook-arch dawn with the Rockies on the western horizon, campus (morning), the badlands as the Mars analog (noon, terraced coulees, hoodoos), and the prairie pad (dusk). Terrain colour and relief come from the chapter; ridges sit inside bends so each stop appears as the road rounds it.
- **Architecture:** `world/route.ts` (roads measured in metres, fast nearest-road lookup, chapters, land heights), `world/sites.ts` (what stands at each stop, placed by stop metres), `world/earth.ts` (assembly), and the director now handles Earth drives, the flight, and a Moon drive. Framings gained `toward`, aiming part-way at a stop's site so the card's slide-aside never pushes it off screen.
- **Cards:** every card's text comes from the project records and profile data. Phones hide the "My part" line and list details to keep the scene visible.
- **Review fixes:** the flight's linear clock was on the wrong segment; a tap on touch screens could travel two stops; arrow keys stopped after clicking a dot; particles were undersized on high-DPI screens; scrollbar drags could trigger a snap; a failed world build left scroll handlers on the fallback page; plus the `.js` class now lands before first paint, rendering pauses under the page below, and a reduced-motion change reloads.
- **Verification:** `npm run check` clean; production build passes with the dev hook stripped. Playwright: every stop at 1280×800 and 390×844, drives and flight beats; one wheel tick, key, swipe or tap per stop; no-JS page readable; hidden cards inert. Building the Earth takes about 0.56 s on this machine; a candidate for a worker in Phase 5. World JS is now about 252 KB gzipped (journey 67 KB + Three.js 185 KB) against the 230 KB budget.

## 2026-11-26 — Journey Phase 2: something to do at every stop

- **Owner feedback:** the "Compressors." sign was hard to read. Each road sign's board is now sized to its word, and the three signs sit further along so the stop's framing holds all of them. Phones are parked until everything else is built.
- **Interactions (card controls drive the scene):**
  - Home: the rover's camera mast follows the cursor.
  - Chinook Clean: hold to spray; a surface cleaner washes the driveway row by row, under a trailer work light. "Dirty it again" resets it. A demo pass runs until the visitor takes over.
  - HVAC Express: a thermostat slider spins the rooftop condenser fan (labelled as an illustration); kiosk "Comfort, calculated".
  - WayBionic: four joint sliders drive the team's real URDF arm (limits from the URDF); kiosk "When fresh data goes stale".
  - BlackBox: "Tamper with record 4" runs the hash chain above the recorder; kiosk "Change one record".
  - Arcade lounge: a snake learning on a table; kiosks "Train a policy yourself" and "Sign it, then tamper with it".
  - Soccer: two expected-goals sliders redraw the scoreboard's win, draw and loss chances (Poisson, uncalibrated); kiosk "Expected goals in, outcomes out".
  - Garage: the three-motor CAN bus with data pulses; kiosk "Plan the arm bus".
  - Mars yard: the high-school rover steering around pillars by sonar; kiosk "Drop an obstacle".
  - SouthPoint: a slider swings the low south-pole sun and every crater shadow with it.
  - The next wing: "Email me" also sends a transmission, rings travelling from the dish to Earth.
- **Reuse:** the museum's sculptures (URDF arm, hash chain, snake board, motor bus, sonar rover) and all eight kiosk components are reused as-is. Kiosk styles moved from `site.css` to a shared `src/styles/kiosks.css`, and the journey maps the museum's colour names onto its own palette.
- **Review fixes:** kiosk exit animation (missing easing variable), dark text on the teal kiosk badges, kiosks wired in the no-WebGL fallback with scene-only controls hidden, tall cards scroll inside themselves on short screens, right-click can't stick the spray on, the rover's wheels and heading no longer snap at the Moon stop, 24 px trip-meter targets, card text rises 22 px (within the motion rule).
- **Verification:** `npm run check` clean; production build passes with the dev hook stripped. Playwright confirmed each control's effect in the scene (mast, arm joints, scoreboard, sun and shadows, cleaning, tamper, transmission), kiosk open, scroll-lock and animated close, the no-WebGL fallback, and taps, swipes, keys and wheel ticks per stop. The software renderer runs this scene at about 2 frames per second, so frame rate on real hardware is unmeasured; a lighter phone tier and a loading poster remain Phase 5.

## 2026-11-26 — Journey Phase 3 (the rover) and the start of Phase 4 (Calgary, textures)

- **The rover** is an original CadQuery model, `cad/rover.py` (millimetres, key dimensions at the top): rocker-bogie suspension with a differential bar, six cleated wheels on machined hubs, a body with a gold-foil band and solar deck, a finned power unit, a stereo camera mast, a high-gain dish, lamp lenses, and a stowed three-link arm. Wheels and the mast head are separate nodes centred on their pivots. The owner approved the render before it went in.
- **Export pipeline:** CadQuery's default glTF export wrote one mesh per face (1,287); a custom export with Open CASCADE's `SetMergeFaces` gives 37 meshes and keeps every moving part named, and glTF Transform's Meshopt compression brings it to 247 KB (about 127 KB gzipped), decoded by three.js's bundled decoder. `npm run models:rover` rebuilds it; STEP and STL land in the ignored `cad/out/`.
- **In the browser:** the model replaces the primitive stand-in once loaded (the stand-in remains the fallback), wheels turn by distance, the head follows the cursor at home, the lamps glow before sunrise, and the deck and foil get generated texture coordinates for their solar-cell and foil textures. Each part gets its own material (the exporter shares them by colour).
- **Calgary:** the foothills chapter became downtown Calgary: a lit skyline, the Calgary Tower with a torch the visitor can light from the road-sign stop, and the Saddledome beside the Soccer Lab (which moved there from campus). Campus gained a brick "University of Calgary" gate and a glass library. Framings now carry their own lens so the tower's top and the road signs fit one shot.
- **Banners:** the campus approach is lined with banners for WayBionic Robotics, the Schulich Space Rover Team, the UCalgary Cybersecurity Club, NASA Space Apps Calgary, Hack the Change, MRUHacks, Chinook Clean and HVAC Express, each with a simple emblem drawn for the site (not the official logos, which belong to those organisations).
- **Textures:** canvas-drawn lap siding and shingles on houses, brick on the gate, board-formed concrete on the lab and tower, and asphalt with patches and cracks on the road (which now has texture coordinates in road widths).
- **Review fixes:** cached textures are cloned per surface so each keeps its own tiling; the torch starts dark; the skyline keeps clear of the Saddledome and pitch; a ridge no longer buries downtown; cards follow the new stop order in the page; the gate lintel matches its pillars; banners face oncoming traffic; the CAD rover keeps the drive's bob.
- **Verification:** `npm run check` clean; production build passes. Playwright screenshots of all 14 stops plus the review fixes; taps, swipes, keys and wheel ticks still move one stop; no-JS and inert-card checks pass. Journey JS is about 95 KB gzipped plus Three.js; trimming remains Phase 5.
- **Deployment note:** the journey lives at `/journey/` while it is built; the homepage is still the museum. Astro 7 needs Node 22.12 or newer wherever the site is built.

## 2026-11-26 — Journey Phases 4 and 5: the art pass, quality tiers and fallbacks

- **Real Earth and Moon:** NASA's public-domain maps (the LRO colour map from SVS's CGI Moon Kit, and Blue Marble) replace the drawn ones once they load, resized to WebP (Moon 321 KB, Earth 191 KB plus a 14 KB copy for the small Earth in the lunar sky). The drawn textures stay as stand-ins until then, so a slow download costs detail, never the scene. The Moon now turns its familiar near side to the arriving rocket, tipped toward the south pole.
- **More Calgary:** the Bow River crosses the road on the way downtown, glacier-green and flowing, on a concrete bridge that follows the road's bend across the whole slanted crossing; the red helix of the Peace Bridge stands just downstream. The Olympic Oval's barrel roof rises behind the arcade lounge on campus. A house and a lamp moved off the riverbank; downtown towers keep clear of the water.
- **Post-processing (high tier):** bloom on genuinely bright light (lamps, the torch, the plume, the sun), a tilt-shift that keeps a band around the rover sharp and softens the top and bottom of the frame so Calgary reads as a model, a faint vignette, and 4x multisampling. The blur deepens while driving and eases off when parked; there is none in space. A faint studio environment gives the rover's metal and the water something to reflect.
- **Colour management fix:** the sky, atmosphere and smoke shaders now tone-map and encode like three.js's own materials. Before, without post-processing, they showed raw linear colour (a near-black sky with a hard orange band); now every tier shows the same dawn.
- **Quality tiers (`quality.ts`):** high (post, shadows, pixel ratio up to 1.75), medium (shadows, browser antialiasing, up to 1.5) and low (no shadows, 1). The first guess comes from cores, memory and whether it's a phone; the journey then watches its own frame rate (median over 90 frames or 3 seconds) and steps down, never up, when it runs under about 38 fps. `?quality=low|medium|high` pins a tier for testing.
- **Loading and fallback:** the world (three.js and the scene) is now its own chunk loaded after the page; the first-load script is about 1 KB gzipped, and the title card and a poster photograph of the driveway paint first, with the live scene fading in over its own image. Without WebGL, or if the world fails to load, every stop's card leads with a photograph of that stop. `scripts/capture-journey.mjs` re-shoots all of them from the dev server.
- **Reduced motion:** no drives. The scene shows the last stop reached and cuts to the next as its card comes up, with a short fade (rate-limited so fast scrolling never strobes). Banners, the river and the torch's flicker hold still.
- **Review fixes:** ScrollTrigger is refreshed when the world loads late (otherwise every stop mark read zero and snapping stopped); the torch's light no longer toggles the scene's light count (which recompiled every shader); a lit torch keeps flickering after you drive on; the water's bump map is read as data, not colour; the environment scene is disposed; the HVAC van's windscreen no longer flickers against its body.
- **Verification:** `npm run check` clean; production build passes. Playwright: high, medium and low tiers at several stops, the automatic step-down (high to low within seconds on the software renderer), the river, bridges and Oval from free cameras, the torch across stops, reduced-motion cuts, and taps, swipes, keys and wheel ticks still moving one stop. Real-GPU frame rates are still unmeasured here.
- **Budget:** world JS is about 103 KB (journey, GSAP, Lenis, loaders, post) plus 185 KB (three.js) gzipped, against the 230 KB plan; it now loads after first paint. Trimming three.js would mean a custom build, left for later. Earth build time is unchanged at about 0.6 s.
- **Not done:** a phone-specific pass (owner's call to leave it until the end), Lighthouse on a production deploy, and switching a "low" device that still drops frames to the photograph page.

## 2026-11-26 — The current WayBionic arm

- **Owner note:** the clubs and projects have given permission to use their files.
- **The arm:** the museum and the journey now show the team's current five-joint arm (base yaw, shoulder, elbow, and a differential wrist that pitches and rolls) from `waybionic_description` on the team's `main`, in place of the old arm. `scripts/convert-arm.py` turns the team's COLLADA meshes (4 MB of XML) into one compressed glTF per link (596 KB in all, colours kept); `npm run models:arm` rebuilds them (set `WAYBIONIC` to the description folder if `main` isn't checked out). The URDF is copied unchanged.
- **URDF reader:** loads the converted meshes in place of `.dae` references and supports mimic joints, so the differential's side gears turn with the wrist roll. Both pages share the joint list in `src/data/arm.ts`; the sliders now cover all five joints with the URDF's (provisional) limits.
- **Left for the owner:** nothing loads `public/models/waybionic-old-arm/` any more (the `/os` page's old-arm panel is text only); delete it or keep it as history.

## 2026-11-26 — The journey becomes the site

- **Owner decision:** retire the museum. The journey is now the homepage (`/`); the museum, the classic `/os` desktop and everything only they used are deleted (pages, layouts, styles, components, museum scripts, screenshots, plates, icons, the old-arm model, the PHP proxy, the plate and icon scripts). The project models the journey reuses moved to `src/scripts/journey/models/`. `/journey/` and `/os` redirect to `/`.
- **Service worker:** the old site registered a caching worker. `public/sw.js` now retires it: it clears its caches and unregisters, so returning visitors get the new site straight from the network.
- **Banners:** each club, team and business banner now carries its own logo, used with permission (Chinook Clean keeps a drawn mark until it has one). After owner feedback that the banners blocked one another, they hang two to a pole (robotics teams, clubs, hackathons, businesses) on four poles that alternate sides and alternate close and set back, each pole turned to the stop's camera.
- **Road signs:** "Compressors.", "Nozzles." and "Joints." now alternate sides of the road so none hides behind the one before.
- **Hosting:** Hostinger builds from `main` (Astro preset, `npm run build`, output `dist`, Node 22); the live site matched the last push exactly, so the missing changes were simply unpushed work.

## 2026-11-26 — Cards without scrollbars, and the phone pass

- **Owner report:** scrollbars appeared in the middle of the screen. Cause: every card briefly overflowed by the 22 px its text rises while fading in, so a scrollbar flashed at the card's edge, and the tallest cards (Soccer, WayBionic, the arcade, the launch pad, SouthPoint) overflowed on laptop-height screens. Cards now hide their scrollbar, have room for the rise, and on landscape screens up to 980 px tall use a more compact type scale with the detail lines hidden, so every card fits at 1280×600 through 1920×950. A card that still runs long scrolls and fades out at its bottom edge.
- **Phones:** cards sit in roughly the bottom half: smaller titles, the lede held to four lines, notes hidden, sliders three across. The scene shifts up by half the live card's height (measured, not guessed), using the same breakpoint as the CSS. Stops can now carry a `tall` framing for phones and portrait tablets; the road signs, Soccer Lab, WayBionic and the arcade use one to keep the rover and the site above the card.
- **Small fix:** slider readouts no longer show "-0°".


## 2026-11-29 — Phase 6 finish: Lighthouse

- **What Lighthouse measures:** its headless Chrome has no GPU, so it scores the photograph page, which is what visitors without usable WebGL get. Before: 86 performance on mobile (LCP 4.1 s) and 73 on desktop (layout shift 1.0), 95 accessibility.
- **WebGL is decided before first paint:** a tiny head script sets `gl` only for WebGL 2 on a real GPU. Software renderers (SwiftShader, llvmpipe), which manage a few frames a second, get the photograph page and never download three.js; the layout no longer switches from journey to stacked after load (the cause of the 1.0 shift). Chrome's SwiftShader doesn't trip `failIfMajorPerformanceCaveat`, so the renderer's name is checked too. `?quality=` skips both checks, for testing.
- **Fonts self-hosted** with Astro's Fonts API (`astro.config.mjs`): downloaded from Google at build time, latin only, only the weights in use, with size-matched fallbacks; the display and body faces are preloaded. No render-blocking third-party stylesheet.
- **The scroll track's height is in the markup** (`trackHeight` in `src/data/journey.ts`), so nothing below the journey jumps down when the scene loads.
- **Photographs:** the first card's loads eagerly at high priority; each has a 640 px copy for 1x desktop screens (`capture-journey.mjs` now writes both).
- **Accessibility:** the AK mark is white on red (4.7:1, was 4.1:1) and its accessible name starts with its visible text.
- **After:** 100 in performance, accessibility, best practices and SEO, on both mobile and desktop. On the 3D path (forced onto software rendering), layout shift is 0 and the title is the largest paint; the remaining blocking time is software rendering and the Earth build, which a real GPU shortens a lot but doesn't remove. The host already serves the models brotli-compressed.

## 2026-11-29 — Smoother journey, and a polish pass

- **No more hitches on arrival:** every shader for all three scenes is compiled at start (`compileAsync`, off the main thread where the browser supports it) while the poster is still up; before, each new area compiled its shaders as it came into view (20 programs at the start, 46 by the Moon).
- **Fewer draw calls:** `mergeStatic` bakes scenery that never moves into one mesh per material (the skyline, houses, the van, the gate, the library, the Saddledome, the pitch, the Oval, the Peace Bridge, the launch tower, the garage shed, the Mars yard's rock, the BlackBox cart, the tower's concrete), and `materialMaker` hands out one shared material per plain colour so identical parts can merge. The skyline alone was 6 calls per tower, twice over with shadows. Draw calls per frame fell by roughly 30 to 50% (the road-sign stop from 962 to 596, Societies from 850 to 542).
- **Softer before simpler:** when frames run slow, the journey first lowers its resolution (at most two steps, down to one pixel per CSS pixel), and only then drops a tier's effects.
- **Faster start:** the procedural Earth texture (half a million pixels of noise, a stand-in for NASA's map) is painted in idle slices after start instead of during it; building the space scene went from about 1.6 s to 25 ms, and the Moon's terrain skips craters too far away to matter (460 to 270 ms).
- **Fonts on canvas:** road signs, banners and the scoreboard read the self-hosted fonts' generated names from the CSS variables (they had fallen back to Arial after the font change).
- **Polish:** the WayBionic lab has a curtain wall of glass and a sign; the rover garage is corrugated metal with a red roller door and a team sign; Societies is framed so the banners clear the card. The photograph page (no WebGL) is a two-column road book on wide screens, each photograph beside its text and swapping sides, and its "Start the drive" now scrolls to the first stop.
- **More real:** a tiling grain over all the grass and fields, gravel shoulders and solid edge lines on the road, spruce in three tiers of boughs, parapets and rooftop plant on the downtown towers, chimneys and mailboxes at the houses, a dressed BlackBox loading dock (concrete, roll-up door, hazard-striped bumper, bay number), softer concrete weathering with form-tie holes, and fine regolith on the Moon. The sunrise skies no longer show banding rings (a percent of per-pixel dither).
- **Review fixes:** shaders are precompiled for the post-processing buffer the high tier actually draws into, including objects that start hidden, and the scene appears after at most 4 s even if compiling stalls; the first photograph is only fetched eagerly on the photograph page; merging keeps each part's own shadow flags and handles any geometry; the track height matches the timeline even if the first stop ever gets a drive; the AK mark's white is a token (`--on-signal`). The every-other-frame shadow idea was dropped: moving models (the Mars rover, the arm) cast shadows that would judder.

## 2026-11-29 — Pre-flight loading screen, and a livelier world

- **Owner request:** a loading section that says when everything is in. The pre-flight screen sits over the blurred driveway poster: a headline naming the stage in progress ("Building Calgary", "Hanging the Moon", "Warming the shaders"), a road with a little rover driving along it as the bar fills, a percentage, and a checklist that ticks as each real stage finishes (engine code, Calgary, orbit and Moon, models and photographs via three.js's loading manager, compiled shaders). The page can't scroll until it lifts on "Ready. Scroll to drive."; it never waits more than 12 seconds. It only appears where the 3D journey runs (the photograph page has nothing to wait for), and the wheels stop turning with reduced motion. The world build now pauses between stages so the screen can paint.
- **Parallax:** the camera drifts a little with the cursor and turns back toward its subject, so near things slide against far ones (hover devices only, eased, off with reduced motion).
- **Life:** wood smoke from every chimney, a flock of birds wheeling over town (wings beating, gliding now and then), and pools of sodium light on the road under each lamp, fading at dawn.
- **Trip meter:** hovering or focusing a stop's dot raises its name above it.

## 2026-12-28 — More real, same low-poly style

- **Rock that doesn't streak:** the terrain took its detail from one texture draped from above, which smeared on steep ground. `world/ground.ts` now projects it onto each facet from whichever side that facet faces, and draws the badlands' rock layers per pixel by height.
- **The Moon is dug, not painted:** real small craters with raised rims along the drive, boulders, relief from a height map instead of drawn-on spots, a finer mesh near the road, nearly black shadows, and the warm grey of the photograph from orbit.
- **Launch:** clouds and smoke are cut from fractal noise with shaded undersides; the flame is a shader (white core with shock diamonds, turbulent orange shell); smoke near the pad is lit by the engine and in flight forms at the flame's tail.
- **HVAC Express van:** cut from a side profile, with glass, wheel arches, lights, a roof ladder and the company logo. The Chinook Clean trailer has its name on it, and its work light no longer washes it out.
- **The ending is live:** "End of the road" scrolls up over the Moon (`--arrive` in `main.ts`, `ending` in `journey.ts`) while the card and trip meter fade. On phones the last stop is framed so the rover and Earth clear the text. The scene now keeps rendering there.
- **Black flashes fixed:** at the exact centre of Earth the atmosphere shader could take `pow()` of a slightly negative number; bloom spread that one bad pixel into a black frame. The input is clamped, and 67 positions across the journey now render with no invalid pixels.
- **Cost:** measured on software rendering (no GPU, the worst case) at medium quality, frames take about 5 to 10% longer on Earth stops and 25 to 35% longer on the Moon; loading time is unchanged. Not yet measured on a real phone.
- All stop photographs and posters re-shot.

## 2026-12-28 — Change of direction: realistic, not low-poly

Ajmal asked for the journey to look super realistic and said phone performance is not a priority. This replaces the low-poly rule the first pass was built under. The driveway was rebuilt first; the parts it shares with the rest of the road carry through to every stop on Earth.

- **Trees** (`world/foliage.ts`): trunks hung with photographed branches, wind, and flat pictures beyond about 28 m from the road (`scripts/bake-trees.mjs` makes them). Shrubs and real grass blades line the road.
- **Ground and road** (`world/ground.ts`, `world/surfaces.ts`): photographic PBR surfaces with normal maps on a finer, smooth mesh. The asphalt has cracks, patches, worn paint and, before dawn, damp stretches that reflect the lamps.
- **Houses** (`world/house.ts`): lap siding, shingles, gutters, framed windows onto lit rooms, porch, panelled garage door, mailbox.
- **Light:** the ground scenes are lit by an environment map made from their own sky, renewed as the time of day moves. Noise-based clouds, real light from the three nearest street lamps, and the tilt-shift cut to a trace, because it made the world look like a model.
- **Also:** a proper wash trailer and weathered drive at Chinook Clean, new river surface, new Rockies, gentler hills.
- **Cost:** about 5 MB more to download. On software rendering at medium quality, frames take two to four times as long on Earth. Not measured on a real GPU or phone. The low tier leaves out the grass.
- **Still stylised:** downtown towers, the library and lab, the Saddledome, the Mars yard's hoodoos, the garage, the rocket.

## 2026-12-28 — A place to play in

Ajmal asked for more attractions and more to do at each stop, built directly on `main`. Rules kept: scrolling still carries the whole trip, everything extra is optional and reachable by keyboard, and nothing blocks the way to the resume or email.

- **Clicking the world** (`play.ts`): scenery registers a hotspot; each gets a real button drawn over it. `closeup.ts` steps the camera in for games and lets go on Escape, Done or scroll.
- **Sound** (`sound.ts`): all generated, off until the visitor turns it on.
- **Free roam on the Moon** (`explore.ts`): drive, hop and plant a flag in real lunar gravity. A standing hop peaks at 4.9 m and lasts 4.9 s, as v squared over 2g says it should. The idea is SouthPoint's explore mode (credited on screen and in CREDITS.md); the code is new. The flag is stored in the visitor's own browser, so only they see it. A shared flag wall would need a database and moderation.
- **Downtown** (`world/city.ts`, `world/calgary.ts`): a skyline shaped after Calgary's, one shader for all its glass with small rooms traced behind the lit windows, a new Calgary Tower and Saddledome, a new campus library. Towers light up one by one; the last one sets off fireworks.
- **At the stops** (`world/attractions.ts`): wash the driveway by hand, snow or drought from the thermostat (`world/weather.ts`), penalties, eight clickable banners placed from the camera's own point of view so none hides another, the WayBionic arm follows a drag (cyclic coordinate descent), a recorder to smash and replay, Snake on the cabinet, a paint shop, a plasma blade, hold to ignite. The blade is labelled an illustration wherever it appears: the preprint is a feasibility study.
- **Between them** (`world/passing.ts`): a train that keeps pace with the rover, balloons, a tyrannosaur dig, a space station, northern lights.
- **Ten moon rocks** (`keep.ts`): seven by the road, three that need the rover. All ten unlock the gold paint.
- **Speed:** measured on Ajmal's own laptop (integrated Radeon), the realistic pass ran at 22 fps at the first stop and fell to the low tier. Small lights now share one real light (`world/glow.ts`), noise comes from a texture, the ground skips layers that don't show, grass is drawn only near the camera, and shadows refresh every other frame below the top tier. Quality can also climb back after a hitch. Add `?perf` to the address to read the scene from the console.
- **Trees keep out of the shot:** none is planted between a stop's camera (desktop or phone) and what it looks at.

## 2026-12-28 (later) — Brighter, and everyone's flags

Ajmal asked for everything still open to be finished, then said the lighting felt like a horror film and was too dark in places.

- **Light** (`world/sky.ts`): all five hours of the trip are bright ones now: sunrise on the street, a gold Chinook arch, a blue morning, noon, a gold and pink sunset. Shade is filled with sky light, so nothing sinks to black. The Moon keeps its black sky but its ground is lit. The northern lights are off, since they need a night sky. The ACES curve gets 20% of its colour back inside the shader chunk (`main.ts`), so every tier has it without another pass.
- **Page shading** (`journey.css`, `ui.ts`): the black gradient over the left half is gone. The open card sits on a soft navy pool its own size. Links, stop names and the scroll cue have small panes of dark glass. Text was measured against rendered pixels at 1440 and 390 px wide: at least 4.5:1 at the stops sampled.
- **Badlands** (`world/rock.ts`, `world/shed.ts`, `world/ground.ts`): photographed rock on cliffs, hoodoos and boulders; a steel garage with a workshop inside; gentler hills.
- **Launch** (`actors/rocket.ts`, `world/pad.ts`, `world/air.ts`): a new rocket and pad, a crane shot over the ridge on the way in, and a sea of cloud that closes over the map as the rocket climbs.
- **Campus** (`world/city.ts` `roboticsLab`): a cast-concrete and glass lab for WayBionic, a proper loading dock, a framed arcade pavilion.
- **Moon** (`world/space.ts`): scanned soil, a ribbed dish with a real parabola and its horn at the focus.
- **Shared flags** (`public/api/flags.php`, `flags.ts`): a planted flag is seen by everyone. It holds a spot and one of seven colours, so there is nothing to moderate. Same-origin JSON only, bounds checked, file locked, 10 a day per address and 600 in all; addresses are kept only as a daily salted hash. Data lives beside the web root in `driveway-data/`. Without PHP the page keeps the visitor's own flag, as before.
- **WayBionic role** updated to Junior Lead.

## 2026-12-28 (evening) — Games from the real builds

Ajmal asked for more to play, with each game adapted from something he has built, and for the site to look stunning throughout.

- **One engine** (`game.ts`, `gamehud.ts`): open, a three-beat countdown, play, a result with up to three stars and the visitor's best (kept in the browser). `data/games.ts` lists all twelve. Every card with a game has a play button; the Play panel in the top bar lists them all and drives there.
- **The games:** Rinse run (Chinook Clean), Hold it at 21 (HVAC Express), He's reading you (Soccer Lab: a keeper that learns the visitor's shots), Steady hands (WayBionic: teleoperation, then the same with 0.45 s delay), Break in the chain (BlackBox: a real hash chain, find the first broken block), Teach to Game (tabular Q-learning, starts untrained), Tilt run (AIRCADE), Proof reader (Proofly), Right of way (CAN arbitration, lowest ID first), Rock cutter (plasma blade, still labelled an illustration), Land it yourself (SouthPoint: slope, sun and Earth view measured on the site's own terrain), Crater run (against the visitor's own ghost).
- **Tested with bots** that play whole rounds. The learner returned about 28% of serves after one rally and 97% after twenty (four seeds). Seven identical shots beat the keeper twice; mixed shots, six times. Star thresholds were set from bot scores, not from people.
- **Also:** a balloon ride over downtown, a soccer ball and goal in lunar gravity, photo mode, a sky dial (noon, sunset, night with the northern lights), and a list of finds.
- **Looks:** fair-weather cumulus with shadows drifting over the land, gusts rolling through the grass, about 6,500 wildflowers, and gullied, snow-held Rockies.
- **Close-ups say how wide they must be seen** (`Shot.wide`), so games fit a phone held upright. Checked in an emulator at 390 px, not on a real phone.

## 2026-12-28 (night) — Northern lights back, and a real keeper

Ajmal asked for the nicest lighting, with the northern lights he liked, and for a more realistic goalkeeper (he's a Liverpool fan and named Alisson Becker).

- **Light** (`world/sky.ts`): the trip now opens in a bright blue hour under the full northern lights, with stars, lit windows and a peach horizon, and turns to gold by HVAC Express. This replaces the sunrise start from the "Brighter" entry; the ground stays as well lit as it was. The launch pad is a gold and violet dusk with a trace of aurora. Two new values per hour: `aurora` and `glow` (how high the horizon's colour climbs). The first stop's camera is tilted up to show the sky.
- **Keeper** (`actors/keeper.ts`, `scripts/build-keeper.py`, `public/models/keeper.glb`, 262 KB): an original player on MakeHuman's CC0 body, with loose cloth cut from the body, lofted boots and gloves. Kit, skin and hair are painted per pixel in the shader. Arms and legs are solved each frame, so on a save the gloves go to the ball. He is deliberately **not** Alisson: no likeness, name, crest or club kit of a real person or club belongs on a public site without permission. The red goal nets and boots are the nod.
- **Penalty camera** leans in on each save, then settles. The odds and scoring are unchanged: the bot scored 1 and 2 of 7 with identical shots, and 6 of 7 twice with mixed ones.
- **Stress-tested** over 55 dive targets, frame by frame: no broken poses, no joint turning more than 19 degrees in a frame, and both gloves on the ball when it's saved.
- **He carries his own floodlight** (a camera-facing fill in his shader): the sun and moon both stand behind that goal, and with the sky dial on Night he was nearly black.
- **Speed on Ajmal's laptop:** neither the keeper nor the aurora costs a measurable amount at medium quality. The page as a whole is heavier than before the games: 16 to 37 fps at medium at the stops timed, with the laptop's clock drifting between runs. On auto the soccer stop fell to the low tier (no grass) at about 56 fps. Still open.

## 2026-12-28 (late) — Real reds, real yellows

Ajmal asked for a more vibrant palette everywhere ("make a red red, yellow yellow") and more detail where it was still missing.

- **Colour comes from the paint, not a filter.** One set of strong pigments replaces the muted ones across the scenery; each house has its own colour; towers, library glass, water, flowers and street trees are repainted. The tone curve (`main.ts`) returns colour in proportion to how pure it already is, and gives greens the least, or the lawns drown out everything on them.
- **Skies that don't go grey** (`world/sky.ts` `mixColor`): a plain average of a gold hour and a blue one is grey, which is what downtown and the Saddledome stood under. Blends now keep as much colour as their two ends.
- **New detail** (`world/dress.ts`): picket fences, flower boxes, shutters, parked cars, carts, hydrants and hoops on the street; sponsor boards (Ajmal's own projects and businesses), stands with a crowd, dugouts and floodlights at the pitch; banners and a red rim on the Saddledome; freight containers at the dock; a neon sign, lit floor and mural at the arcade; fins and flower tubs at the lab; pennants and drums at the rover garage. Each place is baked into one or two meshes.
- **Hills** (`world/ground.ts`): ledges of rock and patches of heather where turf gets steep; the hill over the launch pad has the badlands' beds.
- **Keeper** now wears yellow and navy with red trim; in green he vanished into the pitch.
- **Speed:** tree crowns draw their depth first, so only visible leaves are lit. A laptop that dips keeps its grass; only devices that start on the low tier go without.
- **First-visit hitch** (`main.ts` `warm`): everything is drawn once, a few pixels wide, behind the loading screen, so shapes and pictures reach the graphics card before the drive. Devices on the low tier skip this to save memory.
- **Phone cards** have a taller shade; two place labels had dropped to 3.8:1 over the new colours.
- **On Ajmal's laptop** (medium, tab in view throughout): about 50 fps at the first stop, Chinook Clean and the pitch. The new props cost about 1 ms a frame. Readings taken while he used another window were thrown out.
- **Checked:** all twelve games by bot, text contrast of 4.5:1 or better at the stops sampled on desktop and phone sizes, no bad frames in the scan.

## 2026-12-28 — Making it Ajmal's: the Ten Peaks, the blueprint, AjmalOS

Ajmal asked for the site to feel like him, using his public pages. Sources: his GitHub README, LinkedIn profile, banner and posts, Devpost, the public `megabyte-hackathon` repository, and this repository's own history. The books, the hiking details on the trail sign and the fantasy-basketball lines come from what he has told Claude, not from a public page.

- **New stop, Ten Peaks** (`world/lake.ts`, `lake` in `data/journey.ts`): the valley in his LinkedIn banner. Ten layered peaks, a lake that mirrors them and the forest in its shader (no second render), a camp, two red chairs with a night sky, a canoe to take out, and the banner's "Triangulation pt. 01" on the highest summit. Downtown is hidden from here on, or it would stand in the lake.
- **Blueprint view** (`blueprint.ts`, key B): the banner's photograph-into-drawing as a way of seeing the whole trip. Lines come from the depth of the picture, contours from the height of each point. The divider drags and takes arrow keys; at full drawing the photograph isn't rendered at all. On the middle tier it reuses the shaders already compiled for the screen (`isXRRenderTarget`); without that, the first switch froze Ajmal's laptop for 6.5 seconds. The opening sweep plays on the middle and top tiers and never with reduced motion. The lake keeps its banner number, AK-008.
- **AjmalOS** (`components/site/AjmalOS.astro`): the September desktop, rebuilt small on an old computer in the arcade, with the original icons and wording. The Recycle Bin holds the site's earlier versions; dates are from git.
- **Three games:** Driveway shootaround (`world/hoop.ts`), Skip a stone (in `world/lake.ts`; the 20 degree angle is the published result), and edge_case on a fifth cabinet, with the project's own prompts, popularity counts, scoring and layers. It was built with Farhad Alizada and its record says so.
- **His own words** on the cards (`quote` in `index.astro`), copied exactly, each with where he wrote it. A box of scraps stands beside the blade.
- **The bookshelf** lives in `data/shelf.ts`. It says what each book is, not what he thought of it.
- **Faster arcade:** cabinet screens take turns redrawing when nobody is playing, and no longer rebuild smaller copies of themselves each time.
- **Phones:** the shade behind a card now follows the card's height.
- **Left out on purpose:** anything personal beyond hobbies, and project ideas he hasn't built or announced.
- **Checked:** all fifteen games by bot, contrast of 4.5:1 or better at all fifteen stops on a phone size and at seven on desktop, every card fits from 1280 × 720 up and at 390 × 844, no bad frames in the scan.

## 2026-12-29 — A photograph, not a video game

Ajmal asked for everything to look less like a video game: the realistic colours back, a little tasteful contrast, better to look at overall, and more things that move by themselves. This replaces the paint-strength colours of the "Real reds, real yellows" entry.

- **The camera and the air** (`look.ts`): one place sets the film curve (AgX with a mild look), a haze that is thicker far away and lower down, a limit on how strong paint can be, shade where walls meet the ground, and calmer highlights. It works inside three.js's own shader pieces, so it costs no extra pass. `accent(material)` lets one thing keep its full colour; keep it to one or two a stop. **`scene.fog.near` now means how thick the air is (about 1), not a distance.**
- **Colour:** weathered paint, dry prairie grass, pale asphalt and dusty rock, with one or two accents per stop (the red door, the van's stripe, the lake, the flag).
- **Light:** every stop has its own bearing for the sun (`sun` in `data/journey.ts`), picked by photographing it from eight sides. The sky and the haze are warm toward the light and cool away from it. A new hour, first light, belongs to Chinook Clean.
- **A longer lens** (`LENS` in `data/journey.ts`): stops on the ground are shot from 18% further back at the same subject size, bar the lake and the pad, which need the width. Signs that had posts or lamps in front of them are clear now.
- **The last stop** is seen from further back, so the rover and the end of the paving are in the picture. Visitors' flags move aside if they would stand in front of that view (`crowd` in `world/space.ts`).
- **Shapes that gave it away:** the HVAC Express van is a new model (`world/van.ts`). So are the Mars yard's little rover (a hobby kit with a sonar, like the real one), traffic drums, cones and stones, the beanbags, and the flowers in the yards and tubs. Moon rocks are stones on the ground that catch the light, not floating gold. The picture used for distant trees had a pale outline baked in; that is fixed, in the picture and in `scripts/bake-trees.mjs`.
- **Moving by itself** (`world/life.ts`, `world/moments.ts`, one shared wind in `world/wind.ts`): gusts that cross the grass, trees and flags together; geese, hawks, magpies and mallards; steam, mist, dust and a dust devil; a sprinkler, moths, a television upstairs, a shooting star; wind turbines and a pumpjack; a wave in the stands; a beacon at the dock and welding in the garage. Nothing flashes more than about once a second.
- **Pause motion** in the Play panel holds all of it still and is remembered. Games, close-ups and the flight run it again while they last. Reduced motion never starts it.
- **The canvas is never quite solid.** three.js always makes it with transparency, and the soft edges of leaves write some, so the poster behind the canvas showed through every tree as pale specks and outlines. `.j-canvas` now has a black background, and photo mode fills its sheet with black first. A picture taken with `toDataURL` as a JPEG hides this; look at a real screenshot.
- **Two other traps:** colours run below zero just past a triangle's edge when the picture is smoothed, and the paint limit turned that into blinding pixels, which only the top tier's bloom showed. And `pow` of a negative number did the same in the dust devil. Both are clamped.
- **Checked:** all fifteen games by bot, contrast of 4.5:1 or better at all fifteen stops on a desktop and a phone size, every card fits from 1280 × 720 up and at 390 × 844, no bad pixels at any stop on the ground, and paused or reduced motion holds the picture still. The fallback stills and posters are retaken.
- **On Ajmal's laptop** (medium, tab in view): 46 to 60 fps at the ten stops timed, once it has settled on a sharpness; 34 to 42 in the first few seconds.

## 2026-12-29 — Bright, not loud, and a road that goes somewhere

Ajmal sent a picture of the campus stop with a mountain standing in the road. He asked for that to be fixed, for a balance between the grey of the last change and the video-game colours before it ("bright but not obnoxious"), and for the downtown towers to be rebuilt.

- **The land** (`world/route.ts`): the ground now rolls gently beside the road and only climbs into hills from about 20 to 120 m back, so no hill stands where a stop's camera looks. The badlands' round hills are flat-topped mesas (`mesaAt`: a cap of prairie grass, a band of cliff, a skirt of fallen rock), low enough that each stop keeps its sky. The river runs in a valley, not a trench. The ground's grid is finer beside the road and coarser at the edges.
- **What stands where** (`look` in `world/sites.ts`): the board is far smaller than Alberta, so two things are only there for part of the drive, and each changes while the camera has its back to it. Downtown's core goes at the pitch, or it would crowd the campus gate. The ten peaks come up as the camera swings round to leave the arcade; they were the mountain in the road.
- **The skyline** (`world/horizon.ts`): the Rockies run from the north-west round to the south, two ranges deep, so every view down the road ends at them. They're drawn in pieces, so only the ones in view cost anything. A few buttes stand on the plain past the badlands.
- **Clouds** (`scripts/bake-clouds.c`, `public/journey/clouds.webp`): cumulus, ray-marched once and saved as how each cloud takes light from the right, from the left and from above. `sky.ts` lights the same clouds from wherever the sun is, at any hour. One look-up a pixel replaced six layers of noise. The build commands are at the top of the C file.
- **Colour, measured:** in CIE Lab over the 13 stops on the ground, the vivid version averaged a colour strength of 33 and the grey one 16. This one is 22, with grass at 34 (44 and 21 before) and sky at 21 (26 and 16), so each sits near the middle, and it's brighter than both. The film curve has more exposure and contrast, and it helps soft colours (grass, pale sky, sandstone) more than greys, deep blues or colours that are already strong (`look.ts`). The air is about a third clearer, and shade is darker so the light reads.
- **Downtown** (`world/facade.ts`, `world/city.ts`): every wall holds a whole number of bays and floors, so no window is cut at a corner. Piers, ledges, balconies, louvred plant, cranes, masts and a real steel diagrid are geometry. The shader sets the glass back in its frame, hangs blinds, shows the buildings across the street in the glass, and works out the shadow each pier and ledge throws, since the sun's shadow map stops short of downtown.
- **Campus:** the wall you see through the gate has a mural of the drive (`muralTexture`), and the banner poles stand closer together so none is under the text on a laptop.
- **Text:** the shade behind each card is lighter, and the words carry a soft dark halo of their own.
- **Trees** beside the road are full models within about 100 m of the camera and pictures of themselves beyond (`plantTrees` returns what swaps them). That paid for the rest.
- **The way between stops:** no tree stands within 5.5 m of the path the camera takes as it swings away from a stop or into one, on a wide screen or a phone (`rides` in `world/earth.ts`, `leaving` and `arriving` in `util.ts`). The two neighbours' houses moved back, because the camera used to clip their roofs after Chinook Clean.
- **Nothing stands on the asphalt.** A test that looks across the road every half metre, from one end to the other, found a banner pole at campus, the nose of the HVAC Express van and the washer trailer's drawbar. All three are off it now.
- **From the climbing rocket** (`world/prairie.ts`): the land past the board was one flat colour with a hard edge around the board. It is now southern Alberta from a window seat: square quarter sections, each its own crop, strip farming, irrigation circles, gravel roads and coulees, with haze lying over it toward the mountains. It fades in with height, so nothing about it is drawn, or paid for, from the road.
- **The Moon:** a faint Milky Way (`world/galaxy.ts`) hangs in its sky and behind the flight, and the sun moves round and a little higher as the rover reaches the last stop, so the end of the paving is lit. The slider at SouthPoint still sets the sun there.
- **Checked:** all fifteen games by bot, text contrast of 4.5:1 or better at all fifteen stops at 1440 × 810 and 390 × 844, the camera's whole path for anything it would pass through, and the blueprint view, which still switches without compiling anything new. The fallback stills and posters are retaken.
- **A first visit** used to take about 30 seconds to open on Ajmal's laptop, and could freeze again mid-drive; coming back was quick, which hid it. three.js builds a shader for the number of lights in its world. The rover carried its own headlight from world to world, so 120 of the shaders compiled ahead were the wrong ones, and the right ones were built one at a time on the page's own thread. Now each world has its own headlight (`beam` in `actors/rover.ts`, `headlamps` in `director.ts`), each world is compiled with the rover and the rocket standing in it, and nothing may change a shader after the first picture: a machine that falls behind redraws its shadows less often and drops the finish, but keeps both built in. **Never hide a light or move one between worlds; turn it down to nothing.** The site has 161 shaders at the start of the drive and 161 at the end; it was 250 and 366.
- **Timing it:** `?perf` counts the frames drawn in each second (`__journey.tally`), and `?perf&cold` makes every shader new to the machine, so any visit loads like a first one. On Ajmal's laptop a first visit is ready in 14 seconds instead of 29 to 32, and drives to the Moon without a freeze; coming back takes 9. The terrain's height maths is also twice as fast, with no hill moved.
- **On Ajmal's laptop**, on the live site (medium, tab in view, 1490 × 802): 39 to 54 fps at the stops on the ground, 57 in the climb and 60 on the Moon, at a pixel ratio of 0.86 to 1.05. The version before tonight had dropped to 0.72 to keep up.
