# Retained Uplift knowledge

This inventory records how the migration accounts for 22 capability documents and 20 archived changes at the stated baseline. It preserves references to the committed source bytes so later phases can verify evidence after the working paths move.

The destination names the primary home for the retained behavior or decision. A mixed source contains material with more than one disposition. Historical sources preserve rationale and evidence through Git. Their presence here does not make earlier workflow steps or implementation details current requirements.

Read the source objective and its consumer together. Preserve owner wording and unfinished design status, observed behavior and failure cases. Preserve readable cues, accessible alternatives, semantic inspection, shape validation, collision and resource lifetimes. Owner-approved visual direction and the planned redesign remain separate from the preservation work.

The checker rebuilds expected source IDs from the baseline Git tree. Capability objects are file blobs and archive objects are directory trees. The ID suffix is the first 16 hexadecimal characters of the SHA-256 digest of the original repository path, so the inventory can refer to a source without making the source name part of live guidance. The checker also verifies linked fix, test and review evidence from the baseline ledger and receipts. Supplemental locators below retain decisions and record sources that those receipts do not cover.

Run `node scripts/check-retained-knowledge.mjs --check` from a full clone with the baseline and cited commits reachable from `HEAD`. Use `git show <blob>` to read a capability or archive file and `git ls-tree -r <tree>` to list an archive’s paths and blob IDs. Missing commit objects, missing evidence or differences in the referenced bytes require investigation before retiring sources.

