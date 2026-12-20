import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { afterEach, describe, expect, it } from 'vitest';
const { classifyDelivery, deliveryChanges, readBasePolicy } = (await import(
  new URL('../../../scripts/delivery/policy.mjs', import.meta.url).href
)) as {
  classifyDelivery(
    policy: unknown,
    changes: unknown[],
  ): { reviewers: number; categories: string[] };
  deliveryChanges(root: string, from: string, to: string): unknown[];
  readBasePolicy(root: string, base: string): unknown;
};

const roots: string[] = [];
const gitEnv = Object.fromEntries(
  Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')),
);
const guide = readFileSync(new URL('../../../AGENTS.md', import.meta.url), 'utf8');
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'uplift-delivery-policy-'));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', root, '-c', 'commit.gpgsign=false', ...args], { env: gitEnv })
      .toString()
      .trim();
  git('init', '-q');
  git('config', 'user.name', 'Fixture');
  git('config', 'user.email', 'fixture@example.invalid');
  writeFileSync(join(root, 'AGENTS.md'), guide);
  git('add', 'AGENTS.md');
  git('commit', '-qm', 'Policy');
  return { root, git, base: git('rev-parse', 'HEAD') };
}
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

describe('base delivery policy', () => {
  it('classifies ordinary, persistence, governance, and multi-layer changes deterministically', () => {
    const { root, base } = fixture();
    const policy = readBasePolicy(root, base);
    const add = (path: string) => ({
      kind: 'A',
      newPath: path,
      oldMode: '000000',
      newMode: '100644',
    });
    expect(classifyDelivery(policy, [add('src/domain/effects.ts')])).toEqual({
      reviewers: 1,
      categories: [],
    });
    const changes = [
      add('src/domain/effects.ts'),
      add('src/application/SaveCodec.ts'),
      add('.husky/pre-commit'),
    ];
    expect(classifyDelivery(policy, changes)).toEqual({
      reviewers: 2,
      categories: ['cross-layer', 'governance', 'persistence'],
    });
    expect(classifyDelivery(policy, changes.toReversed())).toEqual(
      classifyDelivery(policy, changes),
    );
    const protectedPaths = [
      'src/infrastructure/persistence/safeLocalFiles.ts',
      'src/interfaces/vite/localDiskBridgePlugin.ts',
      'src/infrastructure/telemetry/RollingLogCompactor.ts',
      'scripts/delivery/guard.mjs',
      'vitest.config.ts',
      'src/.prettierrc.json',
      'src/prettier.config.mjs',
      'src/package.json',
      '.editorconfig',
    ];
    for (const path of protectedPaths)
      expect(classifyDelivery(policy, [add(path)]).reviewers).toBe(2);
    expect(
      classifyDelivery(policy, [
        { kind: 'D', oldPath: 'tests/unit/ordinary.test.ts', oldMode: '100644', newMode: '000000' },
      ]),
    ).toEqual({ reviewers: 2, categories: ['governance'] });
    expect(
      classifyDelivery(policy, [
        add('src/content/scene/starterHoldStages.ts'),
        add('src/content/worlds/starterHoldPack.ts'),
      ]).categories,
    ).toContain('cross-layer');
    expect(
      classifyDelivery(policy, [
        {
          kind: 'R',
          oldPath: 'ordinary.md',
          newPath: 'AGENTS.md',
          oldMode: '100644',
          newMode: '100644',
        },
      ]).reviewers,
    ).toBe(2);
    expect(classifyDelivery(policy, [add('tests/architecture/docs_truth.test.ts')])).toEqual({
      reviewers: 2,
      categories: ['architecture'],
    });
  });

  it('reads both rename paths and uses the committed policy while the working guide changes', () => {
    const { root, git, base } = fixture();
    git('mv', 'AGENTS.md', 'moved-guide.md');
    const next = git('write-tree');
    expect(deliveryChanges(root, git('rev-parse', 'HEAD^{tree}'), next)).toEqual([
      {
        kind: 'R',
        oldPath: 'AGENTS.md',
        newPath: 'moved-guide.md',
        oldMode: '100644',
        newMode: '100644',
      },
    ]);
    writeFileSync(join(root, 'AGENTS.md'), '# Weakened policy');
    expect(classifyDelivery(readBasePolicy(root, base), deliveryChanges(root, base, next))).toEqual(
      {
        reviewers: 2,
        categories: ['governance'],
      },
    );
  });

  it.each([
    'src/application/simulation/SimulationCoordinator.ts',
    'src/interfaces/composition/browserMain.ts',
    'src/interfaces/composition/bridgeTransport.ts',
    'src/application/headless/runScenario.ts',
    'src/domain/core/StateSliceRegistry.ts',
  ])('elevates production-only changes to the persistence owner %s', (path) => {
    const { root, base } = fixture();
    const policy = readBasePolicy(root, base);
    expect(
      classifyDelivery(policy, [
        { kind: 'M', oldPath: path, newPath: path, oldMode: '100644', newMode: '100644' },
      ]),
    ).toEqual({ reviewers: 2, categories: ['persistence'] });
  });

  it('refuses missing, duplicate or invalid active policy blocks', () => {
    const { root, git } = fixture();
    for (const contents of [
      '# No policy',
      guide + guide,
      guide.replace('"version":1', '"version":9'),
    ]) {
      writeFileSync(join(root, 'AGENTS.md'), contents);
      git('add', 'AGENTS.md');
      git('commit', '-qm', 'Invalid policy');
      expect(() => readBasePolicy(root, git('rev-parse', 'HEAD'))).toThrow(/policy/i);
    }
  });
});
