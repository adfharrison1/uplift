import { Buffer } from 'node:buffer';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';
import { stringify } from 'yaml';
import { check, digest, fail, pathSchema, safePath } from './project-record-io.mjs';
import {
  archiveChangeId,
  archiveIdentity,
  atomicWrite as checkedAtomicWrite,
  canonical,
  changePath,
  checkProject,
  createReferenceChecker,
  evidenceChecker,
  fenceLegacyWriters,
  hasLegacyWriterFence,
  parseYaml,
  pendingLegacyRecovery,
  readLegacyRecordState,
  reconcileProject,
  resolvedEntry,
  scanInventory,
  validateEntry,
  validateLedger,
  validateReceipt,
  withProjectLock,
} from './project-status.mjs';
import {
  assertRetainedCommit,
  gitObjectId,
  readGitBlob,
  readGitEntries,
  resolveRetainedLocator,
} from './retained-evidence.mjs';

const PROJECT = 'project';
const ROADMAP = `${PROJECT}/roadmap.yaml`;
const LEDGER = `${PROJECT}/defect-ledger.yaml`;
const INDEX = `${PROJECT}/record-index.json`;
const RECEIPTS = 'defect-receipts';
const SOURCE = `${PROJECT}/record-source.json`;
const sourceName = z.enum(['legacy', 'candidate']);
const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/);
const archiveDirectory = z.string().refine((name) => {
  try {
    archiveIdentity(name);
    return true;
  } catch {
    return false;
  }
}, 'invalid archive directory');
const sha256 = z.string().regex(/^[a-f0-9]{64}$/);
const activationSchema = z.object({ legacy: sha256, candidate: sha256, index: sha256 }).strict();
const rollbackSchema = z
  .object({
    source: sha256,
    target: sha256,
    legacyLedger: sha256,
    legacyRecords: sha256,
    legacyResolutions: z.record(id, sha256),
  })
  .strict();
const selectorSchema = z
  .object({
    version: z.literal(1),
    source: sourceName,
    activation: activationSchema.nullable(),
    rollback: rollbackSchema.optional(),
  })
  .strict();
const revision = z.number().int().nonnegative();
const resolutionRequestSchema = z
  .object({
    id,
    expectRevision: revision,
    expectLedgerRevision: revision,
    operationId: id,
    reason: z.string().refine((value) => value.trim().length > 0, 'reason is required'),
  })
  .strict();
const resolutionSchema = z
  .object({
    version: z.literal(1),
    request: resolutionRequestSchema,
    outcome: z.object({ revision, entry: z.unknown() }).strict(),
  })
  .strict();
const intentSchema = z
  .object({
    version: z.literal(1),
    source: sourceName,
    request: resolutionRequestSchema,
    before: z.string().min(1),
    recordsFingerprint: sha256,
  })
  .strict();
const indexSchema = z
  .object({
    version: z.literal(1),
    baseline: gitObjectId,
    inventory: z
      .object({
        active: z.array(id),
        archives: z.array(archiveDirectory),
        archiveIds: z.record(archiveDirectory, id),
      })
      .strict(),
    receipts: z.array(z.object({ changeId: id, sha256, original: z.boolean() }).strict()),
    history: z.record(pathSchema, sha256),
    journal: z.unknown(),
  })
  .strict();

function bytes(root, path) {
  return readFileSync(safePath(root, path), 'utf8');
}
function optionalBytes(root, path) {
  const file = safePath(root, path);
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}
const json = (value) => JSON.stringify(value, null, 2) + '\n';
function atomicWrite(root, path, value, expected) {
  // A stopped writer can leave a private temporary file. A retry owns a new one.
  checkedAtomicWrite(root, path, value, expected, { freshTemporary: true });
}

function selector(root) {
  const raw = optionalBytes(root, SOURCE);
  if (raw === null) {
    if (
      hasLegacyWriterFence(root) ||
      [INDEX, ROADMAP, LEDGER].some((path) => existsSync(safePath(root, path)))
    )
      fail('RECORD_SOURCE', 'record source selector is missing from the prepared store');
    return { source: 'legacy', activation: null, raw };
  }
  let value;
  try {
    value = JSON.parse(raw);
  } catch {
    fail('RECORD_SOURCE', 'record source selector is corrupt');
  }
  const selected = check(selectorSchema, value, 'record source selector');
  if (
    (selected.source === 'candidate') !== Boolean(selected.activation) ||
    (selected.source === 'legacy' && selected.rollback)
  )
    fail('RECORD_SOURCE', 'selector does not match its activation state');
  if (selected.source === 'candidate' && digest(bytes(root, INDEX)) !== selected.activation.index)
    fail('EVIDENCE', 'selected compatibility index differs from the verified activation');
  return { ...selected, raw };
}
export function activeRecordSource(root) {
  return selector(root).source;
}

