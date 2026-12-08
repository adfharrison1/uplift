# Inbox for raw design dumps

Paste raw notes here. The design-notes skill breaks each dump into topics, integrates what is accepted into `DESIGN_NOTES.md`, logs one row per paragraph in the dispositions appendix there, and empties this file.

## Dump: world interaction notes 8th nov 2026 (moved verbatim from the end of `DESIGN_NOTES.md`)

Dispositioned in the `DESIGN_NOTES.md` dispositions appendix. Kept here until the design-notes skill empties the inbox.

the player should move their character with WSAD, freely moving around any non-occupied point of the floor. this should NOT be click-to-move.

the player should interact with items/portals/npcs/other interactable things in the same way - by moving near to them and pressing space. all interaction menus/dialog should be interacted with/scrolled using wsad, with space to make a choice, and escape to quit the menu/dialog. specifically with dialogue, lets settle on an elder-scrolls stlye where the user doesnt scroll the dialoge, instead its split into readable single chunks, with space bar used to go to the next chunk once read, and space exits the dialogue from the last chunk.

player pause menu should be reachable via esc when no other dialogs/interacts are open, and have the same interaction controls as above.

the camera should move with the players charachter centred, but we should leave the option open for certain world events to capture that centring, to show action, before automatically returning the camera to the player. we should research best practices/improvements/suggestions on this

there should be a single "further out zoom" available to the player to help them navigate

## Dump: art direction and base visual style, 2nd dec 2026 (owner, during the reference-driven agent playtesting exploration)

Unprocessed. Recorded verbatim at intake; not an approved design decision. Context: the owner had shared https://github.com/gokayfem/shader-skills and https://glsl-lab.sixfingerpunch.com/?col=animal, and the agent had described the shipped look as a "low-poly toon" style. A history check of the repository found no owner wording for the stepped toon ramp, low-poly kitbash or chiaroscuro direction: the wording first appears in agent co-authored commits `6e8a1fb` and `cbab6df` (6 Nov 2026). Open question for the design-notes workflow: the base visual style is unconfirmed by the owner. The playtesting change's first judged round compares base looks; its pick informs this entry.

<!-- prettier-ignore-start -->
it caught my eye because i dont have faith in either my ability to properly convey art direction down to the pixel level, nor an agents abilty to understand what the huma eye sees - so a pre built pack of textures would have been nice to have . i am also worrying that an agent on its own without visual queues and comparisons wouldnt  get the best out of three js, visually.

im wiling to be a judge yes. however, i also want to clarify one thing - what does low-poly toon mean? i do not remember stipulating this
<!-- prettier-ignore-end -->

Agent note, 8 Dec 2026 (the owner's words above are unchanged): the judged rounds in the playtesting change were skill tests, not design decisions, so no pick informs this entry and the look library has no entries. Asked whether the shipped look was endorsed, the owner answered: "it is definitely not endorsed - in fact i weill be moving away from that look asap". The base visual style remains open for the design-notes workflow.
