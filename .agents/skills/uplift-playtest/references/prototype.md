# Prototype a principle

An explicit try/change request authorizes this workflow; an explanation or show request does not. A prototype tests a prediction, not an art-direction decision. Read the [exploration index](../../../../notes/explorations/README.md) before related work and revalidate relevant snapshots against the current checkout. Reuse the owner's observations without upgrading an aspiration into acceptance criteria.

## Predict and isolate

When a brief cites an existing look-library entry, include its capture as the comparison reference and retain its scope. Reuse or produce a [study](study.md), then name the question, predicted visible outcome and competing diagnosis. Use the relevant [diagnostic guide](../SKILL.md#diagnostic-guides) for each claim. For example: stronger doorway contrast may improve route reading, but the competing cause may be camera occlusion. State what observation would disprove the contrast explanation.

Capture the shipped baseline through [play](play.md). Choose the smallest reversible variable that distinguishes the mechanisms. Name its value, controls held constant and expected failure. If variables must travel together, declare a bundle and list every changed variable; do not attribute its result to one component.

## Make a reversible experiment

Hand source edits to [OpenSpec apply](../../openspec-apply-change/SKILL.md), with the prediction, baseline, named variable and acceptance evidence. Confirm that an approved task covers the experiment; otherwise propose the needed scope and wait. A try request does not bypass task review or owner approval before commit. Read scoped AGENTS/README guidance and preserve unrelated work.

Record the full baseline commit and existing local changes. Keep each temporary variant isolated from other edits, record parameters, and save its replayable `.patch` under ignored `.playtest/` **before reverting it**. An unchanged incumbent can have an empty patch. Confirm that the saved patch reproduces the variant against its stated baseline. Revert only owned experimental hunks, never reset the working tree or discard another person's edits. If changes overlap and cannot be separated confidently, stop before reverting. Patches and screenshots are evidence; they are not permission to retain a renderer change.

## Compare and challenge

Restore the same scenario, camera and operative pose through real controls, then follow [judge](judge.md) for capture matching, tuning and owner comparison. A failed sidecar or unfair capture is recaptured or explicitly explained before a sheet is shown. Compare the prediction with the actual inspected pictures and descriptive readings; numerical similarity cannot select a look.

Challenge the result under a second condition, such as another room, viewing angle, background value or light direction. Keep the tested variable and record the new condition. If it fails, narrow the claim or revise the diagnosis; do not present one favourable frame as general success. An owner comparison request alone does not authorize inventing new source variants; use already authorized patches or obtain experiment scope first.

## Restore and hand off

Save patches, parameters and results, restore owned throwaway edits, release held input and close only owned processes. Report the inspected baseline, variant, challenge result, uncertainty and what remains untested. Useful findings belong in a concise tracked snapshot indexed by the exploration index: separate owner impressions, observations, hypotheses and unresolved questions. Preserve useful text even if local media is absent; keep private pixels in `.playtest/`. Snapshots remain noncanonical.

For delivery, hand the winning hypothesis and replayable patch to the applicable approved apply task, with matched/challenge evidence and any owner look-library entry. Adoption still requires that task's verification, two independent reviews and owner approval. Record unplanned fixes through review gates; do not silently expand the task or convert a taste preference into a requirement.
