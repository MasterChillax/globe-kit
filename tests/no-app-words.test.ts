import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'vitest';

/** This repository is public. What an app calls a ring, and why, is the app's to say. */
const ROOT = join(import.meta.dirname, '..');
const APP_WORDS = ['납품', '입찰', '유력', '수주', '공급사', '고객', '보유 종목', '영업 대상'];
const files = (dir: string): string[] => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : [join(dir, f.name)]));

test('no word of an app stands in the kit', () => {
  const read = [...files('src'), ...files('scripts'), ...files('tests'), ...files('registry'), 'README.md'].filter((file) => !file.endsWith('no-app-words.test.ts'));
  expect(read.length).toBeGreaterThan(30);
  const found = read.flatMap((file) => { const text = readFileSync(join(ROOT, file), 'utf8'); return APP_WORDS.filter((word) => text.includes(word)).map((word) => `${file}: ${word}`); });
  expect(found).toEqual([]);
});
