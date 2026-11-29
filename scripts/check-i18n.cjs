const fs = require('node:fs');
const path = require('node:path');
const espree = require('espree');
const { languages } = require('../app/i18n/index.js');

// Read English keys from tr() and the marked sources of dynamically selected
// keys. Table entries hold a label, a [label, icon/style] pair or a notification.
function sourceKeys(source, filename) {
  const ast = espree.parse(source, {
    ecmaVersion: 'latest', sourceType: filename.endsWith('.cjs') ? 'commonjs' : 'script',
    comment: true, range: true, loc: true,
  });
  const marked = new Set();
  for (const comment of ast.comments) {
    if (comment.value.trim() !== 'i18n-keys') continue;
    const end = comment.range[1];
    marked.add(end + source.slice(end).match(/^\s*/)[0].length);
  }
  const keys = new Set();
  function literal(node) {
    if (node?.type === 'Literal' && typeof node.value === 'string') {
      keys.add(node.value);
      return true;
    }
    if (node?.type === 'TemplateLiteral' && !node.expressions.length) {
      keys.add(node.quasis[0].value.cooked);
      return true;
    }
    return false;
  }
  function translation(node) {
    if (node.type === 'ConditionalExpression') {
      translation(node.consequent);
      translation(node.alternate);
    } else literal(node);
  }
  function markedKeys(node) {
    if (node.type === 'MemberExpression') node = node.object;
    if (literal(node)) return;
    if (node.type === 'ObjectExpression') {
      for (const { value } of node.properties) {
        const label = value?.type === 'ArrayExpression' ? value.elements[0]
          : value?.type === 'ObjectExpression' ? value.properties.find(p => p.key?.name === 'title')?.value : value;
        if (!literal(label)) throw new Error(`${filename}:${node.loc.start.line}: expected an English message in i18n-keys table`);
      }
      return;
    }
    throw new Error(`${filename}:${node.loc.start.line}: unsupported i18n-keys expression`);
  }
  function visit(node) {
    if (!node) return;
    if (marked.delete(node.range[0])) markedKeys(node);
    if (node.type === 'CallExpression' && (node.callee.name === 'tr' || node.callee.property?.name === 'tr')) {
      translation(node.arguments[0]);
    }
    for (const field of espree.VisitorKeys[node.type]) {
      const child = node[field];
      if (Array.isArray(child)) child.forEach(visit);
      else visit(child);
    }
  }
  visit(ast);
  if (marked.size) throw new Error(filename + ': i18n-keys marker without an expression');
  return keys;
}

function placeholders(text) {
  return [...new Set(Array.from(text.matchAll(/\{(\w+)\}/g), match => match[1]))].sort().join(', ');
}

function checkCatalog(code, catalog, keys) {
  const errors = [];
  for (const key of keys) {
    const message = catalog[key];
    if (!Object.hasOwn(catalog, key) || typeof message !== 'string' || !message.trim()) {
      errors.push(`${code}: missing translation for "${key}"`);
    } else if (placeholders(key) !== placeholders(message)) {
      errors.push(`${code}: "${key}" expects {${placeholders(key)}}, found {${placeholders(message)}}`);
    }
  }
  for (const key of Object.keys(catalog)) {
    if (!keys.has(key)) errors.push(`${code}: unused key "${key}"`);
  }
  return errors;
}

if (require.main === module) {
  const app = path.join(__dirname, '../app');
  const keys = new Set();
  for (const file of fs.readdirSync(app, { recursive: true })) {
    if (file.split(path.sep)[0] === 'assets' || !/\.c?js$/.test(file)) continue;
    for (const key of sourceKeys(fs.readFileSync(path.join(app, file), 'utf8'), file)) keys.add(key);
  }
  const codes = Object.keys(languages).filter(code => code !== 'en');
  const errors = codes.flatMap(code => checkCatalog(code, require(path.join(app, 'i18n', code + '.json')), keys));
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  } else console.log(codes.join(', ') + ': verified ' + keys.size + ' English keys and their placeholders.');
}
module.exports = { sourceKeys, checkCatalog };
