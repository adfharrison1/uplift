import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '../..');
const CONTRACT = 'src/interfaces/composition/agentPlaytestContract.ts';
const BROWSER_MAIN = 'src/interfaces/composition/browserMain.ts';
const VITE_ENV = 'src/interfaces/vite-env.d.ts';
const GLOBAL_NAME = '__UPLIFT_AGENT_PLAYTEST__';
const DEV_BLOCK = 'if (import.meta.env.DEV) {';

type Sources = ReadonlyMap<string, string>;

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) files.push(...sourceFiles(path));
    else if (path.endsWith('.ts')) files.push(path);
  }
  return files;
}

function readSources(): Sources {
  return new Map(
    sourceFiles(join(root, 'src')).map((path) => [
      relative(root, path).split('\\').join('/'),
      readFileSync(path, 'utf8'),
    ]),
  );
}

/** Only the contract module may name the global. */
function globalIssues(sources: Sources): string[] {
  return [...sources]
    .filter(([path, text]) => path !== CONTRACT && text.includes(GLOBAL_NAME))
    .map(([path]) => `${path}: names ${GLOBAL_NAME}`);
}

/** Ranges of every `if (import.meta.env.DEV) { ... }` body, by matching braces from its start. */
function devBlocks(text: string): Array<readonly [number, number]> {
  const blocks: Array<readonly [number, number]> = [];
  let from = text.indexOf(DEV_BLOCK);
  while (from >= 0) {
    const open = from + DEV_BLOCK.length;
    let depth = 1;
    let index = open;
    while (index < text.length && depth > 0) {
      const char = text[index];
      if (char === '{') depth += 1;
      else if (char === '}') depth -= 1;
      index += 1;
    }
    blocks.push([open, index - 1]);
    from = text.indexOf(DEV_BLOCK, index);
  }
  return blocks;
}

/**
 * The module's only import is one dynamic `import()` inside a DEV block in browserMain.
 * A text heuristic: braces inside strings or comments are not special-cased.
 */
function importIssues(sources: Sources): string[] {
  const issues: string[] = [];
  let dynamicImports = 0;
  for (const [path, text] of sources) {
    if (path === CONTRACT) continue;
    const staticPattern =
      /\b(?:import|export)\b[^;'"`]*?\bfrom\s*['"`][^'"`]*agentPlaytestContract(?:\.js)?['"`]/g;
    const sideEffectPattern = /\bimport\s*['"`][^'"`]*agentPlaytestContract(?:\.js)?['"`]/g;
    const typeQueryPattern = /\btypeof\s+import\s*\(\s*['"`][^'"`]*agentPlaytestContract/g;
    for (const match of [
      ...text.matchAll(staticPattern),
      ...text.matchAll(sideEffectPattern),
      ...text.matchAll(typeQueryPattern),
    ]) {
      issues.push(`${path}: static import ${match[0].replace(/\s+/g, ' ')}`);
    }
    const blocks = devBlocks(text);
    // Any `import(` whose argument mentions the module, whatever its quoting or chaining.
    for (const match of text.matchAll(/\bimport\s*\(([^)]*)\)/g)) {
      if (!(match[1] ?? '').includes('agentPlaytestContract')) continue;
      if (text.slice(Math.max(0, match.index - 8), match.index).includes('typeof')) continue;
      dynamicImports += 1;
      const inside = blocks.some(([open, close]) => match.index > open && match.index < close);
      if (path !== BROWSER_MAIN || !inside) {
        issues.push(`${path}: dynamic import outside the browserMain DEV block`);
      }
    }
  }
  if (dynamicImports !== 1) issues.push(`expected one dynamic import, found ${dynamicImports}`);
  return issues;
}

/**
 * No top-level statement in the contract module may touch `globalThis`. A line-and-brace
 * heuristic: it errs towards flagging, for example a one-line arrow at the top level.
 */
function topLevelIssues(contract: string): string[] {
  const issues: string[] = [];
  let depth = 0;
  for (const [index, line] of contract.split('\n').entries()) {
    const trimmed = line.trim();
    const isComment =
      trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
    if (depth === 0 && !isComment && /\b(?:globalThis|window|self)\b/.test(line)) {
      issues.push(`${CONTRACT}:${index + 1}: top-level global access`);
    }
    if (!isComment) {
      for (const char of line) depth += char === '{' ? 1 : char === '}' ? -1 : 0;
    }
  }
  return issues;
}

/** The Vite typing declares `ImportMeta.env.DEV` and nothing else. */
function envIssues(env: string): string[] {
  const code = env.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const names = [...code.matchAll(/\b(?:readonly\s+)?([A-Za-z_$][\w$]*)\s*\??:/g)].map(
    (match) => match[1],
  );
  const interfaces = [...code.matchAll(/\binterface\s+([A-Za-z_$][\w$]*)/g)].map(
    (match) => match[1],
  );
  const issues: string[] = [];
  if (JSON.stringify(interfaces) !== JSON.stringify(['ImportMeta'])) {
    issues.push(`${VITE_ENV}: declares ${interfaces.join(', ')}`);
  }
  if (JSON.stringify(names) !== JSON.stringify(['env', 'DEV'])) {
    issues.push(`${VITE_ENV}: declares ${names.join(', ')}`);
  }
  if (/\/\/\/\s*<reference/.test(env) || /\b(?:import|export|declare\s+module)\b/.test(code)) {
    issues.push(`${VITE_ENV}: pulls in other declarations`);
  }
  return issues;
}

