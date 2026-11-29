// Fails when the colours of the site's stylesheet drift from the app's.
//
// The docs wear the app's palette: src/styles/frunchy.css holds a copy of the
// colour tokens of Views/Theme.fs, in two blocks (`:root[data-theme='dark']` and
// `:root[data-theme='light']`). A copy can drift, so this check reads both files
// and compares them. It is the docs' version of DesignSystemTests.
//
// What it reads from Views/Theme.fs:
//   dark   `colors`, plus the three fill tokens, which in dark ARE their role's value
//          (Theme.fillColors is derived from `colors`: primary, secondary, tertiary)
//   light  `lightColors` and `lightFillColors`
// What it fails on, naming each one:
//   - a token that Theme.fs has and the stylesheet lacks, or the reverse
//   - a token whose value differs
//   - a hex colour written anywhere in the stylesheet outside those two blocks
//     (the mapping onto Starlight's variables must use var(--color-...) only)
//
// It runs before every build (`npm run build`) and by itself (`npm run check-tokens`).

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(SITE_DIR, '..');
const THEME = 'Views/Theme.fs';
const CSS = 'site/src/styles/frunchy.css';

const problems = [];
const problem = (message) => problems.push(message);

/** The `"name", "#rrggbb"` pairs of the top-level F# list `let <name> =`, up to the next top-level line. */
function fsharpList(source, name) {
  const lines = source.split(/\r?\n/);
  const start = lines.findIndex((l) => new RegExp(`^let ${name}\\s*=\\s*$`).test(l));
  if (start < 0) {
    problem(`${THEME}: no "let ${name} =" list found; the check needs updating if Theme.fs was reshaped`);
    return new Map();
  }
  const pairs = new Map();
  for (let i = start + 1; i < lines.length; i++) {
    // The list ends at the next line that starts at column 0 (a comment or the next let).
    if (/^\S/.test(lines[i])) break;
    for (const m of lines[i].matchAll(/"([a-z][a-z-]*)",\s*"(#[0-9a-fA-F]{6})"/g)) pairs.set(m[1], m[2].toLowerCase());
  }
  if (pairs.size === 0) problem(`${THEME}: the list "${name}" has no colours; the check needs updating if Theme.fs was reshaped`);
  return pairs;
}

/** The text inside the braces of the first rule that starts with `selector`. */
function block(css, selector) {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) {
    problem(`${CSS}: no "${selector} {" block found`);
    return null;
  }
  const open = css.indexOf('{', at);
  const close = css.indexOf('}', open);
  return { text: css.slice(open + 1, close), from: at, to: close + 1 };
}

/** The `--color-*: #rrggbb` declarations of a block. */
function declared(text) {
  const out = new Map();
  for (const m of text.matchAll(/--color-([a-z][a-z-]*)\s*:\s*([^;]+);/g)) out.set(m[1], m[2].trim().toLowerCase());
  return out;
}

function compare(label, expected, actual) {
  for (const [name, value] of expected) {
    if (!actual.has(name)) problem(`${label}: --color-${name} is in ${THEME} (${value}) and missing from ${CSS}`);
    else if (actual.get(name) !== value) problem(`${label}: --color-${name} is ${actual.get(name)} in ${CSS} but ${value} in ${THEME}`);
  }
  for (const name of actual.keys()) {
    if (!expected.has(name)) problem(`${label}: --color-${name} is in ${CSS} and not in ${THEME}`);
  }
}

const theme = readFileSync(path.join(ROOT, THEME), 'utf8');
const css = readFileSync(path.join(ROOT, CSS), 'utf8');
// Comments may name colours (the file explains itself); the check reads code only.
const code = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));

const dark = fsharpList(theme, 'colors');
for (const role of ['primary', 'secondary', 'tertiary']) {
  if (dark.has(role)) dark.set(`${role}-fill`, dark.get(role));
}
const light = new Map([...fsharpList(theme, 'lightColors'), ...fsharpList(theme, 'lightFillColors')]);

const darkBlock = block(code, ":root[data-theme='dark']");
const lightBlock = block(code, ":root[data-theme='light']");
if (darkBlock) compare('dark', dark, declared(darkBlock.text));
if (lightBlock) compare('light', light, declared(lightBlock.text));

// No hex colour outside the two token blocks.
if (darkBlock && lightBlock) {
  const inBlock = (i) => (i >= darkBlock.from && i < darkBlock.to) || (i >= lightBlock.from && i < lightBlock.to);
  for (const m of code.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
    if (inBlock(m.index)) continue;
    const line = code.slice(0, m.index).split('\n').length;
    problem(`${CSS}:${line}: the hex colour ${m[0]} is outside the token blocks; map onto var(--color-...) instead`);
  }
}

if (problems.length > 0) {
  for (const line of problems) console.error(line);
  console.error(`check-tokens: ${problems.length} problem${problems.length === 1 ? '' : 's'}: the docs' colours do not match ${THEME}`);
  process.exit(1);
}
console.log(`check-tokens: ${dark.size} dark and ${light.size} light colour tokens match ${THEME}`);