export function resolveRecordLocator(root, locator) {
  return resolveRetainedLocator(root, locator);
}

function isRetiredPath(path) {
  return path.startsWith('openspec/');
}

function referencePath(inventory, reference) {
  return reference.kind === 'change'
    ? `${changePath(inventory, reference.change_id)}/${reference.relative_path}`
    : reference.path;
}

function candidateReferences(root, index, selected) {
  const legacyReference = createReferenceChecker(root, index.inventory);
  const checked = new Set();
  return (reference) => {
    const key = canonical(reference);
    if (checked.has(key)) return;
    if (reference.kind === 'git' && reference.path === undefined) {
      legacyReference(reference);
    } else if (reference.kind === 'git') {
      resolveRecordLocator(root, reference);
    } else {
      const path = referencePath(index.inventory, reference);
      const historical =
        Object.hasOwn(index.history, path) && index.history[path] === reference.sha256;
      if (selected && isRetiredPath(path) && !historical)
        fail('EVIDENCE', `explicit Git evidence required for withdrawn path: ${path}`);
      if (!existsSync(safePath(root, path))) {
        if (!historical)
          fail('EVIDENCE', `missing working evidence without retained history: ${path}`);
        resolveRecordLocator(root, {
          kind: 'git',
          commit: index.baseline,
          path,
          sha256: reference.sha256,
        });
      } else if (
        reference.kind === 'change' &&
        index.receipts.some(
          ({ changeId, original }) => changeId === reference.change_id && !original,
        )
      ) {
        // A pending move can still have its files tracked under the original directory.
        legacyReference(reference);
      } else {
        resolveRecordLocator(root, { kind: 'repo', path, sha256: reference.sha256 });
      }
    }
    checked.add(key);
  };
}

function readCandidateState(root, options) {
  const indexBytes = bytes(root, INDEX);
  const index = check(indexSchema, JSON.parse(indexBytes), 'compatibility index');
  assertRetainedCommit(root, index.baseline);
  const roadmapBytes = bytes(root, ROADMAP);
  const ledgerBytes = bytes(root, LEDGER);
  const checkReference = candidateReferences(root, index, activeRecordSource(root) === 'candidate');
  const checkEvidence = evidenceChecker(root, index.inventory, checkReference);
  const project = {
    root,
    roadmap: parseYaml(roadmapBytes, ROADMAP),
    ledger: parseYaml(ledgerBytes, LEDGER),
    roadmapBytes,
    ledgerBytes,
    inventory: index.inventory,
    checkReference,
    ledgerPath: LEDGER,
    roadmapPath: ROADMAP,
    indexBytes,
  };
  const receipts = index.receipts.map(({ changeId, sha256, original }) => {
    const portablePath = `${PROJECT}/${RECEIPTS}/${changeId}.yaml`;
    const originalPath = `${changePath(index.inventory, changeId)}/defect-resolution.yaml`;
    const receiptBytes = bytes(root, portablePath);
    if (digest(receiptBytes) !== sha256)
      fail('EVIDENCE', `receipt digest mismatch: ${portablePath}`);
    if (original)
      resolveRecordLocator(root, {
        kind: 'git',
        commit: index.baseline,
        path: originalPath,
        sha256,
      });
    const receipt = validateReceipt(parseYaml(receiptBytes, portablePath), checkEvidence);
    if (original !== (receipt.state === 'finalized' && index.journal?.change_id !== changeId))
      fail('EVIDENCE', `receipt historical provenance mismatch: ${portablePath}`);
    for (const reference of receipt.retained_evidence ?? []) checkReference(reference);
    const archived = index.inventory.archives.some(
      (name) => archiveChangeId(index.inventory, name) === changeId,
    );
    if (archived) {
      const prefix = `openspec/changes/${changeId}/`;
      for (const [path, sha256] of Object.entries(receipt.preimages.files)) {
        if (path.startsWith(prefix))
          checkReference({
            kind: 'change',
            change_id: changeId,
            relative_path: path.slice(prefix.length),
            sha256,
          });
      }
    }
    if (archived && (receipt.state === 'prepared' || index.journal?.change_id === changeId)) {
      for (const [path, sha256] of Object.entries(receipt.spec_sync?.targets ?? {})) {
        if (sha256 === null) {
          if (existsSync(safePath(root, path)))
            fail('SPEC_SYNC', `retired spec still exists: ${path}`);
        } else {
          checkReference({ kind: 'repo', path, sha256 });
        }
      }
    }
    return { path: originalPath, bytes: receiptBytes, receipt };
  });
  const journal = index.journal;
  return attachResolutions(root, 'candidate', { project, receipts, journal, index }, options);
}

