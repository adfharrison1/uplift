# Reference-driven agent playtesting exploration

The workflow references in this dated snapshot describe the process at the time of the exploration. Use [Working and delivering](../../../README.md#working-and-delivering) for current work.

**Snapshot date:** 30 November 2026

**Status:** informal context for a possible future proposal; not an active OpenSpec change and not implementation authority

## Purpose

Enable repository agents to study an owner-supplied screenshot or gameplay recording, play the current Uplift build through real controls, form a falsifiable design hypothesis, make a small prototype only when asked, and show the result from the player's view. The workflow should remain useful as Uplift grows from its proving content into many locations, free roaming, richer interaction, large resident populations, and thousands of assets.

## Owner decisions awaiting canonical capture

These decisions were confirmed in the exploration, but they do not alter the current roadmap or become implementation authority until they are incorporated through Uplift's canonical workflows.

- Use OpenSpec when this work reaches its roadmap slot; do not deliver the suite outside Uplift's review and verification workflow.
- Schedule it immediately after direct locomotion and before arrival/readability work. At that point the workflow can exercise the intended embodied controls and immediately support the first explicitly perception- and feel-driven change.
- Install required external developer dependencies on the owner's machine and document setup for other developers in the project README.
- Treat the globally installed `playwright` command as available. The observed installation reported `Version 1.65.1` and exposed the agent CLI through `playwright cli`; revalidate this observation before proposing or applying.
- Design for the mature game rather than hard-coding the current proving pack, rooms, figures, controls, content format, or asset count.
- Maintain the skills through versioned contracts, compatibility checks, browser canaries, and mandatory change-impact review, including future work not yet represented on the roadmap.
- A planned roadmap row may wait safely. Do not create the proposal directory until the work is ready to become active, because Uplift treats every non-archive change directory directly under `openspec/changes/` as active work.

## Recommended capability shape

Create three repository-local skills:

1. **Study a game reference.** Inspect the complete player view before crops, sample clips coarsely then revisit decision intervals, distinguish observation from inference, preserve timing and uncertainty, and stop after a study when implementation was not requested.
2. **Play and inspect an Uplift scenario.** Use one Playwright-driven browser, real controls in the player-view pass, bounded structured observation, matched repeats, screenshots that are actually opened and inspected, and a separate diagnostic pass.
3. **Prototype from a reference.** Reuse an agreed study, state a prediction and competing diagnosis, change the smallest reversible variable, compare matched gameplay framing, and challenge the result under another condition.

The skills should compose in one direction:

```text
reference -> study -> play/compare -> prototype (only when requested)
```

Create four shared diagnostic guides for environment art and props, level design and wayfinding, character and wardrobe, and gameplay and encounter design. Each guide should contain a diagnostic question, two plausible mechanisms, a distinguishing observation, a cheap experiment, and a falsifiable illustrative example.

## Browser and observation architecture

Playwright supplies real keyboard/mouse input, page snapshots, screenshots, video, traces, console inspection, and page evaluation. Uplift remains the only simulation and input authority.

Add a development-only, versioned, read-only agent-playtest contract. The working shape is a global such as `globalThis.__UPLIFT_AGENT_PLAYTEST__` with:

- a contract major version;
- capability discovery;
- a bounded summary of the current pack, focus, resident space/stage, camera, pause/lab state, status, tick, and coordinate frame;
- deterministically ordered, paginated queries for resident entities and props;
- distinct shared-definition, placement, content, and semantic identities;
- no setters, teleports, state mutation, private simulation driver, or automatic claim of determinism;
- no production-build exposure;
- on-demand allocation rather than a new per-frame dump.

Capabilities such as fixture selection, deterministic manual stepping, exact input replay, recent events, and trace correlation should initially report unavailable unless they genuinely ship. Later systems extend this contract instead of creating a parallel agent API.

## Scale rules

- Default to the current resident or visible slice, never the whole campaign.
- Page large collections with bounded limits and opaque continuation cursors.
- Keep semantic IDs stable enough to trace a visible cue to an individual placement and its shared definition.
- Discover controls and capabilities rather than naming current keys or HUD order as timeless facts.
- Keep a stable compatibility canary and also exercise the current shipped launch. The former shows that tooling still functions; the latter catches drift in the real game.
- Use semantic assertions and inspected captures, not pixel-perfect screenshot goldens.

## External developer tooling

The proposal should revalidate and then install or pin the supported route for:

- Playwright, using the `playwright cli` command surface and the official `.agents` skill layout;
- a Playwright-managed browser for reproducible automation, with system Chrome as an exploratory fallback;
- FFmpeg and ffprobe for local media inspection;
- the smallest relevant selection of Three.js specialist skills for animation, materials, lighting, interaction, and performance, checked against Uplift's then-current Three.js version.

The README should own developer setup commands, validation, upgrade/reinstallation procedure, transient-output locations, platform notes, and the boundary between developer tooling and the offline game runtime. Package and engine versions remain in their established canonical files rather than being duplicated in a prose table.

The Trail of Bits `openai-develop-web-game` workflow is an attributed pattern, not a dependency to copy wholesale. Retain its short input burst -> inspect actual image and concise state -> adjust loop. Do not import unrelated assumptions such as a permanent progress file, a second browser client, fullscreen controls, or unconditional time-stepping hooks.

## Media helper

Provide a repository-local helper that accepts a local clip, optional interval, and output directory. It should:

- inspect metadata with ffprobe;
- preserve the source;
- produce timestamp-labelled contact sheets and selectable full-size frames;
- produce an excerpt with source audio when present and report silent input explicitly;
- pass paths as process arguments so spaces and metacharacters are safe;
- use explicit sampling/output bounds for long recordings;
- report missing tools, codecs, unassessed sound, motion, or timing honestly.

Generated captures remain ignored scratch data. Retain only the compact evidence needed by the active change.

## Maintenance model

Maintenance must cover unknown future changes, not a closed list of current roadmap items.

Every future proposal should classify agent-workflow impact as:

- **not affected**, with a concrete reason;
- **compatible**, with named evidence;
- **modified**, with contract/skill/guide/test updates in the same change; or
- **unverified**, which blocks the affected checkpoint.

The semantic trigger is whether a change can alter what an agent can perceive, identify, control, reproduce, compare, or modify. This includes player-facing presentation, controls, camera, audio, interaction, browser composition, content loading and identity, saves/scenarios, telemetry/replay, media tools, or external skill dependencies. When a new system fits no existing category, the introducing change adds a maintenance category, affected skills, checks, capability representation, and a canary.

Use a machine-readable maintenance matrix to map known change surfaces to affected skills and required checks. Validate referenced paths, commands, skills, and test targets structurally, but do not use source hashes as a substitute for behavioural compatibility.

Provide two explicit maintenance commands:

- a machine doctor that reports `compatible`, `degraded`, or `incompatible` for Playwright/browser, FFmpeg/ffprobe, specialist skills, repository skills, media helper, and contract versions;
- a real browser smoke that starts the local page, uses real input, reads the bounded contract, captures and inspects a screenshot, exercises semantic inspection, checks console errors, and shuts down cleanly.

Ordinary verification should test the doctor and contract with injected fakes; it should not require globally installed tools or downloaded browser binaries. Real tool and browser checks run at the affected task and delivery gates.

## OpenSpec scope when activated

The future proposal is expected to add a reference-driven agent-playtesting capability and modify the play shell, review process, and clean-architecture/quality-gate capabilities. Its roadmap row should sit after direct locomotion, and arrival/readability should depend on it.

The proposal should justify more than eight tasks: machine setup, external tool boundaries, browser observation, three independent skills, media handling, maintenance governance, the pilot, and closing evidence require separate reviewable checkpoints. A working outline is:

1. External tooling and README setup.
2. Playwright skill and configuration.
3. Media helper.
4. Versioned agent-playtest interface.
5. Shared diagnostic guides.
6. Reference-study skill.
7. Game-play skill.
8. Reference-prototype skill.
9. Maintenance matrix, doctor, smoke runner, and review-process integration.
10. Scale, routing, media, stable-canary, and shipped-launch pilot.
11. Closing evidence and reviews.

Each task remains capped by Uplift's current file/task rules, includes targeted verification and full verification, receives the required independent reviews, and pauses for owner approval before commit.

## Pilot acceptance

Use the smallest representative shipped scenario available at implementation time. The initial intent is to compare a visible character/wardrobe distinction from the normal gameplay camera, vary position or staging through supported real controls, repeat under matched viewing conditions, and try another approach. Explain which cues travel with the figure and which stay with the room.

Also verify routing behaviour:

- a request to study a still selects analysis and stops;
- a request to show an approach selects observation without editing;
- a request to try the inferred principle composes study, baseline play, implementation workflow, and comparison.

Exercise the media helper on real external footage when supplied. Otherwise use a locally captured excerpt explicitly labelled as a fixture, and state precisely what was and was not assessed.

## Non-goals for the first delivery

- A general replay engine, unless already supplied by later authoritative work when the proposal is activated.
- A second page, canvas, renderer, or simulation driver.
- Full-world state dumps or enumeration of every asset.
- Cloud inference or API keys in runtime or tests.
- Treating screenshots as proof of player comprehension, artistic preference, causal prompting, deterministic replay, sound quality, or motion feel without the relevant evidence.
- Hard-coding the proving pack as the permanent workflow.

## Revalidation checklist before proposal

- Read the current root and relevant section guides, design notes, inbox, roadmap, specs, active changes, and package/tool pins.
- Confirm the direct-locomotion predecessor and arrival/readability successor still exist and remain the right insertion point.
- Recheck shipped controls, browser composition, camera, inspector, telemetry, saves, loaders, replay, scenario, audio, and content-provenance capabilities.
- Recheck the active Playwright command surface, installed browser, FFmpeg/ffprobe, and Three.js specialist compatibility from primary sources.
- Confirm whether the proving content remains an adequate pilot and compatibility canary.
- Confirm contract names, paths, global names, pagination limits, and production-stripping approach against the then-current architecture.
- Reassess task count and file boundaries under the then-current review gates.
- Ensure all currently unknown future systems are covered by the semantic impact rule rather than a closed roadmap list.
- Run the proposal workflow's independent audits and strict validation before owner review.

## External sources consulted during exploration

- Playwright agent CLI skills: <https://playwright.dev/agent-cli/skills>
- Playwright installation and browser setup: <https://playwright.dev/agent-cli/installation>
- Playwright command guide: <https://playwright.dev/docs/getting-started-cli>
- Trail of Bits curated web-game workflow: <https://github.com/trailofbits/skills-curated/tree/main/plugins/openai-develop-web-game>
- CloudAI-X Three.js skills: <https://github.com/CloudAI-X/threejs-skills>
- Homebrew FFmpeg formula: <https://formulae.brew.sh/formula/ffmpeg>

These links and all observed tool facts are snapshot evidence only. Revalidate them before proposal or implementation.
