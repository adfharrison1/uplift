# Spec Delta

## ADDED Requirements

### Requirement: Playtest tooling verifies offline with injected fakes

`npm run verify` SHALL test the doctor, smoke runner, media helper, analysis tool, sheet builder and contract with injected process runners and synthetic images. It SHALL NOT require Playwright browsers, FFmpeg, ffprobe, external skills, a GPU or network access. Real tool and browser checks SHALL run at the affected task and delivery checkpoints.

#### Scenario: A machine without media tools

- **WHEN** `npm run verify` runs on a machine without FFmpeg or a Playwright browser
- **THEN** every playtest test SHALL run and pass, with no test skipped for a missing tool

### Requirement: Architecture checks keep the agent contract out of production paths

Architecture verification SHALL fail when:

- a source module other than the contract module names the agent playtest global;
- any module imports the contract module except through one dynamic import inside a development-build guard in the browser composition;
- the contract module writes to `globalThis` at import time.

#### Scenario: The global leaks into another module

- **WHEN** a second source module references `__UPLIFT_AGENT_PLAYTEST__`
- **THEN** architecture verification SHALL fail and name the module

#### Scenario: A static import of the contract

- **WHEN** a source module imports the contract module statically
- **THEN** architecture verification SHALL fail and name the importing module

### Requirement: Architecture checks cover playtest references

Architecture verification SHALL fail on any of the following:

- a stale maintenance-matrix reference;
- a matrix external skill whose harness locations omit the shared skill folder;
- a root README without its agent playtesting tools section;
- a look-library entry with a missing required field, a missing patch, or a missing or oversized capture;
- a project skill without its `.claude/skills` link;
- a routing case with an unknown workflow.

#### Scenario: A valid library, matrix and skill set

- **WHEN** every matrix reference resolves, every library entry is complete within limits and every project skill has its link
- **THEN** the playtest architecture checks SHALL pass

#### Scenario: A skill without its link

- **WHEN** a project skill directory has no matching `.claude/skills` link
- **THEN** architecture verification SHALL fail and name the skill

#### Scenario: An external skill outside the shared folder

- **WHEN** a matrix external skill lists only harness-specific folders
- **THEN** architecture verification SHALL fail and name the skill

#### Scenario: The README setup section is missing

- **WHEN** the root README has no `agent-playtesting-tools` section
- **THEN** architecture verification SHALL fail and name the missing anchor

### Requirement: Study snapshots and workflow guidance are discoverable

Reusable study snapshots SHALL live in tracked `notes/explorations/` and appear in its parent index. Project workflow guidance SHALL live in tracked project documentation or `.agents/skills/`, never solely in `.playtest/`. New tracked directories introduced by this workflow SHALL have one canonical purpose and a parent index or navigation link.

#### Scenario: A study snapshot is not indexed

- **WHEN** a dated reusable study snapshot exists under `notes/explorations/` but is missing from the parent index
- **THEN** architecture verification SHALL fail and name the unindexed snapshot

### Requirement: Local reference media remains ignored and optional

Owner-supplied reference media, sidecars and generated reference pixels SHALL remain under fully ignored `.playtest/`; no `.playtest/` file SHALL be tracked. Documentation and architecture checks SHALL pass when `.playtest/` is absent.

#### Scenario: Local media is accidentally tracked

- **WHEN** any file under `.playtest/` is present in the Git index
- **THEN** architecture verification SHALL fail and name the tracked path

#### Scenario: Clean checkout has no local playtest directory

- **WHEN** documentation and architecture verification run without `.playtest/`
- **THEN** they SHALL pass, while shared skills and tracked exploration snapshots remain discoverable

#### Scenario: New workflow documentation has no canonical route

- **WHEN** a tracked guide or reusable research record is added without its canonical parent index or project-navigation link
- **THEN** architecture verification SHALL fail and identify the undiscoverable document