function checkedState(state) {
  const { project, reconciliation } = state;
  const diagnostics = reconciliation.diagnostics.filter(
    (text) => !text.startsWith('pending finalization:'),
  );
  if (diagnostics.length) fail('RECONCILE', diagnostics.join('; '));
  checkProject(project, { pending: reconciliation.pending.length > 0 });
  return state;
}

export function readRecordState(root, source, options = {}) {
  if (source !== 'legacy' && source !== 'candidate')
    fail('RECORD_SOURCE', `unknown record source: ${source}`);
  const state =
    source === 'legacy' ? readLegacyRecordState(root, options) : readCandidateState(root, options);
  return options.unchecked ? state : checkedState(state);
}

function snapshot({ project, receipts, journal, reconciliation, resolutions }) {
  return {
    roadmap: project.roadmap,
    ledger: project.ledger,
    inventory: project.inventory,
    receipts,
    pending: reconciliation.pending,
    resolved: reconciliation.resolved,
    journal,
    resolutions,
  };
}
export function readRecordSnapshot(root, source) {
  return snapshot(readRecordState(root, source));
}

export function compareRecordSnapshots(before, after) {
  const differences = [];
  function compare(left, right, field) {
    if (Object.is(left, right)) return;
    if (Array.isArray(left) && Array.isArray(right)) {
      if (left.length !== right.length)
        differences.push(`${field}.length: ${left.length} -> ${right.length}`);
      for (let i = 0; i < Math.min(left.length, right.length); i++)
        compare(left[i], right[i], `${field}[${i}]`);
      return;
    }
    if (
      left &&
      right &&
      typeof left === 'object' &&
      typeof right === 'object' &&
      !Array.isArray(left) &&
      !Array.isArray(right)
    ) {
      for (const key of new Set([...Object.keys(left), ...Object.keys(right)]))
        compare(left[key], right[key], field ? `${field}.${key}` : key);
      return;
    }
    const describe = (value) =>
      typeof value === 'string' && value.length > 200
        ? `sha256:${digest(value)}`
        : JSON.stringify(value);
    differences.push(`${field}: ${describe(left)} -> ${describe(right)}`);
  }
  compare(before, after, '');
  return differences;
}

function referencedFiles({ project, receipts, resolutions }) {
  const result = new Map();
  function add(path, sha256) {
    const prior = result.get(path);
    if (prior !== undefined && prior !== sha256)
      fail('EVIDENCE', `conflicting evidence digests: ${path}`);
    result.set(path, sha256);
  }
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (
      typeof value.sha256 === 'string' &&
      ((value.kind === 'repo' && typeof value.path === 'string') ||
        (value.kind === 'change' && typeof value.relative_path === 'string'))
    )
      add(referencePath(project.inventory, value), value.sha256);
    for (const child of Object.values(value)) visit(child);
  }
  visit(project.roadmap);
  visit(project.ledger);
  visit(resolutions.map(({ receipt }) => receipt));
  for (const { receipt } of receipts) {
    visit(receipt);
    const originalPrefix = `openspec/changes/${receipt.change_id}/`;
    const path = changePath(project.inventory, receipt.change_id);
    for (const [original, expected] of Object.entries(receipt.preimages.files))
      if (original.startsWith(originalPrefix))
        add(`${path}/${original.slice(originalPrefix.length)}`, expected);
  }
  return result;
}