const DEV_IMPORT = `
export function boot(): void {
  ${DEV_BLOCK}
    load(() => import('./agentPlaytestContract.js'));
  }
}`;

describe('agent playtest contract boundary', () => {
  const sources = readSources();

  it('keeps the global name inside the contract module', () => {
    expect(globalIssues(sources)).toEqual([]);
    expect(
      globalIssues(
        new Map([
          ...sources,
          ['src/interfaces/hud/Leak.ts', `Object.assign(globalThis, { ${GLOBAL_NAME}: 1 });`],
        ]),
      ),
    ).toEqual([`src/interfaces/hud/Leak.ts: names ${GLOBAL_NAME}`]);
  });

  it('loads the module only through one dynamic import inside the browserMain DEV block', () => {
    expect(importIssues(sources)).toEqual([]);
    const withStatic = new Map([
      ...sources,
      [
        'src/interfaces/hud/Static.ts',
        "import { createAgentPlaytestContract } from '../composition/agentPlaytestContract.js';",
      ],
    ]);
    expect(importIssues(withStatic)).toEqual([
      expect.stringContaining('src/interfaces/hud/Static.ts: static import'),
    ]);
    const typeOnly = new Map([
      ...sources,
      [
        'src/interfaces/hud/Types.ts',
        "import type { Page } from '../composition/agentPlaytestContract.js';",
      ],
    ]);
    expect(importIssues(typeOnly)).toHaveLength(1);
    const outsideDev = new Map([
      ...sources,
      [BROWSER_MAIN, "export function boot(): void { void import('./agentPlaytestContract.js'); }"],
    ]);
    expect(importIssues(outsideDev)).toEqual([
      `${BROWSER_MAIN}: dynamic import outside the browserMain DEV block`,
    ]);
    expect(importIssues(new Map([[BROWSER_MAIN, DEV_IMPORT]]))).toEqual([]);
    for (const escaped of [
      DEV_IMPORT.replace(
        "    load(() => import('./agentPlaytestContract.js'));\n  }",
        "  }\n  load(() => import('./agentPlaytestContract.js'));",
      ),
      DEV_IMPORT.replace(
        "    load(() => import('./agentPlaytestContract.js'));\n  }",
        "    noop();\n  } else {\n    load(() => import('./agentPlaytestContract.js'));\n  }",
      ),
      DEV_IMPORT.replace(
        "    load(() => import('./agentPlaytestContract.js'));\n  }",
        "    noop();\n  }\n  later(() => { void import('./agentPlaytestContract.js'); });",
      ),
    ]) {
      expect(importIssues(new Map([[BROWSER_MAIN, escaped]]))).toEqual([
        `${BROWSER_MAIN}: dynamic import outside the browserMain DEV block`,
      ]);
    }
    const chained = DEV_IMPORT.replace(
      "load(() => import('./agentPlaytestContract.js'));",
      "void import('./agentPlaytestContract.js').then((m) => m.install());",
    );
    expect(importIssues(new Map([[BROWSER_MAIN, chained]]))).toEqual([]);
    const template = new Map([
      [BROWSER_MAIN, DEV_IMPORT],
      ['src/interfaces/hud/Late.ts', 'void import(`../composition/agentPlaytestContract.js`);'],
    ]);
    expect(importIssues(template)).toEqual([
      'src/interfaces/hud/Late.ts: dynamic import outside the browserMain DEV block',
      'expected one dynamic import, found 2',
    ]);
    const reexport = new Map([
      [BROWSER_MAIN, DEV_IMPORT],
      ['src/interfaces/index.ts', "export * from './composition/agentPlaytestContract.js';"],
      [
        'src/interfaces/hud/Multi.ts',
        "import {\n  createAgentPlaytestContract,\n} from '../composition/agentPlaytestContract.js';",
      ],
    ]);
    expect(importIssues(reexport)).toHaveLength(2);
  });

  it('touches no global at the contract module top level', () => {
    const contract = sources.get(CONTRACT) ?? '';
    expect(contract).not.toBe('');
    expect(topLevelIssues(contract)).toEqual([]);
    expect(
      topLevelIssues(`${contract}\ninstallAgentPlaytestContract(globalThis, ports);\n`),
    ).toHaveLength(1);
    expect(topLevelIssues('export function install(): void {\n  use(globalThis);\n}\n')).toEqual(
      [],
    );
  });

  it('declares only the DEV flag in the Vite env typing', () => {
    expect(envIssues(sources.get(VITE_ENV) ?? '')).toEqual([]);
    expect(
      envIssues(
        'interface ImportMeta { readonly env: { readonly DEV: boolean; readonly PROD: boolean } }',
      ),
    ).toHaveLength(1);
    expect(
      envIssues(
        '/// <reference types="vite/client" />\ninterface ImportMeta { readonly env: { readonly DEV: boolean } }',
      ),
    ).toHaveLength(1);
  });
});
