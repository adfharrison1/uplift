# Spec Delta

## ADDED Requirements

### Requirement: Application-layer static determinism lint

ESLint SHALL forbid unseeded ambient time and randomness in `src/application/` using the same class of `no-restricted-syntax` rules already enforced in domain and content, and SHALL forbid `node:` built-in protocol imports, CommonJS `require`, and non-literal dynamic `import()` in application sources.

#### Scenario: Application Math.random fails lint

- **WHEN** any `src/application/**/*.ts` file calls `Math.random`, `Date.now`, `new Date()`, or `performance.now()` without an approved harness exemption path
- **THEN** `npm run lint` SHALL fail and name the file

#### Scenario: Application node and dynamic import bans fail lint

- **WHEN** any `src/application/**/*.ts` file imports via `node:` protocol, uses `require()`, or calls `import()` with a non-literal argument
- **THEN** `npm run lint` SHALL fail and name the file

### Requirement: Architecture import-shape determinism coverage

The architecture verification suite SHALL detect additional non-literal import shapes and re-export blind spots called out in engineering review, including type-only imports that resolve to forbidden layers when transpiled, and SHALL keep the existing domain/content randomness scan intact.

#### Scenario: Synthetic blind-spot fixtures fail the arch suite

- **WHEN** the architecture tests include guarded synthetic samples representing forbidden import shapes documented for this change
- **THEN** `npm run test:arch` SHALL report violations for those samples and continue to pass on the production tree

#### Scenario: Production tree remains clean

- **WHEN** `npm run test:arch` runs over the repository sources
- **THEN** it SHALL report zero layer-boundary, zero-explicit-any and determinism violations in `src/`

### Requirement: Slice JSON round-trip harness consumer

The golden harness verification path SHALL assert that every registered state slice round-trips through plain JSON encode and decode without mutation before coordinator golden runs claim slice determinism.

#### Scenario: Registered slices survive JSON round trip

- **WHEN** a harness test walks the registered slice catalog and encodes each default or representative value to JSON and back through the same codec the save path uses
- **THEN** the decoded value SHALL deep-equal the validated source and the test SHALL fail on the first offending slice id