function captureHistory(root, commit, references) {
  const entries = references.size ? readGitEntries(root, commit, [...references.keys()]) : [];
  const history = new Map();
  for (const entry of entries) {
    if (entry.type !== 'blob') continue;
    const expected = references.get(entry.path);
    if (expected && digest(readGitBlob(root, commit, entry.path, entry)) === expected)
      history.set(entry.path, expected);
  }
  return Object.fromEntries(history);
}

function requireRetiredProof(references, history) {
  for (const [path, sha256] of references)
    if (isRetiredPath(path) && (!Object.hasOwn(history, path) || history[path] !== sha256))
      fail('EVIDENCE', `immutable retained evidence is unavailable for retired path: ${path}`);
}

function verifyActivationEvidence(root, current, target) {
  const references = referencedFiles(current);
  const { baseline, history } = target.index;
  requireRetiredProof(references, history);
  for (const [path, sha256] of Object.entries(history)) {
    if (references.get(path) !== sha256)
      fail('EVIDENCE', `retained history does not match the legacy references: ${path}`);
    resolveRecordLocator(root, { kind: 'git', commit: baseline, path, sha256 });
  }
}

function buildRecordCandidate(root, commit) {
  assertRetainedCommit(root, commit);
  const state = readRecordState(root, 'legacy');
  const target = safePath(root, PROJECT);
  if (existsSync(target)) fail('CONFLICT', 'portable project directory already exists');
  const references = referencedFiles(state);
  const history = captureHistory(root, commit, references);
  if (!state.reconciliation.pending.length) requireRetiredProof(references, history);
  const temporary = mkdtempSync(join(root, '.project-records-'));
  try {
    mkdirSync(join(temporary, RECEIPTS));
    const { project, receipts, journal, resolutions } = state;
    writeFileSync(join(temporary, 'roadmap.yaml'), project.roadmapBytes);
    writeFileSync(join(temporary, 'defect-ledger.yaml'), project.ledgerBytes);
    const index = {
      version: 1,
      baseline: commit,
      inventory: project.inventory,
      receipts: [],
      history,
      journal,
    };
    for (const receipt of receipts) {
      const changeId = receipt.receipt.change_id;
      writeFileSync(join(temporary, RECEIPTS, `${changeId}.yaml`), receipt.bytes);
      const sha256 = digest(receipt.bytes);
      const original = receipt.receipt.state === 'finalized' && journal?.change_id !== changeId;
      if (original) resolveRecordLocator(root, { kind: 'git', commit, path: receipt.path, sha256 });
      index.receipts.push({ changeId, sha256, original });
    }
    if (resolutions.length) {
      const dir = join(temporary, RECEIPTS, 'operations');
      mkdirSync(dir);
      for (const { bytes, receipt } of resolutions)
        writeFileSync(join(dir, operationFile(receipt.request.operationId)), bytes);
    }
    writeFileSync(join(temporary, 'record-index.json'), JSON.stringify(index, null, 2) + '\n');
    writeFileSync(
      join(temporary, 'record-source.json'),
      json({ version: 1, source: 'legacy', activation: null }),
    );
    renameSync(temporary, target);
  } finally {
    if (existsSync(temporary)) rmSync(temporary, { recursive: true });
  }
}
export function prepareRecordCandidate(root, commit) {
  return withProjectLock(root, () => buildRecordCandidate(root, commit));
}

function operationDir(source) {
  return source === 'legacy' ? 'openspec/defect-resolutions' : `${PROJECT}/${RECEIPTS}/operations`;
}
function operationFile(operationId) {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz234567';
  let encoded = '';
  let buffer = 0;
  let bits = 0;
  // Lowercase base32 preserves distinct ASCII IDs on case-folding filesystems.
  for (const byte of Buffer.from(check(id, operationId, 'operation ID'))) {
    buffer = (buffer << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      bits -= 5;
      encoded += alphabet[(buffer >>> bits) & 31];
    }
  }
  if (bits) encoded += alphabet[(buffer << (5 - bits)) & 31];
  return `op-${encoded}.json`;
}
function resolutionIndex(resolutions, excluding) {
  return Object.fromEntries(
    resolutions
      .filter(({ receipt }) => receipt.request.operationId !== excluding)
      .map(({ receipt, bytes }) => [receipt.request.operationId, digest(bytes)]),
  );
}
function assertResolutionIndex(ledger, index) {
  const expected = Object.keys(index).length ? digest(canonical(index)) : undefined;
  if (ledger.resolution_index_sha256 !== expected)
    fail('RECEIPT', 'resolution receipt index mismatch');
}

