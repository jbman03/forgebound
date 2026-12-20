import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function jsonFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...jsonFiles(p));
    else if (name.endsWith('.json')) out.push(p);
  }
  return out;
}

test('every data/*.json file parses', () => {
  for (const f of jsonFiles('data')) {
    assert.doesNotThrow(() => JSON.parse(readFileSync(f, 'utf8')), `bad JSON: ${f}`);
  }
});
