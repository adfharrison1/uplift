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