export function attachResolutions(
  root,
  source,
  state,
  { repair = false, partialIndex = false } = {},
) {
  const dir = operationDir(source);
  const pending = optionalBytes(root, `${dir}/pending.json`);
  if (pending !== null && !repair) {
    const intent = check(intentSchema, JSON.parse(pending), 'resolution intent');
    fail(
      'RECOVERY',
      `pending resolution ${intent.request.operationId}; use reconcile --repair --operation-id`,
    );
  }
  const { project, receipts, journal } = state;
  const checkEvidence = evidenceChecker(root, project.inventory, project.checkReference);
  const resolutions = existsSync(safePath(root, dir))
    ? readdirSync(safePath(root, dir))
        .filter((name) => /^op-.*\.json$/.test(name))
        .sort()
        .map((name) => {
          const content = bytes(root, `${dir}/${name}`);
          const receipt = check(resolutionSchema, JSON.parse(content), 'resolution receipt');
          const { request, outcome } = receipt;
          const entry = validateEntry(outcome.entry, { resolved: true, checkEvidence });
          if (
            name !== operationFile(request.operationId) ||
            request.id !== entry.id ||
            outcome.revision !== request.expectLedgerRevision + 1 ||
            entry.revision !== request.expectRevision + 1 ||
            entry.history.at(-1).reason !== request.reason.trim() ||
            outcome.revision > project.ledger.revision ||
            !project.roadmap.entries.some((row) => row.id === entry.fixing_change)
          )
            fail('RECEIPT', `resolution receipt conflict: ${name}`);
          return { bytes: content, receipt };
        })
    : [];
  if (!repair && !partialIndex) assertResolutionIndex(project.ledger, resolutionIndex(resolutions));
  return {
    ...state,
    resolutions,
    reconciliation: reconcileProject(project, receipts, journal, resolutions),
  };
}

function recordDescriptors({ project, receipts, journal }) {
  return {
    roadmap: digest(project.roadmapBytes),
    index: project.indexBytes ? digest(project.indexBytes) : null,
    inventory: project.inventory,
    archiveReceipts: receipts.map((receipt) => [receipt.path, digest(receipt.bytes)]),
    journal,
  };
}
function recordsFingerprint(state, operationId) {
  return digest(
    canonical({
      ...recordDescriptors(state),
      resolutions: resolutionIndex(state.resolutions, operationId),
    }),
  );
}
function sourceFingerprint(state) {
  return digest(
    canonical({ records: recordsFingerprint(state), ledger: digest(state.project.ledgerBytes) }),
  );
}
export function fingerprintRecordSource(root, source) {
  return sourceFingerprint(readRecordState(root, source));
}

export function switchRecordSource(root, { from, to, expectedSource, expectedTarget, onStep }) {
  check(sourceName, from, 'current record source');
  check(sourceName, to, 'target record source');
  check(sha256, expectedSource, 'expected source fingerprint');
  check(sha256, expectedTarget, 'expected target fingerprint');
  if (from === to) fail('RECORD_SOURCE', 'source and target must differ');
  return withProjectLock(root, () => {
    const selected = selector(root);
    if (selected.rollback) fail('RECOVERY', 'record reconciliation pending');
    if (selected.source !== from) fail('CONFLICT', 'selected source changed');
    const current = readRecordState(root, from);
    if (from === 'legacy' && current.reconciliation.pending.length)
      fail(
        'RECOVERY',
        `legacy archive must finalize before activation. ${pendingLegacyRecovery(current)}`,
      );
    const target = readRecordState(root, to);
    const sourceHash = sourceFingerprint(current);
    const targetHash = sourceFingerprint(target);
    if (
      from === 'candidate' &&
      (sourceHash !== selected.activation?.candidate || targetHash !== selected.activation?.legacy)
    )
      fail(
        'CONFLICT',
        'stale rollback refused; retain the selected records and reconcile before retrying',
      );
    if (sourceHash !== expectedSource) fail('CONFLICT', 'source records changed');
    if (targetHash !== expectedTarget) fail('CONFLICT', 'target records changed');
    const differences = compareRecordSnapshots(snapshot(current), snapshot(target));
    if (differences.length) fail('PARITY', differences.join('\n'));
    if (to === 'candidate') verifyActivationEvidence(root, current, target);
    onStep?.('before-selection');
    if (
      fingerprintRecordSource(root, from) !== sourceHash ||
      fingerprintRecordSource(root, to) !== targetHash
    )
      fail('CONFLICT', 'source or target records changed before selection');
    if (to === 'candidate') {
      fenceLegacyWriters(root);
      onStep?.('legacy-writers-fenced');
    }
    writeSelector(root, selected.raw, {
      source: to,
      activation:
        to === 'candidate'
          ? { legacy: sourceHash, candidate: targetHash, index: digest(target.project.indexBytes) }
          : null,
    });
    onStep?.('after-selection');
    return { source: to };
  });
}

