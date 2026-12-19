import { Buffer } from 'node:buffer';
import { closeSync, constants, fstatSync, mkdtempSync, openSync, readSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { check, digest, fail, gitBytes, pathSchema, safePath } from '../project-record-io.mjs';
import {
  gitObjectId,
  resolveRetainedLocator,
  retainedLocatorSchema,
} from '../retained-evidence.mjs';
import {
  changePaths,
  classifyDelivery,
  deliveryChanges,
  deliveryGit,
  deliveryGitText,
  hasCoverageRisk,
  isPrivateDeliveryPath,
  isTestPath,
  readBasePolicy,
} from './policy.mjs';

export const deliveryId = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,79}$/);
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const text = z.string().trim().min(1);
const uniquePaths = z
  .array(pathSchema)
  .min(1)
  .refine((paths) => new Set(paths).size === paths.length);
const locator = z.union([
  retainedLocatorSchema,
  z.object({ kind: z.literal('private'), path: pathSchema, sha256 }).strict(),
]);
const stepFields = {
  kind: z.enum(['production', 'test', 'documentation']),
  message: z
    .string()
    .min(1)
    .max(200)
    .refine((value) => value === value.trim() && !value.includes('\0')),
  testsFollow: z.boolean(),
};
const patchStep = z
  .object({ ...stepFields, patch: z.string().min(1), formatPatch: z.string().min(1).optional() })
  .strict();
const treeStep = z.object({ ...stepFields, preTree: gitObjectId, tree: gitObjectId }).strict();
const candidateSchema = z
  .object({
    id: deliveryId,
    base: gitObjectId,
    policyBlob: gitObjectId,
    policyVersion: z.literal(1),
    scope: uniquePaths,
    steps: z.array(treeStep).min(1),
    finalTree: gitObjectId,
  })
  .strict();
const authorizationSchema = z
  .object({
    origin: text,
    binding: sha256,
    scope: uniquePaths,
    evidence: locator,
  })
  .strict();
const checkSchema = z
  .object({
    name: z.literal('verify'),
    binding: sha256,
    status: z.enum(['pass', 'fail']),
    evidence: locator,
  })
  .strict();
const verdictSchema = z
  .object({
    area: z.enum([
      'adversarial',
      'architecture',
      'performance',
      'testing',
      'logic',
      'design',
      'coverage',
      'G1',
      'G2',
      'G3',
      'G4',
      'G5',
      'G6',
    ]),
    status: z.enum(['verified', 'not-applicable', 'unverified']),
    reason: text,
  })
  .strict();
const reviewSchema = z
  .object({
    reviewer: text,
    brief: text,
    binding: sha256,
    evidence: locator,
    verdicts: z.array(verdictSchema).min(1),
    findings: z.array(
      z
        .object({
          finding: text,
          findingDisposition: z.enum(['fixed', 'rejected', 'deferred', 'unresolved']),
          reason: text,
        })
        .strict(),
    ),
  })
  .strict();
const intentSchema = z
  .object({
    version: z.literal(1),
    candidate: candidateSchema,
    authorization: authorizationSchema,
    checks: z.array(checkSchema),
    reviews: z.array(reviewSchema),
    blockers: z.array(text),
  })
  .strict();
const draftSchema = z
  .object({
    id: deliveryId,
    base: gitObjectId,
    scope: uniquePaths,
    steps: z.array(patchStep).min(1),
  })
  .strict();
const inputSchema = draftSchema.extend({
  authorization: authorizationSchema,
  reviews: z.array(reviewSchema),
  blockers: z.array(text),
});

export function deliveryDirectory(root) {
  return deliveryGitText(root, ['rev-parse', '--absolute-git-dir']);
}

export function intentBinding(candidate) {
  return digest(JSON.stringify(check(candidateSchema, candidate, 'candidate')));
}

const evidenceLimit = 6 * 1024 * 1024;

export function readEvidenceFile(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > evidenceLimit)
      fail('EVIDENCE', 'evidence must be a regular file of at most 6 MiB');
    const bytes = Buffer.alloc(stat.size + 1);
    let offset = 0;
    while (offset < bytes.length) {
      const count = readSync(fd, bytes, offset, bytes.length - offset, null);
      if (!count) break;
      offset += count;
    }
    if (offset !== stat.size) fail('EVIDENCE', 'evidence size changed during read');
    return bytes.subarray(0, offset);
  } finally {
    closeSync(fd);
  }
}

