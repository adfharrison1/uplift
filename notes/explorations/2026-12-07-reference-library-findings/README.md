# Reference library findings: world, characters and play

The workflow references in this dated snapshot describe the process at the time of the exploration. Use [Working and delivering](../../../README.md#working-and-delivering) for current work.

**State:** informal research snapshot, not a design decision, feature specification, roadmap commitment or acceptance criteria. The owner supplied the interpretations below while curating the local reference library. These are useful prior observations to revisit; validate them against current Uplift gameplay and discuss with the owner before adopting them.

**Evidence boundary:** the private media, item sidecars and image/video evidence remain in ignored `.playtest/resources/`. Each item below names its local package by ID; the canonical local catalog is [`.playtest/resources/README.md`](../../../.playtest/resources/README.md). Open the original item before making a claim that depends on visual detail, motion, timing or sound. The snapshot retains the conclusions in text so later work can find them even when the local media is unavailable.

## Owner's reusable observations

These are the owner's stated preferences and interpretations, lightly grouped for discovery. Some points are taste directions, some are possible mechanisms, and none alone establish a Uplift requirement.

### Character identity, role and props

- **`female-cleric-inquisitorial-adversary`** — A dark, foreboding cleric is a useful adversarial character direction, especially around an inquisition theme.
- **`female-engineer-field-gear`** — Energetic posing and engineer/technician clothing offer a more cyberpunk character direction.
- **`female-leader-book-interaction`** — A leader or politician need not have a stern expression; a book held in a deliberate pose is useful for thinking about characters interacting with props.
- **`female-scholar-flowing-robes`** — Muted long robes and large sleeves create a scholarly silhouette and may conceal hands or instruments. Apparently shoeless feet can suggest a cultural association, but may be an individual artistic choice.
- **`military-officer-uniform-lineup`** — Uniforms can vary elegantly while keeping a shared visual theme. Do not infer or assign rank from this reference; rank attribution is not the point of the study.
- **`officer-greatcoat-gas-mask`** — A hussar-like greatcoat and helmet combined with a gas mask mix roughly 1850–1940 military references with industrial equipment, creating an uncanny, not-quite-of-this-world impression. Dark colours with substantial brass/gold are useful contrast.

### Lighting, atmosphere and depth

- **`disco-elysium-2-shot-light-shade`** — Close framing, light streaming from a window, and character/object shadows establish time and atmosphere. The brown/red/grey indoor palette is appealing; light and colour suggest the weather the player may encounter outside. Secondarily, two characters converse while one performs an unrelated action.
- **`disco-elysium-sunset-landscape`** — Blue, yellow and orange sunset rays over a city are a useful lighting/palette vignette reference, even though its framing is not the gameplay camera.
- **`seven-enhanced-near-far-atmospheric-depth`** — Near objects feel lush, detailed and colour-correct; distant objects become lighter, more faded, homogeneous and less sharp. Shadow at the extreme distance can imply more large scenery beyond.
- **`the-ascent-wet-neon-street`** — Wet ground reflects neon against dark buildings and asphalt, suggesting night, weather and a semi-futuristic urban palette.

### Spaces, scale, occupation and world identity

- **`disco-elysium-layered-street-stairs`** — Traversable stairs leading to routes that continue off-screen help a layered outdoor world feel connected. A chevron crossing, derelict building, oil-drum brazier, winter tree and neon phone booth give a sparse street a distinct identity.
- **`disco-elysium-outdoor-alleyway-three-shot`** — Graffiti, a shrine and a balcony with observers enrich an alley and make the player feel watched and part of the world. The daylight palette has a South American favela-style association for the owner.
- **`disco-elysium-three-shot-interior-room`** — Wall tops and thin ceiling beams suggest height while leaving the room visible. Two NPCs converse (one seated, one standing) while the player moves behind them. Desk/books clutter suggests a busy office; the seated large man reads as authoritative. The player's contrasting costume helps focus attention but is optional. Warm, richly upholstered colours appeal.
- **`invisible-inc-multiroom-office-cutaway`** — At far zoom, removing ceilings can expose a multiroom office while remaining wall/ceiling structures still suggest room height.
- **`invisible-inc-office-near-wall-fade`** — A translucent near wall keeps the sense of a four-sided room better than removing it entirely while allowing the player to see inside.
- **`shadow-tactics-castle-garden-far-zoom`** — A far-zoom castle garden surrounded by architecture and walkways conveys a larger environment; architectural density and detail matter to that impression.
- **`shadow-tactics-night-market`** — A colourful, populated market can make a town feel alive and offer places for gossip and interaction. Local ribbons, flags and pennants cheer worn, down-at-heel buildings.
- **`shop-counter-underworld-transaction`** — A bright reflected countertop under an unseen overhead source, functional aged decor and a low-rent shop setup suggest illicit goods or underworld information.

### Movement, attention and interaction

- **`baldurs-gate-3-city-traversal`** — The owner values tracking-camera traversal, nearby NPCs focusing on the player, diegetic speech, background NPC activity and walls cutting away to reveal the player. The owner's broad aspiration is that Uplift look, feel, play and move like Baldur's Gate 3; this is a taste direction, not a bounded specification derived from one clip.
- **`bg3-lower-city-barracks-traversal`** — A coarse still-frame review shows a route up an outdoor stair, through an interactable door and into a populated interior, ending in approach to an NPC with a talk cue and speech above them. This is an agent observation from sampled frames; the owner has not yet supplied a specific point of interest for this clip, and continuous movement and camera feel remain unassessed.
- **`crowd-market-avoidance`** — The crowd communicates busyness, but some NPC-to-NPC collision avoidance looks jerky. The owner explicitly suggests hysteresis and a soft-knee response when avoidance activates so characters move around one another smoothly. This is a design direction to investigate, not a claim about a currently shipped mechanic.
- **`disco-elysium-cafe-overhearing`** — A seated NPC converses with the player in a layered outdoor cafe space while a third watches. NPC heads and possibly bodies turning toward a nearby/conversing character are useful attention cues; the third character may be overhearing.
- **`disco-elysium-dialogue-focus-mezzanine`** — In a functional office/hotel-like interior, the off-centre player approaches a centred NPC, making the NPC the focus. A camera could focus on the NPC during conversation and return to the player afterwards, but the owner says to use this sparingly. Diffuse lighting and a mezzanine revealing the floor below also help establish interior scale.
- **`pair-of-people-walking`** — This video is for walking mechanics only. Gait, footfall timing and movement quality need normal-speed video inspection; sparse frames are not sufficient.
- **`thaumaturge-interior-npc-speech`** — Movement, interaction and speech displayed above NPCs are relevant. Ignore the game's pulses. The adjacent observation panel is also a reference for examining people/objects while retaining the world view.
- **`thaumaturge-walk-item-inspection`** — Movement and the item interaction/context panel are the focus; ignore pulses and click-to-move. The approach and transition to an item information panel merit comparison at normal speed.

## Prior investigation: Baldur's Gate 3 city traversal

The selected study found visible examples of a following camera, NPCs sharing routes and doing their own activities, speech placed near speakers, some NPCs appearing to face/address the operative, and near architecture darkening or cutting away as it occludes the operative. The visible clip does not establish the NPC attention trigger distance or the timing/consistency of wall treatment. Selected stills at `00:00:16.328` and `00:00:22.008` include large dark wall regions, so do not describe every view as simple transparent disappearance.

The clip is 34.076667 seconds, 2502x1336 H.264, and the helper reported no audio stream; sound was not assessed. Twenty-four evenly spaced samples and a closer 2 fps review from `00:00:04–00:00:09` were made. Selected original-resolution frames opened were `00:00:04.970`, `00:00:06.389`, `00:00:12.069`, `00:00:13.489`, `00:00:16.328`, `00:00:22.008` and `00:00:27.687`. The detailed local package is `movement-and-interaction/baldurs-gate-3-city-traversal/`; its `evidence/coarse-scan/` contains the full helper output and contact sheet, while `evidence/frames/`, `evidence/timestamps.txt` and `evidence/readings.json` provide selected review aids. Review the original clip for movement feel, NPC focus timing and wall-change timing.

## Additional Baldur's Gate 3 route reference

The local item `movement-and-interaction/bg3-lower-city-barracks-traversal/` is a 30.281667-second video with 24 evenly spaced coarse samples. The samples show an outdoor stair and raised walkway, an explicitly identified door with Open/Close prompts, passage into the Basilisk Gate Barracks, and approach to an NPC with Talk and diegetic speech cues. The helper detected no audio stream, so sound was not assessed. This was a still-frame review; use the original clip at normal speed before making claims about gait, camera transition smoothness, or interaction timing. The filename describes portal traversal, but the inspected samples establish an ordinary door transition, not a portal effect. The owner has not yet stated why this clip was selected.

## How to reuse this snapshot

1. Search [the exploration snapshot index](../README.md) before starting a related exploration, design-note assessment, proposal or implementation.
2. Open the named local reference package when present; this prose is an indexable summary, not a replacement for visual evidence.
3. Separate owner-stated taste and interpretation from directly observed evidence and agent hypotheses. Do not convert an aspiration into acceptance criteria without discussion.
4. Check what Uplift currently ships and the applicable roadmap/spec status. When the owner adopts a conclusion, transfer it through the relevant design-notes or OpenSpec workflow and keep this snapshot as historical context.