function writeSelector(root, before, after) {
  atomicWrite(
    root,
    SOURCE,
    json({ version: 1, ...after }),
    before === null ? null : digest(before),
  );
}

function preflightReconciliation(legacy, candidate) {
  const project = { ...legacy.project, ledger: candidate.project.ledger };
  checkProject(project);
  const checkEvidence = evidenceChecker(project.root, project.inventory);
  for (const { receipt } of candidate.resolutions)
    validateEntry(receipt.outcome.entry, { resolved: true, checkEvidence });
  const reconciliation = reconcileProject(
    project,
    legacy.receipts,
    legacy.journal,
    candidate.resolutions,
  );
  if (!reconciliation.ok) fail('RECONCILE', reconciliation.diagnostics.join('; '));
}

export function reconcileRecordSource(root, { expectedSource, expectedTarget, onStep }) {
  check(sha256, expectedSource, 'expected source fingerprint');
  check(sha256, expectedTarget, 'expected target fingerprint');
  return withProjectLock(root, () => {
    let selected = selector(root);
    if (selected.source !== 'candidate' || expectedTarget !== selected.activation?.legacy)
      fail(
        'CONFLICT',
        'reconciliation requires the selected candidate and original legacy identity',
      );
    const candidate = readRecordState(root, 'candidate');
    const legacy = readRecordState(root, 'legacy', {
      partialIndex: Boolean(selected.rollback),
      unchecked: true,
    });
    if (sourceFingerprint(candidate) !== expectedSource)
      fail('CONFLICT', 'candidate records changed');
    if (candidate.reconciliation.pending.length || legacy.reconciliation.pending.length)
      fail('RECOVERY', 'finish pending archive recovery before reconciling record sources');
    const legacyRecords = digest(canonical(recordDescriptors(legacy)));
    const legacyLedger = digest(legacy.project.ledgerBytes);
    const legacyResolutions = resolutionIndex(legacy.resolutions);
    const candidateResolutions = resolutionIndex(candidate.resolutions);
    preflightReconciliation(legacy, candidate);
    if (!selected.rollback) {
      if (sourceFingerprint(legacy) !== expectedTarget)
        fail('CONFLICT', 'legacy records changed after activation');
      const parts = ({ project, receipts, journal }) => ({
        roadmap: project.roadmap,
        inventory: project.inventory,
        receipts,
        journal,
      });
      const differences = compareRecordSnapshots(parts(legacy), parts(candidate));
      if (differences.length) fail('PARITY', differences.join('\n'));
      for (const [id, sha] of Object.entries(legacyResolutions))
        if (candidateResolutions[id] !== sha) fail('CONFLICT', `terminal receipt changed: ${id}`);
      if (candidate.project.ledger.revision < legacy.project.ledger.revision)
        fail('REVISION', 'candidate ledger predates the legacy ledger');
      writeSelector(root, selected.raw, {
        source: 'candidate',
        activation: selected.activation,
        rollback: {
          source: expectedSource,
          target: expectedTarget,
          legacyLedger,
          legacyRecords,
          legacyResolutions,
        },
      });
      selected = selector(root);
      onStep?.('reconciliation-intent-written');
    }
    const intent = selected.rollback;
    if (
      intent.source !== expectedSource ||
      intent.target !== expectedTarget ||
      intent.legacyRecords !== legacyRecords
    )
      fail('CONFLICT', 'record reconciliation intent conflicts with the requested sources');
    if (
      legacyLedger !== intent.legacyLedger &&
      legacy.project.ledgerBytes !== candidate.project.ledgerBytes
    )
      fail('CONFLICT', 'legacy ledger no longer matches an allowed reconciliation preimage');
    for (const [id, sha] of Object.entries(intent.legacyResolutions))
      if (legacyResolutions[id] !== sha || candidateResolutions[id] !== sha)
        fail('CONFLICT', `legacy terminal receipt changed: ${id}`);
    for (const [id, sha] of Object.entries(legacyResolutions))
      if (candidateResolutions[id] !== sha)
        fail('CONFLICT', `unexpected legacy terminal receipt: ${id}`);
    if (legacy.project.ledgerBytes !== candidate.project.ledgerBytes) {
      atomicWrite(
        root,
        legacy.project.ledgerPath,
        candidate.project.ledgerBytes,
        intent.legacyLedger,
      );
      onStep?.('reconciliation-ledger-written');
    }
    const dir = operationDir('legacy');
    if (candidate.resolutions.length) mkdirSync(safePath(root, dir), { recursive: true });
    for (const { bytes, receipt } of candidate.resolutions) {
      const id = receipt.request.operationId;
      if (!Object.hasOwn(legacyResolutions, id)) {
        atomicWrite(root, `${dir}/${operationFile(id)}`, bytes, null);
        onStep?.('reconciliation-receipt-written');
      }
    }
    const finalLegacy = readRecordSnapshot(root, 'legacy');
    const finalCandidate = readRecordState(root, 'candidate');
    const differences = compareRecordSnapshots(finalLegacy, snapshot(finalCandidate));
    if (differences.length || sourceFingerprint(finalCandidate) !== expectedSource)
      fail('PARITY', differences.join('\n') || 'candidate changed during reconciliation');
    writeSelector(root, selected.raw, { source: 'legacy', activation: null });
    onStep?.('reconciliation-selected');
    return { source: 'legacy' };
  });
}

