import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { z } from 'zod';
import { check, digest, fail, gitBytes, pathSchema, safePath } from './project-record-io.mjs';
import {
  assertRetainedCommit,
  gitObjectId,
  readGitBlob,
  readGitEntries,
  resolveRetainedLocator,
  retainedLocatorSchema,
} from './retained-evidence.mjs';

const INVENTORY = 'project/retained-knowledge.md';
const CAPS = 'openspec/specs';
const ARCHIVES = 'openspec/changes/archive';
const LEDGER = 'openspec/defect-ledger.yaml';
const SUPPLEMENTAL_PATHS = [
  'openspec/roadmap.yaml',
  LEDGER,
  'notes/inbox.md',
  'design/look-library.md',
  'reviews/2026-11-08-root-and-branch/register.md',
  'notes/explorations/2026-12-07-proving-stage-physicality-and-art-pipeline/README.md',
  'notes/explorations/2026-12-07-reference-library-findings/README.md',
];
const ROW = z
  .object({
    id: z.string().regex(/^(capability|archive)-[a-f0-9]{16}$/),
    object: gitObjectId,
    treatment: z.enum(['shipped', 'planned', 'owner-decision', 'historical', 'mixed']),
    destination: pathSchema,
    summary: z.string().trim().min(1),
  })
  .strict();
const SCHEMA = z
  .object({
    baseline: gitObjectId,
    sources: z.array(ROW),
    evidence: z.array(retainedLocatorSchema),
  })
  .strict();

export function readKnowledgeInventory(root) {
  const trackedDocs = gitBytes(root, ['ls-files', '-z', '--', 'docs/'])
    .toString('utf8')
    .split('\0')
    .filter(Boolean);
  if (trackedDocs.length) fail('KNOWLEDGE', `tracked paths under docs/: ${trackedDocs.join(', ')}`);
  const markdown = readFileSync(safePath(root, INVENTORY), 'utf8');
  const blocks = [...markdown.matchAll(/^```yaml\n([\s\S]*?)^```[ \t]*$/gm)];
  if (blocks.length !== 1) fail('INVALID', `expected one YAML inventory in ${INVENTORY}`);
  return parse(blocks[0][1]);
}

function baselineInventory(root, baseline) {
  assertRetainedCommit(root, baseline);
  const entries = readGitEntries(root, baseline, [CAPS, ARCHIVES, LEDGER], { recursive: true });
  const byPath = new Map(entries.map((entry) => [entry.path, entry]));
  const sources = new Map();
  for (const { path, type, object } of entries) {
    const parts = path.split('/');
    let kind;
    if (
      type === 'blob' &&
      path.startsWith(CAPS + '/') &&
      parts.length === 4 &&
      parts[3] === 'spec.md'
    )
      kind = 'capability';
    if (type === 'tree' && path.startsWith(ARCHIVES + '/') && parts.length === 4) kind = 'archive';
    if (kind) sources.set(`${kind}-${digest(path).slice(0, 16)}`, { kind, path, object });
  }
  if (new Set([...sources.values()].map(({ kind }) => kind)).size !== 2)
    fail('EVIDENCE', `baseline ${baseline} has no complete source inventory`);
  return { sources, byPath };
}

function visitReferences(value, visit) {
  if (!value || typeof value !== 'object') return;
  visit(value);
  for (const child of Object.values(value)) visitReferences(child, visit);
}

