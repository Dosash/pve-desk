const fs = require('node:fs');
const path = require('node:path');
const asar = require('@electron/asar');
const { getCurrentFuseWire, FuseV1Options } = require('@electron/fuses');

const root = path.resolve(__dirname, '..');

function checkArchive(archive, project = root) {
  const packaged = new Set(asar.listPackage(archive).map(name => name.replaceAll('\\', '/').slice(1)));
  const manifest = JSON.parse(asar.extractFile(archive, 'package.json'));
  const required = new Set(['LICENSE', manifest.main]);
  for (const name of Object.keys(manifest.dependencies || {})) required.add('node_modules/' + name + '/package.json');

  // The source tree also covers dynamic paths (dictionaries, pictures, preload)
  // and generated resources. Deliberately independent of builder's files filter.
  for (const entry of fs.readdirSync(path.join(project, 'app'), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.relative(project, path.join(entry.parentPath, entry.name)).split(path.sep).join('/');
    required.add(file);
    if (!packaged.has(file)) continue;
    let refs;
    if (file.endsWith('.cjs')) refs = /\brequire\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g;
    if (file.endsWith('.html')) refs = /\b(?:src|href)=["']([^"']+)["']/gi;
    if (file.endsWith('.css')) refs = /\burl\(\s*['"]?([^)'"\s]+)['"]?\s*\)/gi;
    if (!refs) continue;
    for (const [, ref] of asar.extractFile(archive, path.normalize(file)).toString().matchAll(refs)) {
      if (!/^(?:[a-z]+:|#|\/\/)/i.test(ref))
        required.add(path.posix.join(path.posix.dirname(file), ref));
    }
  }
  for (const name of required) {
    if (!packaged.has(name) || !asar.extractFile(archive, path.normalize(name)).length)
      throw new Error('Missing or empty file in app.asar: ' + name);
  }
  return required.size;
}

async function checkFuses(exe) {
  const wire = await getCurrentFuseWire(exe);
  if (wire.version !== '1') throw new Error('Unexpected Electron fuse wire version: ' + wire.version);
  const expected = {
    RunAsNode: '0',
    EnableNodeOptionsEnvironmentVariable: '0',
    EnableNodeCliInspectArguments: '0',
    EnableEmbeddedAsarIntegrityValidation: '1',
    OnlyLoadAppFromAsar: '1',
  };
  for (const [name, state] of Object.entries(expected)) {
    if (String.fromCharCode(wire[FuseV1Options[name]]) !== state)
      throw new Error('Unexpected release fuse ' + name + ', expected ' + state);
  }
  for (const [index, value] of Object.entries(wire)) {
    if (index === 'version') continue;
    // Fuse 8 in Electron 45 is missing from the @electron/fuses 1.8 enum.
    const name = FuseV1Options[index] || (index === '8' ? 'WasmTrapHandlers' : 'Fuse ' + index);
    console.log(name + '=' + String.fromCharCode(value));
  }
}

if (require.main === module) {
  const directory = process.argv[2] || path.join(root, 'dist', 'win-unpacked');
  (async () => {
    const count = checkArchive(path.join(directory, 'resources', 'app.asar'));
    console.log('Verified ' + count + ' required files in app.asar.');
    await checkFuses(path.join(directory, 'PVE Desk.exe'));
  })().catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { checkArchive };