export function assertRecordWriteUnchanged(root, source, project) {
  const selected = selector(root);
  if (selected.rollback) fail('RECOVERY', 'record reconciliation pending');
  if (selected.source !== source) fail('CONFLICT', 'selected record source changed');
  if (bytes(root, project.roadmapPath) !== project.roadmapBytes)
    fail('CONFLICT', 'roadmap or change inventory changed');
  const matchesInventory =
    source === 'legacy'
      ? canonical(scanInventory(root)) === canonical(project.inventory)
      : bytes(root, INDEX) === project.indexBytes;
  if (!matchesInventory) fail('CONFLICT', 'roadmap or change inventory changed');
}

function resolutionPlan({ project, resolutions }, before, request) {
  const checkEvidence = evidenceChecker(project.root, project.inventory, project.checkReference);
  const ledger = parseYaml(before, project.ledgerPath);
  const prior = resolutionIndex(resolutions, request.operationId);
  assertResolutionIndex(ledger, prior);
  validateLedger(ledger, project.roadmap, project.inventory, { checkEvidence });
  if (ledger.revision !== request.expectLedgerRevision)
    fail('REVISION', `stale ledger revision; actual ${ledger.revision}`);
  const current = ledger.entries.find((entry) => entry.id === request.id);
  if (!current) fail('REFERENCE', `active defect missing: ${request.id}`);
  if (current.revision !== request.expectRevision)
    fail('REVISION', `stale revision for ${request.id}; actual ${current.revision}`);
  if (current.status !== 'verified')
    fail('STATUS', `${request.id}: resolution requires verified status`);
  const entry = resolvedEntry(current, request.reason.trim());
  validateEntry(entry, { resolved: true, checkEvidence });
  const receipt = { version: 1, request, outcome: { revision: ledger.revision + 1, entry } };
  const next = {
    ...ledger,
    revision: receipt.outcome.revision,
    resolution_index_sha256: digest(
      canonical({ ...prior, [request.operationId]: digest(json(receipt)) }),
    ),
    entries: ledger.entries.filter((item) => item.id !== request.id),
  };
  return { receipt, after: stringify(next, { aliasDuplicateObjects: false }) };
}

