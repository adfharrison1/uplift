# Local reference and playtest evidence

This directory contains owner-supplied media, captures and generated analysis
for local inspection. Media and derived images stay ignored by Git. The
tracked catalog instructions and templates live in `resources/README.md`.

Keep each reference in one topic folder. Video packages keep the unchanged
clip and `.reference.json` sidecar at the package root, with selected frames,
contact sheets, readings, timestamp lists and helper outputs under `evidence/`.
Do not create one-off directories at the `.playtest/` root. Use explicit
`--out` paths under the relevant package's `evidence/` directory. Preserve the
original media and do not duplicate the same derived sheet or frame in several
locations without a clear use.

Reference sidecars preserve the owner's stated reason separately from
observations and working hypotheses. Do not add `source` or `license`
properties. A local reference or its sidecar is not a durable design record:
when an investigation surfaces reusable findings, summarize them in a tracked
snapshot indexed by `../notes/explorations/README.md`. Keep that snapshot
noncanonical until the owner adopts a conclusion through the applicable
design/spec workflow.

Before using old evidence, check the clip and capture provenance available in
its local package, and re-open the actual media needed to support the claim.
State when motion, sound, timing or hardware performance was not assessed.
