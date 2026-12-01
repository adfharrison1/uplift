## MODIFIED Requirements

### Requirement: Lost keys cannot leave the player walking

The input state SHALL release every held key and drop every pending press when the window loses focus, when the page is hidden or unloaded, when an editable element gains focus, when Meta goes down, and when a context menu opens. A `keyup` SHALL release its key wherever the focus is.

#### Scenario: Losing window focus releases held keys

- **WHEN** `KeyW` is held and the window loses focus before its `keyup` arrives
- **THEN** the next input frame SHALL hold no actions and SHALL report no presses

#### Scenario: Hiding the page releases held keys

- **WHEN** `KeyD` is held and the page becomes hidden
- **THEN** the next input frame SHALL hold no actions

#### Scenario: A press just before focus loss is dropped

- **WHEN** `Space` goes down and the window loses focus before the next animation frame
- **THEN** the next input frame SHALL report no presses

#### Scenario: Focusing a text field releases held keys

- **WHEN** `KeyW` is held and an editable element gains focus
- **THEN** the next input frame SHALL hold no actions

#### Scenario: A release inside a text field still releases

- **WHEN** `KeyW` is held, an editable element has focus, and the `keyup` for `KeyW` arrives there
- **THEN** no later input frame SHALL hold forward

#### Scenario: Meta releases held keys

- **WHEN** `KeyW` is held and Meta goes down
- **THEN** the next input frame SHALL hold no actions, so a `keyup` the platform withholds while Meta is down cannot leave forward held

#### Scenario: A key released after focus returns does not stick

- **WHEN** `KeyW` is held, the window loses focus, and the `keyup` arrives after focus returns
- **THEN** no input frame after the focus loss SHALL hold forward

#### Scenario: A context menu releases held keys

- **WHEN** `KeyW` is held and a context menu opens, for example on a Ctrl-click, before its `keyup` arrives
- **THEN** the next input frame SHALL hold no actions, and the context menu SHALL NOT be prevented