```yaml
baseline: '6cfdbbef12864cd0e836a13b09b5fdbe0c8dd474'
sources:
  - {
      'id': 'capability-1ccb5c7242a619ba',
      'object': 'fa39cb3c073e590cd8a86c9c64815be34502fb0b',
      'treatment': 'mixed',
      'destination': 'src/interfaces/README.md',
      'summary': 'Scene graphs retain semantic inspection, shape validation, pose updates, per-object selection and resource lifetimes.',
    }
  - {
      'id': 'capability-91748bf000c3bf03',
      'object': 'f2aad621f1faf8a88af8fd22e9633b6465706e5b',
      'treatment': 'mixed',
      'destination': 'AGENTS.md',
      'summary': 'Architecture, toolchain and verification preserve deterministic code, inward boundaries, consumer tests and discoverable guidance.',
    }
  - {
      'id': 'capability-53c4b14cc4e3123f',
      'object': 'f25b1fedbaa86309e97155b5c22481a87353ac9f',
      'treatment': 'shipped',
      'destination': 'src/domain/README.md',
      'summary': 'Fixed-step movement and pure effects retain event order, movement outcomes, cognitive timing and deterministic evaluation.',
    }
  - {
      'id': 'capability-ceb84600a4482602',
      'object': '846bfe41d5a3411caa6d16c92cc04db0651caade',
      'treatment': 'mixed',
      'destination': 'README.md',
      'summary': 'Defect tracking retains identity, revisions, evidence, state transitions, resolution receipts and recovery.',
    }
  - {
      'id': 'capability-9db3e7f933c99aa0',
      'object': '42da48cf89c4909a083d237b8ff2b9c08a53e513',
      'treatment': 'owner-decision',
      'destination': 'DESIGN_NOTES.md',
      'summary': 'Raw notes, approved dispositions, canonical placement and document fidelity remain distinct.',
    }
  - {
      'id': 'capability-823d4bb3eb5e95e4',
      'object': 'fc2a276dbeeb923dd6eafe7e0117c885cb79b620',
      'treatment': 'shipped',
      'destination': 'src/domain/README.md',
      'summary': 'Seeded state, slice storage, discrete effects, freeze semantics, world digests and replay retain deterministic boundaries.',
    }
  - {
      'id': 'capability-eb87b8b9f0d10859',
      'object': '6ace1e916930c11fca8755f34acc635a579c0c2b',
      'treatment': 'shipped',
      'destination': 'src/domain/README.md',
      'summary': 'Direct movement retains authored mode, swept blocking, portal outcomes and caller-visible steer behavior.',
    }
  - {
      'id': 'capability-daaa09db954be58b',
      'object': '800b26f99589cd2d1fc6586396a5ddf65c98ddb4',
      'treatment': 'shipped',
      'destination': 'src/domain/README.md',
      'summary': 'Civilization and operative ledgers retain bounded lineage transitions and strict authored input.',
    }
  - {
      'id': 'capability-29cf67b2fe42bfac',
      'object': '1d316589819bcdff6a0d55fc4f68ddb27c7c317e',
      'treatment': 'shipped',
      'destination': 'src/domain/README.md',
      'summary': 'Spatial partitioning and weighted separation retain off-stage, waypoint snap and authored-weight behavior.',
    }
  - {
      'id': 'capability-1364605540d48ec9',
      'object': '7c81a9ba40ef8fb19541046881dd194661f27bd6',
      'treatment': 'mixed',
      'destination': 'src/application/README.md',
      'summary': 'Visual blueprints, semantic addresses, pure projection and the tracking camera remain functional contracts.',
    }
  - {
      'id': 'capability-b1abcb04e6e40c34',
      'object': 'c56469df83bb374d347bbd68d0cd1dae468d16a9',
      'treatment': 'shipped',
      'destination': 'src/domain/README.md',
      'summary': 'Versioned pack identity, deterministic behavior ordering and reference validation remain registry contracts.',
    }
  - {
      'id': 'capability-e1a50343b9f83616',
      'object': '24810430bb8e42fe160fd7ec576e855f3247b760',
      'treatment': 'shipped',
      'destination': 'src/infrastructure/README.md',
      'summary': 'Versioned local saves retain confinement, recoverability and meaningful slot readback; bridge duties live in the interfaces guide.',
    }
  - {
      'id': 'capability-f2d754b9d82d727e',
      'object': 'ab3233e050ee56d67f4a594afcb5548c0ef6bc82',
      'treatment': 'shipped',
      'destination': 'src/interfaces/README.md',
      'summary': 'A single page owns the resident stage, controls, frame ordering, status, resource residency and the development observation contract.',
    }
  - {
      'id': 'capability-d09627fce9a295a0',
      'object': '90a841c27899ef8afac7c59ca100346fd24d9d75',
      'treatment': 'shipped',
      'destination': 'src/interfaces/AGENTS.md',
      'summary': 'Physical-key input retains immutable frames, editable-field exclusions, loss-of-focus release and stable held direction.',
    }
  - {
      'id': 'capability-312aaa304d5f2e85',
      'object': 'ad01c887bc0d9c3b9fbcf83275083215d6a33196',
      'treatment': 'mixed',
      'destination': 'README.md',
      'summary': 'Reference study, real-control play, accessible comparisons, owner choices and bounded local media remain useful playtest capabilities.',
    }
  - {
      'id': 'capability-f67d44fad9d3ac3c',
      'object': 'c22697b4e69eaef15bebafb6791fa4b9efe9d24f',
      'treatment': 'mixed',
      'destination': 'AGENTS.md',
      'summary': 'Retain independent specialist review, evidence, consumer traces and owner authority; proposed delivery policy is separate from current steps.',
    }
  - {
      'id': 'capability-34b08c816e4339fd',
      'object': 'e916d1aadd6c86113eae3d9c37a9414f43b26822',
      'treatment': 'mixed',
      'destination': 'README.md',
      'summary': 'Roadmap validation preserves order, dependencies, milestones, parked conditions and evidence-backed delivery.',
    }
  - {
      'id': 'capability-df2215cf58796fad',
      'object': 'c15fbf441734130ad4120a5dfe097fa88a19b48a',
      'treatment': 'shipped',
      'destination': 'src/infrastructure/README.md',
      'summary': 'Injected-clock NDJSON logging, retention and compaction retain readback and failure behavior.',
    }
  - {
      'id': 'capability-f3a0729042201a4d',
      'object': '83df3b94e20d54f3cb384a78017f1ebacc13380e',
      'treatment': 'shipped',
      'destination': 'src/application/README.md',
      'summary': 'Authored shape resolution drives drawing and collision; missing shape identities fail before launch publication.',
    }
  - {
      'id': 'capability-0dccac0f7e053e04',
      'object': '4ccfa011181083b6907b765af284d3662c69e198',
      'treatment': 'shipped',
      'destination': 'src/interfaces/README.md',
      'summary': 'Inspector addresses, mutations and confined disk saves retain visible status and authorization boundaries.',
    }
  - {
      'id': 'capability-941582e5240a06db',
      'object': '3d883c70c6cf7910a801ddb834073ac911b0e52b',
      'treatment': 'shipped',
      'destination': 'src/content/README.md',
      'summary': 'The proving pack connects its authored rooms and portal traversal with matching visible stage data.',
    }
  - {
      'id': 'capability-fe7e0f3790c3e10c',
      'object': 'ec0e87401671b9ff558a8da9e83b9df57251d2b1',
      'treatment': 'shipped',
      'destination': 'src/domain/README.md',
      'summary': 'Waypoint plans, portal gates, path truncation and no-mutation refusals remain deterministic.',
    }
  - {
      'id': 'archive-3f0b0d6bae8b57f5',
      'object': '5d83ebc862cba58235c7544df896ce7939f21be7',
      'treatment': 'historical',
      'destination': 'AGENTS.md',
      'summary': 'Initial toolchain and deterministic architecture evidence.',
    }
  - {
      'id': 'archive-216be5fbbe8238ad',
      'object': 'e98bccdbc1c8407dd6dcdbe618df8e7858ef7c9f',
      'treatment': 'historical',
      'destination': 'README.md',
      'summary': 'Initial formatter, lint and hook evidence.',
    }
  - {
      'id': 'archive-67469e0aae218a1e',
      'object': 'cb811897c89d55dac96625014b571c5116630cc0',
      'treatment': 'historical',
      'destination': 'src/infrastructure/README.md',
      'summary': 'Telemetry and save implementation history.',
    }
  - {
      'id': 'archive-89a5e39fee21bd43',
      'object': '490596494301550db529eb0a2db310fcbd947e92',
      'treatment': 'historical',
      'destination': 'src/domain/README.md',
      'summary': 'Registry, kinematics and legacy foundation history.',
    }
  - {
      'id': 'archive-63a2407031c88e45',
      'object': '00783cd03899356612e9296ea2fd74bf2975b47e',
      'treatment': 'mixed',
      'destination': 'src/interfaces/README.md',
      'summary': 'Camera, semantic scene inspection and frame presentation history.',
    }
  - {
      'id': 'archive-b1ee8708770afd5c',
      'object': '21d2cd2bc39b2420507b183542048753bc2a8339',
      'treatment': 'historical',
      'destination': 'src/domain/README.md',
      'summary': 'Waypoint, separation and proving-room movement evidence.',
    }
  - {
      'id': 'archive-dfa26319410d088f',
      'object': 'bb2cf6084ac67c6ad002785ad41621a8f324c650',
      'treatment': 'historical',
      'destination': 'src/interfaces/README.md',
      'summary': 'Campaign page, resident stages and browser wiring history.',
    }
  - {
      'id': 'archive-c45b05346790e54a',
      'object': 'dc36b95cd9448611cd4b2cc28b8f3587f3679000',
      'treatment': 'historical',
      'destination': 'AGENTS.md',
      'summary': 'Local bridge, logging and verification safety evidence.',
    }
  - {
      'id': 'archive-d34bac325604ef36',
      'object': '57265958f22ed6cc2de0eff1c7e84a296619079e',
      'treatment': 'historical',
      'destination': 'src/domain/README.md',
      'summary': 'Legacy mutation and seed continuity evidence.',
    }
  - {
      'id': 'archive-e216203da32991fb',
      'object': 'e0aca33af465a818d129be808afbdf078ad4f94f',
      'treatment': 'mixed',
      'destination': 'README.md',
      'summary': 'Design integrity, roadmap ordering and defect provenance decisions.',
    }
  - {
      'id': 'archive-e173bc3ee00deee2',
      'object': 'eadbbac346d4f5331f5452812385e3c6e1c04fba',
      'treatment': 'historical',
      'destination': 'src/domain/README.md',
      'summary': 'Slice round-trip, versioning and state publication evidence.',
    }
  - {
      'id': 'archive-0502fd39469b7112',
      'object': 'afb4f0bac8f8fbba2fe17a25c58662d29aea9c12',
      'treatment': 'historical',
      'destination': 'src/infrastructure/README.md',
      'summary': 'Save identity, migration and failure recovery evidence.',
    }
  - {
      'id': 'archive-0d943a7e68e669f4',
      'object': '8c2e6d8af016144a402ef6c20964454050b85dd7',
      'treatment': 'historical',
      'destination': 'src/domain/README.md',
      'summary': 'Effect outcomes, pause boundaries and frame error containment evidence.',
    }
  - {
      'id': 'archive-2106b73e832aa022',
      'object': '4ad8b7c2685282287f354e0b7e298f6e3ef9b003',
      'treatment': 'historical',
      'destination': 'tests/README.md',
      'summary': 'Golden replay and determinism harness evidence.',
    }
  - {
      'id': 'archive-aa4793bffdcd84e0',
      'object': '45a22ad764230276ba4c5eeae744e4c6666680d1',
      'treatment': 'historical',
      'destination': 'src/application/README.md',
      'summary': 'Fixed-step accumulation, interpolation and frame ordering evidence.',
    }
  - {
      'id': 'archive-78e9ca7b59b31a51',
      'object': '8b6d7d4f4855a6531c3cd89f7e0f452f286f950a',
      'treatment': 'historical',
      'destination': 'src/domain/README.md',
      'summary': 'Waypoint and portal kinematics failure-case evidence.',
    }
  - {
      'id': 'archive-6d070914516a4237',
      'object': '5ed500a626d9280058836096edd428b717257ada',
      'treatment': 'mixed',
      'destination': 'src/interfaces/README.md',
      'summary': 'Resource sharing, stage warm-up, shape resolution and inspector evidence.',
    }
  - {
      'id': 'archive-592269fe8276430c',
      'object': 'e361f7fa1fca98111ba20b688ec17b27237ffddd',
      'treatment': 'historical',
      'destination': 'src/interfaces/AGENTS.md',
      'summary': 'Controls and direction-latching evidence.',
    }
  - {
      'id': 'archive-b73fd43025b561bc',
      'object': '6fe613b1c4ab802a970c447779871c27f6b21faa',
      'treatment': 'historical',
      'destination': 'src/domain/README.md',
      'summary': 'Swept footprint, door and landing behavior evidence.',
    }
  - {
      'id': 'archive-54becd1ee0758061',
      'object': '238589d0107cb5035d2121b1ae91f96e7e6e14b9',
      'treatment': 'mixed',
      'destination': 'design/look-library.md',
      'summary': 'Reference study, visual comparison, owner-scope and playtest governance evidence.',
    }
evidence:
  - {
      'kind': 'git',
      'commit': '6cfdbbef12864cd0e836a13b09b5fdbe0c8dd474',
      'path': 'openspec/roadmap.yaml',
      'sha256': '388d420d20f1a0d8ce32db8a2156b5cde8a57eac30b4b40241e105e014946967',
    }
  - {
      'kind': 'git',
      'commit': '6cfdbbef12864cd0e836a13b09b5fdbe0c8dd474',
      'path': 'openspec/defect-ledger.yaml',
      'sha256': '4bf740524d9f3d5201e75a9291b6c61ee0c447f90b1aabe27f085216246edd4c',
    }
  - {
      'kind': 'git',
      'commit': '6cfdbbef12864cd0e836a13b09b5fdbe0c8dd474',
      'path': 'notes/inbox.md',
      'sha256': '2b535457bc0891f90534846cd22bf95f50e7d2ac90f938beba5c1488cc7092c8',
    }
  - {
      'kind': 'git',
      'commit': '6cfdbbef12864cd0e836a13b09b5fdbe0c8dd474',
      'path': 'design/look-library.md',
      'sha256': 'd85c4f5868714afaa1cbc04c585e863e4581a0551f4f307876f213bca571dc64',
    }
  - {
      'kind': 'git',
      'commit': '6cfdbbef12864cd0e836a13b09b5fdbe0c8dd474',
      'path': 'reviews/2026-11-08-root-and-branch/register.md',
      'sha256': '26f5349ab3818c345f1df29b8f04f013a90c82b92430f7707df32146f4de0437',
    }
  - {
      'kind': 'git',
      'commit': '6cfdbbef12864cd0e836a13b09b5fdbe0c8dd474',
      'path': 'notes/explorations/2026-12-07-proving-stage-physicality-and-art-pipeline/README.md',
      'sha256': '188faf4ac2a2000afa642d42f74d8265b4e9f464547b12cfbdaf9817e8ec4127',
    }
  - {
      'kind': 'git',
      'commit': '6cfdbbef12864cd0e836a13b09b5fdbe0c8dd474',
      'path': 'notes/explorations/2026-12-07-reference-library-findings/README.md',
      'sha256': '85bb1e9747993c1fa30c58715f40ba314e4eb6c64d16e4a703142910968928d5',
    }
```
