# Character and wardrobe

**Question:** Can a character's identity or role be read at the gameplay scale?

**Two mechanisms:** (1) costume silhouette, material values or distinguishing props collapse together; (2) pose, occlusion, background or camera scale hides otherwise distinct features. Neither mechanism proves a character's rank or personality from a reference alone.

**Distinguishing observation:** inspect the whole frame and then same-scale character crops. Separate owner-stated role/taste from visible sleeve, outline, prop and value observations. Compare the same pose on light and dark backgrounds, including greyscale and deutan/protan views. If the feature survives background changes but merges in greyscale, value separation is a plausible cause; if it disappears only behind an arm or wall, examine pose/occlusion first. A still does not assess gait, cloth motion or interaction with props.

**Cheap experiment:** use [play](../play.md) for real-input views of the shipped characters. On an explicit try request, [prototype](../prototype.md) one silhouette or wardrobe-value variable with pose, lights and camera held constant; challenge against another background. Keep content identity and authored wardrobe parameters in their registered content homes, never hardcode character IDs in domain/application. Use [judge](../judge.md) for preference; do not infer a wardrobe requirement from an agent's reading.

**Falsifiable example (illustrative):** “Sleeve width alone makes the scholar distinct” predicts a wider sleeve remains identifiable at gameplay scale in both backgrounds without changing colour or pose. If only the brighter palette distinguishes it, or the sleeve is occluded, the silhouette claim is unsupported. Do not assign rank from a uniform lineup when the owner supplied it only for variation within a shared theme.
