import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildChangeCounts, buildModuleMap, parseNameStatus, suggestRisks, suggestTests,
} from '../git-ref-digest.mjs';

test('rename and copy records retain both paths and group by destination', () => {
  const files = parseNameStatus([
    'R097\tsrc/old name.ts\tsrc/ui/new name.ts',
    'C100\tsrc/original.ts\ttools/build/copy.ts',
    'M\tsrc/ui/menu.ts',
    'A\tREADME.md',
    'D\tassets/old.png',
    '',
  ].join('\n'));

  assert.deepEqual(files.slice(0, 3), [
    { status: 'R097', previousPath: 'src/old name.ts', path: 'src/ui/new name.ts' },
    { status: 'C100', previousPath: 'src/original.ts', path: 'tools/build/copy.ts' },
    { status: 'M', previousPath: null, path: 'src/ui/menu.ts' },
  ]);
  assert.deepEqual(Object.fromEntries(buildChangeCounts(files)), {
    added: 1, modified: 1, deleted: 1, renamed: 1, copied: 1,
  });
  const modules = buildModuleMap(files);
  assert.deepEqual(modules[0], { key: 'src/ui', count: 2, files: [files[0], files[2]] });
  assert.ok(modules.some(({ key }) => key === 'tools/build'));
});

for (const [status, risk, suggestion] of [
  ['M\tpackage-lock.json', /Dependency or lockfile/, /Reinstall dependencies/],
  ['M\tvite.config.js', /Build or tooling/, /build or typecheck/],
  ['A\tsrc/ui/menu.test.ts', /Runtime behavior/, /targeted test file/],
  ['A\ttools/build/index.js', /Automation scripts/, /representative sample/],
  ['A\tpublic/logo.png', /Static assets/, /assets render/],
  ['D\told.dat', /Deletes and renames/],
  ['R100\tbefore.dat\tafter.dat', /Deletes and renames/],
  ['M\tREADME.md', /documentation-only/],
]) {
  test(`suggestions for ${status}`, () => {
    const files = parseNameStatus(status);
    assert.match(suggestRisks(files).join('\n'), risk);
    if (suggestion) assert.match(suggestTests(files).join('\n'), suggestion);
  });
}

test('copying does not warn about a deleted path', () => {
  const files = parseNameStatus('C100\tbefore.dat\tafter.dat');
  assert.deepEqual(suggestRisks(files), []);
});

test('the large change warning starts at 21 files', () => {
  const files = Array.from({ length: 21 }, (_, i) => ({ status: 'A', path: `file-${i}` }));
  assert.deepEqual(suggestRisks(files.slice(0, 20)), []);
  assert.match(suggestRisks(files).join('\n'), /Large change sets/);
});

test('an empty diff still suggests a whitespace check', () => {
  const files = parseNameStatus('');
  assert.deepEqual(files, []);
  assert.deepEqual(suggestRisks(files), []);
  assert.deepEqual(suggestTests(files), ['Run `git diff --check` to catch whitespace and patch formatting mistakes.']);
});
