import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { STARTER_HOLD_SHAPES } from '../../src/content/scene/starterHoldStages.js';

const REPO_ROOT = resolve(import.meta.dirname, '../..');

function sourceFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory)) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) {
      files.push(...sourceFiles(path));
    } else if (path.endsWith('.ts')) {
      files.push(path);
    }
  }
  return files;
}

describe('shape library boundary', () => {
  it('keeps every proving-slice shape id out of application source, raw text included', () => {
    const shapeIds = Object.keys(STARTER_HOLD_SHAPES);
    expect(shapeIds.length).toBeGreaterThan(0);
    for (const path of sourceFiles(join(REPO_ROOT, 'src/application'))) {
      const raw = readFileSync(path, 'utf8');
      for (const shapeId of shapeIds) {
        expect(raw.includes(shapeId), `${path} contains shape id '${shapeId}'`).toBe(false);
      }
    }
  });
});