export function verifyEvidence(root, evidence, gitDirectory) {
  if (evidence.kind === 'git') {
    const bytes = resolveRetainedLocator(root, evidence);
    if (bytes.length > evidenceLimit) fail('EVIDENCE', 'Git evidence exceeds 6 MiB');
    return bytes;
  }
  const location = evidence.kind === 'private' ? (gitDirectory ?? deliveryDirectory(root)) : root;
  const path = safePath(location, evidence.path);
  const bytes = readEvidenceFile(path);
  if (digest(bytes) !== evidence.sha256) fail('EVIDENCE', `digest mismatch: ${evidence.path}`);
  if (evidence.kind === 'repo') {
    const tracking = gitBytes(root, ['ls-files', '--stage', '-z', '--', evidence.path]).toString(
      'utf8',
    );
    if (!/^100(?:644|755) [a-f0-9]+ 0\t/.test(tracking))
      fail('EVIDENCE', 'repository evidence must be tracked');
  }
  return bytes;
}

function inspectStepKind(step, paths) {
  if (step.kind === 'test' ? paths.some((path) => !isTestPath(path)) : paths.some(isTestPath))
    fail('INTENT', 'production and test paths must be committed separately');
  if (step.kind === 'documentation' && paths.some((path) => !path.endsWith('.md')))
    fail('INTENT', 'documentation step contains non-documentation paths');
}

function policyObligations(root, candidate) {
  const policy = readBasePolicy(root, candidate.base);
  if (policy.blob !== candidate.policyBlob || policy.version !== candidate.policyVersion)
    fail('INTENT', 'base policy identity changed');
  const baseTree = deliveryGitText(root, ['rev-parse', `${candidate.base}^{tree}`]);
  const tracked = new Set();
  let parent = baseTree;
  const classifications = [];
  let coverageRisk = false;
  const hasProduction = candidate.steps.some(({ kind }) => kind === 'production');
  const inspect = (changes) => {
    for (const path of changePaths(changes)) {
      if (isPrivateDeliveryPath(policy, path)) fail('INTENT', `private artifact: ${path}`);
      if (!candidate.scope.includes(path)) fail('INTENT', `outside authorized scope: ${path}`);
      tracked.add(path);
    }
    classifications.push(classifyDelivery(policy, changes));
    coverageRisk ||= hasCoverageRisk(policy, changes);
  };
  for (const [index, step] of candidate.steps.entries()) {
    for (const tree of new Set([step.preTree, step.tree]))
      if (deliveryGitText(root, ['cat-file', '-t', tree]) !== 'tree')
        fail('INTENT', 'step must name a tree');
    const postChanges = deliveryChanges(root, parent, step.tree);
    if (!postChanges.length) fail('INTENT', 'empty commit step');
    const before =
      step.preTree === step.tree ? postChanges : deliveryChanges(root, parent, step.preTree);
    if (before !== postChanges) inspect(before);
    inspect(postChanges);
    inspectStepKind(step, changePaths([...before, ...postChanges]));
    const prePaths = changePaths(before);
    for (const change of step.preTree === step.tree
      ? []
      : deliveryChanges(root, step.preTree, step.tree)) {
      if (
        change.kind !== 'M' ||
        change.oldMode !== change.newMode ||
        !prePaths.includes(change.newPath)
      )
        fail('INTENT', 'formatting changed a path or mode outside the approved step');
    }
    if (step.kind === 'test' && hasProduction && !candidate.steps[index - 1]?.testsFollow)
      fail('INTENT', 'test step must immediately follow its production step');
    if (
      step.testsFollow &&
      (step.kind !== 'production' || candidate.steps[index + 1]?.kind !== 'test')
    )
      fail('INTENT', 'production and its tests must be adjacent');
    parent = step.tree;
  }
  if (parent !== candidate.finalTree) fail('INTENT', 'final tree differs from last step');
  inspect(deliveryChanges(root, baseTree, candidate.finalTree));
  if (tracked.size !== candidate.scope.length)
    fail('INTENT', 'authorized scope must match changed paths');
  return {
    checks: policy.checks,
    coverageRisk,
    reviewers: Math.max(...classifications.map((item) => item.reviewers)),
    categories: [...new Set(classifications.flatMap((item) => item.categories))].sort(),
  };
}