function finishResolution(root, source, state, intent, intentBytes, hooks) {
  const { project } = state;
  const { request, before } = intent;
  if (
    intent.source !== source ||
    recordsFingerprint(state, request.operationId) !== intent.recordsFingerprint
  )
    fail('CONFLICT', 'resolution intent source or record preimage changed');
  assertRecordWriteUnchanged(root, source, project);
  const { receipt, after } = resolutionPlan(state, before, request);
  const terminal = json(receipt);
  const dir = operationDir(source);
  const receiptPath = `${dir}/${operationFile(request.operationId)}`;
  const intentPath = `${dir}/pending.json`;
  const stored = optionalBytes(root, receiptPath);
  if (stored !== null && (stored !== terminal || project.ledgerBytes !== after))
    fail('CONFLICT', 'resolution receipt conflicts with the accepted ledger');
  if (project.ledgerBytes === before) {
    atomicWrite(root, project.ledgerPath, after, digest(before));
    hooks?.onStep?.('resolution-ledger-written');
  } else if (project.ledgerBytes !== after) {
    fail('CONFLICT', 'resolution ledger preimage changed');
  }
  if (stored === null) {
    atomicWrite(root, receiptPath, terminal, null);
    hooks?.onStep?.('resolution-receipt-written');
  }
  const final = readRecordState(root, source, { repair: true });
  assertResolutionIndex(final.project.ledger, resolutionIndex(final.resolutions));
  if (!final.reconciliation.ok || bytes(root, intentPath) !== intentBytes)
    fail('CONFLICT', 'resolution readback disagrees with durable intent');
  unlinkSync(safePath(root, intentPath));
  return receipt.outcome;
}

function recoverResolution(root, source, operationId, request, hooks) {
  if (selector(root).rollback) fail('RECOVERY', 'record reconciliation pending');
  const dir = operationDir(source);
  const intentBytes = optionalBytes(root, `${dir}/pending.json`);
  if (intentBytes !== null) {
    const intent = check(intentSchema, JSON.parse(intentBytes), 'resolution intent');
    if (intent.request.operationId !== operationId)
      fail('RECOVERY', `pending resolution ${intent.request.operationId}`);
    if (request && canonical(intent.request) !== canonical(request))
      fail('CONFLICT', 'operation ID request conflict');
    const state = readRecordState(root, source, { repair: true });
    return finishResolution(root, source, state, intent, intentBytes, hooks);
  }
  const state = readRecordState(root, source);
  const existing = state.resolutions.find(
    ({ receipt }) => receipt.request.operationId === operationId,
  );
  if (existing) {
    if (request && canonical(existing.receipt.request) !== canonical(request))
      fail('CONFLICT', 'operation ID request conflict');
    return existing.receipt.outcome;
  }
  if (!request) fail('REFERENCE', `missing resolution operation ${operationId}`);
  if (!state.reconciliation.ok) fail('RECONCILE', state.reconciliation.diagnostics.join('; '));
  const before = state.project.ledgerBytes;
  resolutionPlan(state, before, request);
  if (optionalBytes(root, `${dir}/${operationFile(operationId)}`) !== null)
    fail('CONFLICT', 'resolution receipt path is already occupied');
  const intent = {
    version: 1,
    source,
    request,
    before,
    recordsFingerprint: recordsFingerprint(state),
  };
  const prepared = json(intent);
  mkdirSync(safePath(root, dir), { recursive: true });
  atomicWrite(root, `${dir}/pending.json`, prepared, null);
  hooks?.onStep?.('resolution-intent-written');
  return finishResolution(root, source, state, intent, prepared, hooks);
}

export function resolveDefect(root, value, hooks) {
  const request = check(resolutionRequestSchema, value, 'resolution request');
  return withProjectLock(root, () =>
    recoverResolution(root, activeRecordSource(root), request.operationId, request, hooks),
  );
}
export function repairRecordResolution(root, operationId, hooks) {
  check(id, operationId, 'operation ID');
  return withProjectLock(root, () =>
    recoverResolution(root, activeRecordSource(root), operationId, null, hooks),
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try {
    const args = process.argv.slice(2);
    if (args.join(' ') !== 'compare --legacy --candidate')
      fail('CLI', 'usage: node scripts/project-records.mjs compare --legacy --candidate');
    const root = process.cwd();
    const differences = compareRecordSnapshots(
      readRecordSnapshot(root, 'legacy'),
      readRecordSnapshot(root, 'candidate'),
    );
    if (differences.length) fail('PARITY', differences.join('\n'));
    process.stdout.write('Legacy and portable project records match.\n');
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