function checkBaselineEvidence(root, baseline, byPath) {
  const read = (path) => readGitBlob(root, baseline, path, byPath.get(path));
  const ledger = read(LEDGER);
  const digests = new Map([[LEDGER, digest(ledger)]]);
  const receipts = new Map();
  for (const { path, type } of byPath.values()) {
    if (type === 'tree' || path === LEDGER) continue;
    const bytes = read(path);
    digests.set(path, digest(bytes));
    if (!path.startsWith(ARCHIVES + '/') || !path.endsWith('/defect-resolution.yaml')) continue;
    const receipt = parse(bytes.toString('utf8'));
    const archive = path.slice(0, -'/defect-resolution.yaml'.length);
    if (receipts.has(receipt.change_id))
      fail('EVIDENCE', `duplicate archive identity: ${receipt.change_id}`);
    receipts.set(receipt.change_id, { archive, receipt });
  }

  for (const [changeId, { archive, receipt }] of receipts) {
    const prefix = `openspec/changes/${changeId}/`;
    // Only change-local preimages moved with the archive. Main specs can evolve.
    for (const [original, expected] of Object.entries(receipt.preimages.files)) {
      if (!original.startsWith(prefix)) continue;
      const path = `${archive}/${original.slice(prefix.length)}`;
      if (digests.get(path) !== expected)
        fail('EVIDENCE', `archive preimage mismatch: ${baseline}:${path}`);
    }
  }

  const checked = new Set();
  const documents = [
    parse(ledger.toString('utf8')),
    ...Array.from(receipts.values(), ({ receipt }) => receipt),
  ];
  for (const document of documents) {
    visitReferences(document, (reference) => {
      const { kind, commit, sha256 } = reference;
      if (kind === 'git' && typeof commit === 'string' && /^[a-f0-9]{7,64}$/.test(commit)) {
        if (checked.has(commit)) return;
        const oid = gitBytes(root, ['rev-parse', '--verify', `${commit}^{commit}`])
          .toString()
          .trim();
        assertRetainedCommit(root, oid, commit);
        checked.add(commit);
        return;
      }
      if (!['repo', 'change'].includes(kind) || typeof sha256 !== 'string') return;
      let path = reference.path;
      if (kind === 'change') {
        const archive = receipts.get(reference.change_id)?.archive;
        if (!archive) fail('EVIDENCE', `missing evidence archive: ${reference.change_id}`);
        path = `${archive}/${reference.relative_path}`;
      }
      const key = JSON.stringify([path, sha256]);
      if (checked.has(key)) return;
      if (digests.has(path)) {
        if (digests.get(path) !== sha256) fail('EVIDENCE', `digest mismatch: ${baseline}:${path}`);
      } else {
        resolveRetainedLocator(root, { kind: 'git', commit: baseline, path, sha256 });
      }
      checked.add(key);
    });
  }
}

function portableDestinations(root, rows) {
  const paths = [...new Set(rows.map(({ destination }) => destination))];
  if (paths.length === 0) return new Set();
  const tracked = gitBytes(root, ['ls-files', '--stage', '-z', '--', ...paths])
    .toString('utf8')
    .split('\0')
    .filter((line) => /^100(?:644|755) [a-f0-9]+ 0\t/.test(line))
    .map((line) => line.slice(line.indexOf('\t') + 1));
  const ignored = new Set(
    gitBytes(root, ['ls-files', '-ci', '--exclude-standard', '-z', '--', ...paths])
      .toString('utf8')
      .split('\0'),
  );
  return new Set(tracked.filter((path) => !ignored.has(path)));
}

export function checkRetainedKnowledge(root, value) {
  const diagnostics = [];
  const capture = (run) => {
    try {
      return run();
    } catch (error) {
      diagnostics.push(error.message);
    }
  };
  const inventory = capture(() => check(SCHEMA, value, 'knowledge inventory'));
  if (!inventory) return diagnostics;
  const baseline = capture(() => baselineInventory(root, inventory.baseline));
  if (!baseline) return diagnostics;
  const destinations = capture(() => portableDestinations(root, inventory.sources));
  if (!destinations) return diagnostics;

  const seen = new Set();
  for (const row of inventory.sources) {
    if (seen.has(row.id)) diagnostics.push(`duplicate source ID: ${row.id}`);
    seen.add(row.id);
    const source = baseline.sources.get(row.id);
    if (!source) diagnostics.push(`unknown source ID: ${row.id}`);
    else if (source.object !== row.object) diagnostics.push(`source object mismatch: ${row.id}`);
    capture(() => {
      if (!destinations.has(row.destination) || !statSync(safePath(root, row.destination)).isFile())
        diagnostics.push(`nonportable destination: ${row.destination}`);
    });
  }
  const supplemental = new Set(
    inventory.evidence
      .filter(({ kind, commit }) => kind === 'git' && commit === inventory.baseline)
      .map(({ path }) => path),
  );
  for (const path of SUPPLEMENTAL_PATHS) {
    if (!supplemental.has(path)) diagnostics.push(`missing supplemental locator: ${path}`);
  }
  for (const [id, { kind }] of baseline.sources) {
    if (!seen.has(id)) diagnostics.push(`missing ${kind} disposition: ${id}`);
  }
  for (const locator of inventory.evidence) capture(() => resolveRetainedLocator(root, locator));
  if (diagnostics.length === 0)
    capture(() => checkBaselineEvidence(root, inventory.baseline, baseline.byPath));
  return diagnostics;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (process.argv.length !== 3 || process.argv[2] !== '--check') {
    process.stderr.write('Usage: node scripts/check-retained-knowledge.mjs --check\n');
    process.exitCode = 1;
  } else {
    try {
      const root = process.cwd();
      const inventory = readKnowledgeInventory(root);
      const issues = checkRetainedKnowledge(root, inventory);
      if (issues.length) fail('KNOWLEDGE', issues.join('\n'));
      process.stdout.write(
        `Retained knowledge verified: ${inventory.sources.length} source dispositions and their evidence.\n`,
      );
    } catch (error) {
      process.stderr.write(`${error.message}\n`);
      process.exitCode = 1;
    }
  }
}
