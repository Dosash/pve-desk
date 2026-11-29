const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const asar = require('@electron/asar');
const { releaseMetadata } = require('../scripts/release-metadata.cjs');
const { checkArchive } = require('../scripts/check-package.cjs');

async function temporaryProject(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pve-desk-package-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  return dir;
}

test('release tag agrees with package and root lock entry and chooses file or generated notes', async t => {
  const dir = await temporaryProject(t);
  const actual = path.join(__dirname, '..');
  const version = require('../package.json').version;
  // The repository itself must also have a matching root lock entry.
  releaseMetadata(actual, 'refs/tags/v' + version);
  await fs.writeFile(path.join(dir, 'package.json'), JSON.stringify({ version: '2.0.0' }));
  const lock = path.join(dir, 'package-lock.json');
  await fs.writeFile(lock, JSON.stringify({ packages: { '': { version: '2.0.0' } } }));
  assert.equal(releaseMetadata(dir, 'refs/tags/v2.0.0'), '');
  await fs.mkdir(path.join(dir, 'releases'));
  await fs.writeFile(path.join(dir, 'releases/v2.0.0.md'), 'Release notes');
  assert.equal(releaseMetadata(dir, 'refs/tags/v2.0.0'), 'releases/v2.0.0.md');
  for (const ref of ['refs/tags/v1.0.0', 'refs/heads/v2.0.0'])
    assert.throws(() => releaseMetadata(dir, ref), /Expected refs\/tags\/v2\.0\.0/);
  await fs.writeFile(lock, JSON.stringify({ version: '2.0.0', packages: { '': { version: '1.9.0' } } }));
  assert.throws(() => releaseMetadata(dir, 'refs/tags/v2.0.0'), /Version mismatch.*1\.9\.0/);
});

for (const [entry, contents, missing] of [
  ['main.cjs', "require('./diagnostics.cjs');", 'app/diagnostics.cjs'],
  ['index.html', '<script src="renderer.js"></script>', 'app/renderer.js'],
  ['style.css', 'body { background: url(assets/logo.svg) }', 'app/assets/logo.svg'],
]) {
  test('packaged ASAR check names missing ' + missing, async t => {
    const dir = await temporaryProject(t);
    const source = path.join(dir, 'project');
    await fs.mkdir(path.join(source, 'app'), { recursive: true });
    await fs.writeFile(path.join(source, 'LICENSE'), 'License');
    await fs.writeFile(path.join(source, 'package.json'), JSON.stringify({ main: 'app/' + entry }));
    await fs.writeFile(path.join(source, 'app', entry), contents);
    const archive = path.join(dir, 'app.asar');
    await asar.createPackage(source, archive);
    assert.throws(() => checkArchive(archive, source), { message: 'Missing or empty file in app.asar: ' + missing });
  });
}
