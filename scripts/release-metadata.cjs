const fs = require('node:fs');
const path = require('node:path');

function releaseMetadata(root, ref) {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));
  const { version } = read('package.json');
  const locked = read('package-lock.json').packages?.['']?.version;
  if (!version || version !== locked)
    throw new Error(`Version mismatch: package.json (${version}), package-lock.json packages[""] (${locked}).`);
  if (ref !== 'refs/tags/v' + version)
    throw new Error(`Expected refs/tags/v${version}, received ${ref}.`);

  const notes = `releases/v${version}.md`;
  const file = fs.statSync(path.join(root, notes), { throwIfNoEntry: false });
  if (file && !file.isFile()) throw new Error('Expected a release notes file at ' + notes);
  return file ? notes : '';
}

if (require.main === module) {
  try {
    console.log(releaseMetadata(path.join(__dirname, '..'), process.argv[2]));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = { releaseMetadata };
