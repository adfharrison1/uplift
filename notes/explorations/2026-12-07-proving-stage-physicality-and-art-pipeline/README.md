# Proving-stage physicality and art pipeline

The workflow references in this dated snapshot describe the process at the time of the exploration. Use [Working and delivering](../../../README.md#working-and-delivering) for current work.

**Snapshot date:** 7 December 2026

**Status:** informal context for a future OpenSpec proposal; not a design decision, active roadmap item, feature specification, or implementation authority.

## Purpose

Explore what it would take for Uplift's complete three-room proving stage to establish a credible, reusable presentation and physical-interaction foundation. The aim is to use the proving stage as an end-to-end demonstration, not to polish one room while leaving the rest as placeholders.

## Confirmed owner direction

- Use Baldur's Gate 3 as a reference for the **spine** of movement, physicality, and world building. Uplift should have its own bespoke surface style and textures, selected from a coherent owner-approved reference set; BG3 is not the required surface-art style.
- The acceptance target covers all three proving-stage rooms and their connected portals: walls, floors, doors and frames, props, decoration, characters, lighting, shadows, and surface detail, all seen in the playable camera.
- The work should establish a **production-ready asset pipeline**, demonstrated by completing this stage. The pipeline should be designed for much larger future content sets, potentially thousands of assets; the proving change does not need to author those future assets.
- Include the main playable character and NPCs. Diegetic NPC speech may use lorem ipsum placeholder text to demonstrate presentation without requiring the conversation or campaign systems.
- Include physical object actions: pick up, carry, place, push, and throw. Characters should ragdoll on strong impact.
- Include only the underlying simulation and presentation work required to support the stated movement, physical interactions, animation, asset loading, materials/textures, lighting, and shadows. Unrelated campaign mechanics remain out of scope.
- Require Uplift's reference-study, play, prototype, and comparison workflows at the appropriate stages. Gather additional source footage for physical interactions and ragdolls because the currently studied BG3 traversal clip does not establish those behaviours.

## Current repository observations

Revalidate these facts before proposing or implementing; they describe the checkout at the snapshot date.

- The active roadmap work was the reference-driven agent playtesting capability; the status observed during exploration was 11 of 21 tasks complete. That work is intended to provide reference-driven inspection and prototyping workflows, not the game art or physics described here.
- The three-room starter hold content, portals, direct player locomotion, waypoint NPC movement, collision footprints, stage renderer, and visual inspection framework already exist.
- The current character builder creates rigid kitbashed primitive geometry. `gaitStyle` is present in the visual blueprint but does not drive an articulated walk cycle. There is no skeletal animation or general rigid-body simulation in the inspected rendering path.
- The renderer supports a shared shading-gradient `DataTexture`, authored palettes, procedural stage motifs and props, and authored lights. No surface-texture asset loading or texture-authoring pipeline was found in the inspected path.
- The existing physical movement and footprint collision are deterministic and suited to the current stage. Carrying, throwing, dynamic object collisions, impact transfer, and ragdoll transitions would need new simulation and rendering contracts.
- The design notes describe the visual authoring framework as shipped. The roadmap entry `art-surface-bake-pipeline` is parked pending the owner's base-look pick. The owner has since clarified that a bespoke Uplift surface look should be chosen from references, with BG3 serving as the gameplay/world-building spine.
- The owner reference library snapshot is [2026-12-07-reference-library-findings](../2026-12-07-reference-library-findings/README.md). It contains useful material for lighting, environment composition, wardrobe, NPC attention, traversal and movement, but it does not by itself specify a unified Uplift art style or the physics acceptance behaviours below. Raw references remain in local ignored `.playtest/resources/` and must not be assumed to exist on another developer's machine.

## Recommended exploration boundaries

Treat the target as a connected initiative with a whole-stage acceptance outcome. Do not assume it can be delivered as one small OpenSpec change: evaluate the asset path, character rigging and animation, physical simulation, presentation, and content authoring boundaries. If the work spans too many tasks or runtime layers for the project's delivery gates, divide it into dependent changes while retaining one explicit end-to-end proving-stage outcome.

“Production-ready” should mean a documented, validated, offline-capable path that can create, load, identify, render, inspect, and maintain Uplift assets at the planned scale, with appropriate reuse and performance controls. It does not mean creating thousands of assets during this work. Validate that definition with the owner before turning it into acceptance criteria.

Preserve the current kitbash builders as a possible blockout/fallback path until the selected asset workflow proves an alternative. Do not assume they must be removed or that they are sufficient for the final proving-stage result.

Keep game state and physics authority explicit. Investigate how dynamic interactions and ragdoll transitions can fit the deterministic, offline simulation and Clean Architecture boundaries. Select a physics technology only after checking determinism needs, browser support, asset integration, failure handling, and the 60 FPS target on the 2019 Intel MacBook Pro. No hardware measurement is claimed by this snapshot.

## Source material to collect and study

Before implementation, use the repository playtest skills to study original media and distinguish direct observation from interpretation. Add focused examples for:

- player locomotion, turning, acceleration/deceleration, steps, slopes, stairs, and movement through doorways;
- moving through crowds and around furniture, including smooth avoidance and character contact;
- picking up, carrying, placing, pushing, and throwing objects, including object weight and collision response;
- character reactions and ragdoll behaviour on strong impact, including how characters recover or remain down;
- NPC idles, gait cycles, attention, and diegetic speech from the gameplay camera;
- room construction, portals, floor and wall materials, decorations, lighting, cast shadows, and camera-visible environmental detail.

For the bespoke Uplift appearance, conduct owner-judged reference rounds that produce a coherent base look and separate selections for character surfaces, environment materials, lighting, and any major contrast between rooms. Do not combine stylistically conflicting references into one accepted target without an attribution round. Keep raw media local; record only the compact textual and numeric evidence allowed by the current playtest/design conventions.

## Candidate whole-stage acceptance evidence

Use the exact starter-hold pack and all three rooms. From the normal gameplay camera, capture a consistent baseline and final candidate for each room and each portal approach. Exercise the playable operative and the NPCs through authored routes; show visible locomotion, idle/action animation, NPC speech, and attention cues. Demonstrate object pick-up, carry, placement, push and throw, with collisions against the stage and a strong impact that triggers a readable ragdoll. Inspect relevant states through shipped or newly scoped development-only tools.

Evidence should show that:

- doors, thresholds and portal transitions remain legible and physically traversable;
- the complete rooms are dressed consistently, with floors, walls, props, texture detail, light and shadows;
- the player's movement, NPC movement, object handling and impact response read clearly at gameplay scale;
- surface style reflects an owner-picked Uplift reference direction, while movement/world-building behaviours are compared to studied BG3 evidence;
- large or repeated assets use the pipeline's sharing, residency, validation, and performance controls;
- runtime and tests remain offline, and representative measurements are reported only when actually obtained on target hardware.

The exact routes, object choices, impact thresholds, ragdoll recovery, number of asset variants, and performance budgets require further design. Do not invent those values from the reference footage.

## Open questions for proposal discovery

- What measurable scale and size budget define “production-ready” for the initial pipeline? Which asset counts, texture dimensions, loading times, and memory limits should be validated, and which belong to later scale tests?
- Which source/authoring formats and offline conversion steps fit the project? How should asset identity, semantic inspection, caching, residency, LOD, and failures be represented without coupling the pure domain to Three.js or file loading?
- What physics authority and fixed-step contract can support dynamic props and ragdolls while preserving reproducible simulation, save/load expectations, collision safety, and browser performance?
- Which objects in each room are carryable, pushable, or throwable? What rules prevent throwing objects from making portals, exits, or the playable character unusable?
- What does strong impact mean for ragdoll triggering? How do NPCs recover, and how does the player regain control?
- What minimum animation set is needed for the operative and NPCs: locomotion, idle, turning, carrying, picking up, placing, pushing, throwing, impact, and recovery?
- Is diegetic placeholder speech static authored text, a cycling ambient display, or an interaction-free presentation of a minimal speech event? It must not imply that the full dialogue system ships.
- What style references and owner picks define Uplift's bespoke materials and character art? Can each room vary within a shared visual language?
- What subset of future large-world capabilities must be proven now, rather than described as a later roadmap requirement?
- How should the work be split into reviewable, dependent OpenSpec changes without losing the acceptance requirement that the whole three-room stage is complete?

## Revalidation before proposal

Read the current root and relevant section guides, design notes and inbox, roadmap, active changes, and complete visual, play-shell, locomotion, and content specs. Recheck the proving-stage pack and every character, prop, portal, room, light, and collision contract. Revalidate the state of the reference-driven playtest tools and installed dependencies. Open and study the original local media if available; obtain new, targeted physical-interaction footage where the current collection is insufficient. Revisit architecture, deterministic simulation, asset delivery, physics options, offline operation, task boundaries, and target-hardware performance before proposing implementation.

This snapshot is discovery context only. Transfer adopted decisions into their canonical design homes and create any implementation proposal through the current OpenSpec workflow after revalidation and review.