export function describeIntent(root, input) {
  const draft = check(draftSchema, input, 'delivery draft');
  const policy = readBasePolicy(root, draft.base);
  const temporary = mkdtempSync(join(tmpdir(), 'uplift-delivery-index-'));
  const index = join(temporary, 'index');
  const steps = [];
  let parent = draft.base;
  try {
    for (const { patch, formatPatch, ...step } of draft.steps) {
      deliveryGit(root, ['read-tree', parent], { index });
      deliveryGit(root, ['apply', '--cached', '--binary', '--whitespace=nowarn', '-'], {
        index,
        input: Buffer.from(patch),
      });
      const preTree = deliveryGitText(root, ['write-tree'], { index });
      if (formatPatch)
        deliveryGit(root, ['apply', '--cached', '--binary', '--whitespace=nowarn', '-'], {
          index,
          input: Buffer.from(formatPatch),
        });
      const tree = deliveryGitText(root, ['write-tree'], { index });
      steps.push({ ...step, preTree, tree });
      parent = tree;
    }
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
  const candidate = {
    id: draft.id,
    base: draft.base,
    policyBlob: policy.blob,
    policyVersion: policy.version,
    scope: [...draft.scope].sort(),
    steps,
    finalTree: parent,
  };
  return { candidate, binding: intentBinding(candidate), ...policyObligations(root, candidate) };
}

function verifyAttestation(root, gitDirectory, kind, record) {
  const { evidence, ...fields } = record;
  const bytes = verifyEvidence(root, evidence, gitDirectory);
  let document;
  try {
    document = JSON.parse(bytes.toString('utf8'));
  } catch {
    fail('EVIDENCE', `invalid ${kind} attestation`);
  }
  if (
    !document ||
    document.kind !== kind ||
    Object.entries(fields).some(([key, value]) => !isDeepStrictEqual(document[key], value))
  )
    fail('EVIDENCE', `${kind} attestation does not match its recorded fields and candidate`);
}

function verifyRecords(root, intent, obligations, binding, { includeChecks }) {
  const { authorization, reviews, checks, blockers } = intent;
  const gitDirectory = deliveryDirectory(root);
  if (
    authorization.binding !== binding ||
    JSON.stringify([...authorization.scope].sort()) !== JSON.stringify(intent.candidate.scope)
  )
    fail('INTENT', 'authorization does not match exact candidate and scope');
  verifyAttestation(root, gitDirectory, 'authorization', authorization);
  if (blockers.length) fail('INTENT', 'unresolved blockers');
  if (
    new Set(reviews.map(({ reviewer }) => reviewer.toLowerCase())).size !== reviews.length ||
    reviews.length < obligations.reviewers
  )
    fail('INTENT', 'insufficient distinct reviewers');
  const covered = new Set();
  for (const review of reviews) {
    if (review.binding !== binding) fail('INTENT', 'stale review binding');
    verifyAttestation(root, gitDirectory, 'review', review);
    if (review.findings.some(({ findingDisposition }) => findingDisposition === 'unresolved'))
      fail('INTENT', 'unresolved review finding');
    if (
      obligations.coverageRisk &&
      !review.verdicts.some(({ area, status }) => area === 'coverage' && status === 'verified')
    )
      fail('INTENT', 'elevated reviewer must assess coverage loss and bypass');
    if (new Set(review.verdicts.map(({ area }) => area)).size !== review.verdicts.length)
      fail('INTENT', 'duplicate review verdict');
    for (const { area, status } of review.verdicts) {
      if (status === 'unverified') fail('INTENT', `required coverage unverified: ${area}`);
      covered.add(area);
    }
  }
  for (const area of verdictSchema.shape.area.options)
    if (area !== 'coverage' && !covered.has(area))
      fail('INTENT', `required coverage missing: ${area}`);
  if (includeChecks) {
    if (checks.length !== obligations.checks.length) fail('INTENT', 'missing or duplicate checks');
    for (const result of checks) {
      if (
        !obligations.checks.includes(result.name) ||
        result.status !== 'pass' ||
        result.binding !== binding
      )
        fail('INTENT', 'required check failed or is stale');
      verifyAttestation(root, gitDirectory, 'check', result);
    }
  }
}

export function prepareIntent(root, input, { runChecks } = {}) {
  const { authorization, reviews, blockers, ...draft } = check(
    inputSchema,
    input,
    'delivery input',
  );
  const { candidate, binding, checks, reviewers, coverageRisk } = describeIntent(root, draft);
  const intent = { version: 1, candidate, authorization, reviews, blockers, checks: [] };
  verifyRecords(root, intent, { checks, reviewers, coverageRisk }, binding, {
    includeChecks: false,
  });
  if (typeof runChecks !== 'function') fail('INTENT', 'isolated verification runner required');
  intent.checks = runChecks(root, candidate, binding, checks);
  return validateIntent(root, intent);
}

export function validateIntent(root, value) {
  const intent = check(intentSchema, value, 'delivery intent');
  const binding = intentBinding(intent.candidate);
  const obligations = policyObligations(root, intent.candidate);
  verifyRecords(root, intent, obligations, binding, { includeChecks: true });
  return intent;
}

export function verifyIntent(root, value, actual) {
  const intent = validateIntent(root, value);
  const { candidate } = intent;
  const step = candidate.steps[actual.completed.length];
  const expectedParent = actual.completed.at(-1) ?? candidate.base;
  if (!step || actual.parent !== expectedParent)
    fail('INTENT', 'actual parent does not match the next step');
  const expectedTree = actual.phase === 'pre' ? step.preTree : step.tree;
  if (actual.tree !== expectedTree)
    fail(
      'INTENT',
      `effective index differs from approved step tree (${actual.phase}, ${actual.tree}, expected ${expectedTree})`,
    );
  return step;
}
