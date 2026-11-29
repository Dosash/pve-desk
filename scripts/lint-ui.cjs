const fs = require('node:fs');
const path = require('node:path');
const { ESLint } = require('eslint');

// Classic scripts share one global scope. Lint exactly the scripts loaded by the
// page together, then translate diagnostics back to the individual source lines.
async function lintUI() {
  const dir = path.join(__dirname, '../app/ui');
  const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
  const files = [];
  let source = '';
  let firstLine = 1;
  for (const [, src] of html.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) {
    if (src.startsWith('../assets/generated/')) continue;
    const file = path.join(dir, src);
    const code = fs.readFileSync(file, 'utf8');
    files.push({ file, firstLine });
    source += code + '\n';
    firstLine += code.split('\n').length;
  }
  const [result] = await new ESLint().lintText(source, { filePath: path.join(dir, 'combined.js') });
  for (const { line, column, message, ruleId } of result.messages) {
    const { file, firstLine } = files.findLast(entry => entry.firstLine <= line);
    console.error(`${path.relative(process.cwd(), file)}:${line - firstLine + 1}:${column}  ${message}  ${ruleId || ''}`);
  }
  if (result.errorCount) process.exitCode = 1;
}

lintUI().catch(error => { console.error(error); process.exitCode = 1; });
