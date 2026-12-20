# Content & Plug-and-Play Modules (`src/content/`)

## Purpose

`src/content/` houses all swappable, declarative game content for **Uplift** so the core engine (`src/domain/`, `src/application/`) stays 100% free of hardcoded lore, characters, rooms, or epoch-specific mechanics. Throughout **Uplift**, **`Epoch` and `Era` are 100% synonymous** (`Epoch 1 === Era 1`), and the configurable campaign ladder remains [design intent](../../DESIGN_NOTES.md); its blueprint contract is not shipped.

Content is organized into modular packs with a required `packId`, positive `packVersion` and explicit versioned import list. The first pack establishes the registry's primary identity; a cameo pack must be declared by that primary pack and target the same registry epoch. Registry acceptance of offices, rivals, threads and other kinds does not imply authored content or active gameplay consumers for them:

- **3D Scene Blueprints (`scene/`)**: Presentation-only 3-Layer Encoded Visual Blueprints (`EpochVisualTheme`, `StageSceneBlueprint`, `CharacterVisualBlueprint`) consumed by `src/interfaces/three/`.
- **Epochs / Eras, Characters, Rivals, Offices, Behaviors, Worlds & Mechanics**: Declarative `EpochModulePackInput` packs (`SpaceNodeBlueprint`, `PropBlueprint`, `CharacterBlueprint` with `InertiaPillar[]`, `OfficeBlueprint`, `QuietClaimBlueprint`, `RivalCivBlueprint`, `TrajectoryThreadBlueprint`, `ChannelMediumBlueprint`, `EmergencyStateBlueprint`, `OrbitalPassBlueprint`, and `BehaviorModule`).

## Current Module Inventory

- `scene/defaultStageContent.ts` — Deeply frozen starter Epoch 1 (_Highglass Hold_) visual blueprints (`DEFAULT_HIGHGLASS_VISUAL_THEME`, `DEFAULT_CHARNEL_STAIRS_STAGE_BLUEPRINT`, `DEFAULT_HIGHGLASS_CHARACTER_VISUALS`).
- `worlds/starterHoldPack.ts` — Deeply frozen Epoch 1 proving pack (`STARTER_HOLD_PACK`, `packId: starter_hold`, version 1, no imports): `space_glass_yard`, `space_player_chambers`, and `space_record_hall`, joined by an open chambers door, an ajar hall door, and a closed yard postern. It includes the waypoint yard walker, the keyboard-steered direct operative, and a waypoint clerk idle at the hall desk, plus six static collision props and twelve registered static doorway jambs. No offices, rivals, or threads.
- `scene/starterHoldCharacterVisuals.ts` — Deeply frozen `STARTER_HOLD_CHARACTER_VISUALS`. The operative, yard walker, and record clerk each have a matching character and lineage visual.
- `scene/starterHoldStages.ts` — `STARTER_HOLD_YARD_STAGE`, `STARTER_HOLD_CHAMBERS_STAGE`, `STARTER_HOLD_RECORD_HALL_STAGE`, and `STARTER_HOLD_STAGE_DIRECTORY`, keyed by all three pack `spaceId`s. Each stage has a 12 m by 10 m footprint and world-coordinate props aligned to the pack. The yard's north perimeter wall is split around the doorway, whose open/ajar states clear the yard threshold and whose closed/barred states span the crossing. Every portal is drawn on both connected stages with the same registry prop id and a paired stone jamb framing its clear crossing lane. `STARTER_HOLD_SHAPES` supplies the hinged door, crate, barrel, two-part crate stack, boulder and doorway-jamb shapes used by the stages; every stage prop names its shape and leaves its surface to that shape. The launch validates shape coverage and the renderer builds each prop from its shape. Camera volumes derive yaw and pitch from their offsets so the settled camera sits at focus plus offset.
- `index.ts` — Public content layer barrel re-exporting the default scene blueprints, `STARTER_HOLD_PACK`, `STARTER_HOLD_STAGE_DIRECTORY`, `STARTER_HOLD_SHAPES`, and `STARTER_HOLD_CHARACTER_VISUALS`. The proving-slice launch passes that directory, that shape library, those visuals, and `DEFAULT_HIGHGLASS_VISUAL_THEME` to `PlaySession`. This layer does not import the session.

## Add a prop to a visible room

The proving pack's `STARTER_HOLD_SHAPES` and stage props in `scene/starterHoldStages.ts` show the two records to update. Add a shape entry with a surface and one or more primitive parts, then use that key as the room prop's `kitbashId`. The launch supplies the same library for drawing and collision. Run `npm run verify` to check the content and launch contracts.
