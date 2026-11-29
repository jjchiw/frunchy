// Generates site/src/content/docs/ from the repository's Markdown.
//
// The Markdown in the repository is the source of truth: the pages of docs/run/
// and CHANGELOG.md read well on GitHub as they are, and this script turns them
// into the pages of the site at build time, so no copy of a page is ever committed
// and nothing under site/ is edited to change a page. It writes only inside
// site/: the pages and the images they show (docs/run/images/ is where those
// live, so that a page that loads one asks nothing of another host).
//
// Where a page comes from:
//   docs/run/<path>.md   becomes the page <path> (docs/run/index.md is the home page)
//   CHANGELOG.md         becomes the page reference/release-notes, titled "Release notes"
// GitHub's alerts (`> [!WARNING]` alone on the first line of a blockquote, which GitHub
// draws as a box) become Starlight's asides (`:::caution ... :::`), see alertsToAsides.
// A source has no frontmatter and starts with `# Title`: the script writes the
// title into the page's frontmatter and leaves the heading out of the body.
//
// It is strict on purpose. A link in a source that would not work on the site, a
// page missing from the sidebar, a setting that the settings page does not name:
// each is an error that names the file and line, and the build stops, so a mistake
// in the documentation never reaches the published site in silence.
//
// README.md is not a source. It is a developer document, so it is only a file that
// a page may link to (the link goes to GitHub) and nothing here reads its sections.
//
// The link scan reads one line at a time, outside fenced code and code spans:
// inline links and images, reference definitions and HTML href/src/srcset. A code
// span that wraps onto a second line is not blanked; a link-like text in one
// usually fails loudly, as a link to a file that does not exist. Keep such a span
// on one line.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { base, branch, repository } from '../site.config.mjs';
import { sidebarSlugs } from '../sidebar.mjs';

const SITE_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = path.resolve(SITE_DIR, '..');
const OUT = path.join(SITE_DIR, 'src', 'content', 'docs');
const DOCS_IN = 'docs/run/';
// The images the pages show live here and are copied to public/images/ (generated, ignored).
const IMAGES_IN = 'docs/run/images/';
const IMAGES_OUT = path.join(SITE_DIR, 'public', 'images');

// The page that holds the settings reference, and the files whose variables it must name.
const SETTINGS_PAGE = 'docs/run/configure/settings.md';
const COMPOSE_FILE = 'deploy/compose.yaml';
const ENV_FILE = 'deploy/.env.example';

const errors = [];
const fail = (where, message) => errors.push(`${where}: ${message}`);

// ---------------------------------------------------------------------------
// Reading Markdown.

const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const CODE_SPAN = /(?<!`)(`+)(?!`)(.+?)(?<!`)\1(?!`)/g;
const INLINE_LINK = /\]\(\s*(?:<([^>]*)>|((?:[^\s()]|\([^\s()]*\))*))/dg;
const REF_DEF = /^[ >]{0,3}\[[^\]]+\]:\s*(?:<([^>]*)>|(\S+))/dg;
const HTML_ATTR = /\b(href|srcset|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/dg;
// No SVG: one served from the site's own address runs the script it holds when opened directly.
const IMAGE_FILE = /\.(?:png|webp|jpe?g|gif|avif)$/i;
const ATX = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/;
const SETEXT = /^ {0,3}(?:=+|-+)[ \t]*$/;
const SCHEME = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;

/** The lines of a file: number, raw text, whether it is fenced code, and the text with code spans blanked. */
function scanLines(text) {
  const lines = text.split(/\r?\n/);
  if (lines.at(-1) === '') lines.pop();
  const out = [];
  let fence = null;
  lines.forEach((raw, i) => {
    const m = FENCE.exec(raw);
    let code = true;
    if (fence) {
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length && !m[2].trim()) fence = null;
    } else if (m && !(m[1][0] === '`' && m[2].includes('`'))) {
      fence = m[1];
    } else {
      code = false;
    }
    out.push({
      n: i + 1,
      raw,
      code,
      blanked: code ? raw : raw.replace(CODE_SPAN, (s) => ' '.repeat(s.length)),
    });
  });
  return out;
}

/** GitHub's anchor for a heading: rendered text, lowercased, punctuation dropped, spaces to hyphens. */
function slug(heading) {
  const parts = [];
  heading.split(CODE_SPAN).forEach((piece, i) => {
    if (i % 3 === 2) {
      parts.push(piece); // the content of a code span: kept as written
      return;
    }
    if (i % 3 === 1) return; // the backtick run
    piece = piece.replace(/!?\[([^\]]*)\]\([^)]*\)|\[([^\]]*)\]\[[^\]]*\]/g, (_, a, b) => a || b || '');
    piece = piece.replace(/<[^>]+>|\*/g, '');
    parts.push(piece.replace(/(?<![\p{L}\p{N}_])_+(?=\S)|(?<=\S)_+(?![\p{L}\p{N}_])/gu, ''));
  });
  const text = parts.join('').trim().toLowerCase();
  return [...text]
    .filter((c) => /[\p{L}\p{N}\p{M}]/u.test(c) || c === ' ' || c === '-' || c === '_')
    .join('')
    .replaceAll(' ', '-');
}

/** A heading's id given the ids already used, with GitHub's -1, -2 rule for repeats. */
function uniqueId(heading, seen) {
  const id = slug(heading);
  const count = seen.get(id) ?? 0;
  seen.set(id, count + 1);
  return count === 0 ? id : `${id}-${count}`;
}

/** A title with its inline Markdown removed: code spans, emphasis and links keep their text only. */
function plainText(text) {
  return text
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/[*]/g, '')
    .trim();
}

// GitHub's alert types and the Starlight aside each becomes.
// GitHub alert type -> [Starlight aside type, title]. The title is the word GitHub shows on the same
// Markdown, so a box reads the same in both places (Starlight's defaults would say Caution and Danger).
const ALERTS = {
  NOTE: ['note', 'Note'],
  IMPORTANT: ['note', 'Important'],
  TIP: ['tip', 'Tip'],
  WARNING: ['caution', 'Warning'],
  CAUTION: ['danger', 'Caution'],
};
const ALERT_MARKER = /^(\s*)>\s*\[!([^\]]*)\]\s*$/;
const QUOTE_LINE = /^(\s*)>[ \t]?(.*)$/;

/**
 * A page's lines with each GitHub alert turned into a Starlight aside. The marker `> [!TYPE]`
 * (any case) must be alone on the first line of a blockquote; the blockquote's other lines lose
 * their `>` and the aside ends where the blockquote does. Lines in fenced code and ordinary
 * blockquotes are left alone. The new lines keep their source line numbers, so the link checks
 * and the errors still point at the source. An alert inside a list item keeps the item's
 * indentation, which is what GitHub needs and what the directive needs too.
 */
function alertsToAsides(rel, lines) {
  const out = [];
  const plain = (line, raw) => ({
    ...line,
    raw,
    blanked: line.code ? raw : raw.replace(CODE_SPAN, (m) => ' '.repeat(m.length)),
  });
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.code ? null : ALERT_MARKER.exec(line.raw);
    const previous = lines[i - 1];
    const startsQuote = !(previous && !previous.code && QUOTE_LINE.test(previous.raw));
    if (!m || !startsQuote) {
      out.push(line);
      continue;
    }
    const type = m[2].trim().toUpperCase();
    if (!(type in ALERTS)) {
      fail(`${rel}:${line.n}`, `unknown alert type "${m[2]}" (use NOTE, TIP, IMPORTANT, WARNING or CAUTION)`);
      out.push(line);
      continue;
    }
    const indent = m[1];
    const [aside, title] = ALERTS[type];
    out.push(plain(line, `${indent}:::${aside}[${title}]`));
    let j = i + 1;
    for (; j < lines.length; j++) {
      const next = lines[j];
      const q = next.code ? null : QUOTE_LINE.exec(next.raw);
      if (!q) break;
      if (FENCE.test(q[2])) fail(`${rel}:${next.n}`, 'a fenced code block inside an alert is not supported');
      out.push(plain(next, `${indent}${q[2]}`));
    }
    out.push({ ...plain(line, `${indent}:::`), n: lines[j - 1].n });
    i = j - 1;
  }
  return out;
}

const sources = new Map();

/** A source file: its lines and its headings, with the ids GitHub gives them. */
function load(rel) {
  if (sources.has(rel)) return sources.get(rel);
  const abs = path.join(ROOT, rel);
  const lines = scanLines(readFileSync(abs, 'utf8'));
  const headings = [];
  const setext = [];
  const seen = new Map();
  let prev = null;
  for (const line of lines) {
    if (line.code) {
      prev = null;
      continue;
    }
    const m = ATX.exec(line.raw);
    if (m) {
      headings.push({ n: line.n, level: m[1].length, text: m[2], id: uniqueId(m[2], seen) });
    } else if (prev && SETEXT.test(line.raw) && !/^\s*([#>|*+-]|\d+[.)])/.test(prev.raw)) {
      setext.push(line.n); // only a problem in a source that becomes a page
    }
    prev = line.raw.trim() ? line : null;
  }
  const src = { rel, abs, lines, headings, setext };
  sources.set(rel, src);
  return src;
}

/** The first line must be `# Title`; the sources carry no frontmatter. */
function titleOf(src) {
  const first = src.lines[0]?.raw ?? '';
  if (first.startsWith('---')) {
    fail(`${src.rel}:1`, 'starts with frontmatter; the sources carry none, the site writes it');
    return '';
  }
  const m = /^# +(.*?)\s*$/.exec(first);
  if (!m) {
    fail(`${src.rel}:1`, 'does not start with a "# Title" line');
    return '';
  }
  return plainText(m[1]);
}

// ---------------------------------------------------------------------------
// The pages. A page is one source file, without its title line.

const pages = [];

function walk(dir, found = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, found);
    else if (entry.name.endsWith('.md')) found.push(path.relative(ROOT, full).split(path.sep).join('/'));
  }
  return found;
}

function addPage(rel, route, fixedTitle, edit) {
  // Two sources for one address (for example docs/run/reference/release-notes.md next to CHANGELOG.md).
  const taken = pages.find((p) => p.route === route);
  if (taken) {
    fail(rel, `becomes the page "${route || 'index'}", which ${taken.src.rel} already is`);
    return;
  }
  const src = load(rel);
  const title = titleOf(src);
  pages.push({
    route,
    slug: route || 'index',
    title: fixedTitle ?? title,
    src,
    // The pages are lines 2 to the end: line 1 is the title.
    lines: alertsToAsides(rel, src.lines.filter((l) => l.n >= 2)),
    edit,
  });
}

function buildPages() {
  if (!existsSync(path.join(ROOT, DOCS_IN))) {
    fail(DOCS_IN, 'does not exist; the pages of the site are the Markdown files under docs/run/');
  } else {
    for (const rel of walk(path.join(ROOT, DOCS_IN))) {
      const route = rel.slice(DOCS_IN.length, -'.md'.length);
      // docs/run/index.md is the home page: the site's root, slug `index`.
      addPage(rel, route === 'index' ? '' : route, undefined, rel);
    }
  }
  // The release notes are the changelog, which is never edited for a change (the
  // notes live in changelog.d/ until a release), so its page has no edit link.
  addPage('CHANGELOG.md', 'reference/release-notes', 'Release notes', null);
}

buildPages();

// Which page holds each source file, and the id each heading has on its page.
const pageOfSource = new Map();
const headingIds = new Map(); // `${rel}:${line}` -> id on the page
for (const page of pages) {
  pageOfSource.set(page.src.rel, page);
  for (const n of page.src.setext) {
    fail(`${page.src.rel}:${n}`, 'a Markdown heading underlined with = or - is not supported here; write it with #');
  }
  const seen = new Map();
  for (const line of page.lines) {
    if (line.code) continue;
    const m = ATX.exec(line.raw);
    if (!m) continue;
    if (m[1].length === 1) fail(`${page.src.rel}:${line.n}`, 'a "# " heading inside a page: a page has one title, which is its first line');
    headingIds.set(`${page.src.rel}:${line.n}`, uniqueId(m[2], seen));
  }
}

// ---------------------------------------------------------------------------
// Links.

const stats = { toPages: 0, toRepository: 0 };
const pageHref = (page) => (page.route ? `${base}/${page.route}/` : `${base}/`);
const encodePath = (rel) => rel.split('/').map(encodeURIComponent).join('/');

/** The link to a file or directory of the repository on GitHub. */
function repositoryHref(rel, isDir, anchor) {
  stats.toRepository++;
  const kind = isDir ? 'tree' : 'blob';
  const where = rel ? `${repository}/${kind}/${branch}/${encodePath(rel)}` : `${repository}/${kind}/${branch}`;
  return anchor ? `${where}#${anchor}` : where;
}

/** The link to a heading on a page: `#id` on the page itself, or the page's address and `#id`. */
function pageLink(page, here, key) {
  stats.toPages++;
  const id = key ? headingIds.get(key) : undefined;
  if (page === here) return id ? `#${id}` : pageHref(page);
  return id ? `${pageHref(page)}#${id}` : pageHref(page);
}

/** The address on the site of an image of docs/run/images/, which is copied there. */
function imageHref(rel, anchor) {
  const href = `${base}/images/${encodePath(rel.slice(IMAGES_IN.length))}`;
  return anchor ? `${href}#${anchor}` : href;
}

/**
 * The new target of a link, null to leave it alone, or an Error. `embedded` is an image the page
 * shows (`![]()`, src, srcset); `srcset` is the attribute of that name.
 */
function resolve(src, here, target, { embedded = false, srcset = false } = {}) {
  if (!target || SCHEME.test(target)) return null;
  if (srcset && /[,\s]/.test(target)) {
    return new Error('a srcset here holds one address and no descriptor (no comma, no 2x or 640w): one image for each <source>');
  }
  const hash = target.indexOf('#');
  const rawPath = hash < 0 ? target : target.slice(0, hash);
  const anchorRaw = hash < 0 ? '' : target.slice(hash + 1);
  let filePart = rawPath;
  let anchor = anchorRaw;
  try {
    filePart = decodeURIComponent(rawPath);
    anchor = decodeURIComponent(anchorRaw);
  } catch {
    /* keep it as written */
  }
  anchor = anchor.toLowerCase();

  const dest = !filePart
    ? src.abs
    : path.normalize(filePart.startsWith('/') ? path.join(ROOT, filePart) : path.join(path.dirname(src.abs), filePart));
  const rel = path.relative(ROOT, dest).split(path.sep).join('/');
  if (rel.startsWith('..')) return new Error('outside the repository');
  if (!existsSync(dest)) return new Error(`no such file ${rel}`);
  const isDir = statSync(dest).isDirectory();
  // An image: shown from the site's own copy. One that is not under docs/run/images/ is not copied, so a
  // page cannot show it; a plain link to one goes to GitHub, like any other file.
  if (!isDir && IMAGE_FILE.test(rel)) {
    if (rel.startsWith(IMAGES_IN)) return imageHref(rel, anchorRaw);
    if (embedded) return new Error(`${rel} is shown by a page, and the images a page shows live under ${IMAGES_IN}`);
  }
  const isMarkdown = !isDir && dest.endsWith('.md');
  // A Markdown file's headings are read only when the link has an anchor to check.
  const target_ = isMarkdown && anchor ? load(rel) : null;
  const heading = anchor && target_ ? target_.headings.find((h) => h.id === anchor) : null;
  if (anchor && target_ && !heading) return new Error(`no heading for #${anchorRaw} in ${rel}`);

  // A page's source: the link goes to the page, and to the heading's id on it.
  const page = pageOfSource.get(rel);
  if (page) return pageLink(page, here, heading ? `${rel}:${heading.n}` : null);

  // Anything else that exists (a file of the repository, README.md included): GitHub shows it.
  return repositoryHref(rel, isDir, anchorRaw);
}

/** Whether the `](` that starts at `close` ends the alt text of an image: the `[` that opens it follows a `!`. */
function endsImageAlt(text, close) {
  let depth = 0;
  for (let i = close - 1; i >= 0; i--) {
    if (text[i] === ']') depth++;
    else if (text[i] === '[') {
      if (depth === 0) return text[i - 1] === '!';
      depth--;
    }
  }
  return false; // the alt text wraps onto another line: read as a link
}

/** The place of each link target in a line, and how the target is used. */
function linkTargets(line) {
  const found = [];
  // The first group that took part holds the target (the `<...>` form or the plain one); an HTML attribute's name comes first.
  for (const [pattern, first] of [[INLINE_LINK, 1], [REF_DEF, 1], [HTML_ATTR, 2]]) {
    for (const m of line.blanked.matchAll(pattern)) {
      const group = m.indices.findIndex((range, i) => i >= first && range && m[i]);
      if (group < 1) continue;
      const attr = pattern === HTML_ATTR ? m[1] : '';
      const embedded = pattern === INLINE_LINK ? endsImageAlt(line.blanked, m.index) : attr === 'src' || attr === 'srcset';
      found.push({ start: m.indices[group][0], end: m.indices[group][1], target: m[group], use: { embedded, srcset: attr === 'srcset' } });
    }
  }
  return found.sort((a, b) => b.start - a.start);
}

function renderBody(page) {
  const body = [];
  for (const line of page.lines) {
    let text = line.raw;
    if (!line.code) {
      for (const { start, end, target, use } of linkTargets(line)) {
        const next = resolve(page.src, page, target, use);
        if (next instanceof Error) {
          fail(`${page.src.rel}:${line.n}`, `${target}: ${next.message}`);
        } else if (next !== null) {
          text = text.slice(0, start) + next + text.slice(end);
        }
      }
    }
    body.push(text);
  }
  return body.join('\n').replace(/^\n+|\n+$/g, '');
}

// ---------------------------------------------------------------------------
// The sidebar names every page, and only pages.

const generated = new Set(pages.map((p) => p.slug));
const named = new Set(sidebarSlugs());
for (const slugName of generated) {
  if (!named.has(slugName)) fail('site/sidebar.mjs', `the page "${slugName}" is not in the sidebar`);
}
for (const slugName of named) {
  if (!generated.has(slugName)) fail('site/sidebar.mjs', `names the page "${slugName}", which was not generated`);
}

// ---------------------------------------------------------------------------
// The settings page names every variable of the deployment files.
//
// An operator who finds a variable in deploy/compose.yaml or deploy/.env.example
// must be able to look it up on the settings page. So each environment variable
// the frunchy service sets, each ${VAR} compose reads, and each variable
// .env.example assigns has to appear in backticks on docs/run/configure/settings.md.
// The lists are read from the two files, never written here: a variable added to
// either fails the build until the page names it.

const NAME = '[A-Za-z_][A-Za-z0-9_]*';

/** The indentation of a line, and whether it is blank or a comment. */
const indentOf = (line) => /^ */.exec(line)[0].length;
const isQuiet = (line) => !line.trim() || line.trim().startsWith('#');

/** The environment keys of one service of a compose file, by indentation (no YAML library). */
function serviceEnvironment(lines, service) {
  const names = new Set();
  const start = lines.findIndex((l) => new RegExp(`^  ${service}:\\s*(#.*)?$`).test(l));
  if (start < 0) return names;
  let inEnvironment = false;
  let environmentIndent = 0;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (isQuiet(line)) continue;
    const indent = indentOf(line);
    if (indent <= 2) break; // the next service, or the next top-level key
    if (inEnvironment && indent <= environmentIndent) inEnvironment = false;
    if (!inEnvironment) {
      if (/^\s*environment:\s*(#.*)?$/.test(line)) {
        inEnvironment = true;
        environmentIndent = indent;
      }
      continue;
    }
    // The mapping form `KEY: value` and the list form `- KEY=value`.
    const m = new RegExp(`^\\s*(?:-\\s+)?(${NAME})\\s*[:=]`).exec(line);
    if (m) names.add(m[1]);
  }
  return names;
}

/** The code of a Markdown file (inline spans and fenced blocks), one string. */
function codeOf(src) {
  const parts = [];
  for (const line of src.lines) {
    if (line.code) {
      parts.push(line.raw);
      continue;
    }
    for (const m of line.raw.matchAll(CODE_SPAN)) parts.push(m[2]);
  }
  return parts.join('\n');
}

function checkSettings() {
  const compose = existsSync(path.join(ROOT, COMPOSE_FILE)) ? readFileSync(path.join(ROOT, COMPOSE_FILE), 'utf8').split(/\r?\n/) : null;
  const env = existsSync(path.join(ROOT, ENV_FILE)) ? readFileSync(path.join(ROOT, ENV_FILE), 'utf8').split(/\r?\n/) : null;
  if (!compose) fail(COMPOSE_FILE, 'does not exist; the settings check reads it');
  if (!env) fail(ENV_FILE, 'does not exist; the settings check reads it');
  if (!existsSync(path.join(ROOT, SETTINGS_PAGE))) {
    fail(SETTINGS_PAGE, 'does not exist; every variable of the deployment files must be named there');
    return;
  }
  if (!compose || !env) return;

  const wanted = new Map(); // name -> where it is from
  for (const name of serviceEnvironment(compose, 'frunchy')) wanted.set(name, `the frunchy service of ${COMPOSE_FILE}`);
  // Every ${VAR...} reference, comments left out; a nested reference counts too.
  for (const line of compose) {
    const code = line.replace(/(^|\s)#.*$/, '');
    for (const m of code.matchAll(new RegExp(`\\$\\{(${NAME})`, 'g'))) {
      if (!wanted.has(m[1])) wanted.set(m[1], `a \${${m[1]}} reference in ${COMPOSE_FILE}`);
    }
  }
  for (const line of env) {
    const m = new RegExp(`^(${NAME})=`).exec(line);
    if (m && !wanted.has(m[1])) wanted.set(m[1], `an assignment in ${ENV_FILE}`);
  }

  const code = codeOf(load(SETTINGS_PAGE));
  const missing = [];
  for (const [name, from] of wanted) {
    // A whole name, not the end of a longer one.
    if (!new RegExp(`(?<![A-Za-z0-9_])${name}(?![A-Za-z0-9_])`).test(code)) missing.push(`${name} (${from})`);
  }
  if (missing.length > 0) {
    fail(
      SETTINGS_PAGE,
      `does not name ${missing.length} variable${missing.length === 1 ? '' : 's'} of the deployment files in backticks:\n  ${missing.join('\n  ')}`,
    );
  }
  stats.variables = wanted.size;
}

checkSettings();

// ---------------------------------------------------------------------------
// Write.

const rendered = pages.map((page) => ({ page, body: renderBody(page) }));

if (errors.length > 0) {
  for (const line of errors) console.error(line);
  console.error(`collect: ${errors.length} problem${errors.length === 1 ? '' : 's'}, nothing written`);
  process.exit(1);
}

rmSync(OUT, { recursive: true, force: true });
for (const { page, body } of rendered) {
  const file = path.join(OUT, `${page.slug}.md`);
  mkdirSync(path.dirname(file), { recursive: true });
  const front = [
    '---',
    `title: ${JSON.stringify(page.title)}`,
    `editUrl: ${page.edit ? JSON.stringify(`${repository}/edit/${branch}/${page.edit}`) : 'false'}`,
    // Starlight writes "<page> | <site>" in the browser tab, which on the home page would repeat the name.
    ...(page.route === '' ? ['head:', '  - tag: title', '    content: "Frunchy documentation"'] : []),
    '---',
    '',
  ];
  writeFileSync(file, `${front.join('\n')}\n${body}\n`);
}

// The images of docs/run/images/, if there are any: all of them, so a page can show one by a
// plain link or an <img>. public/ also holds committed files, so only images/ is cleared.
rmSync(IMAGES_OUT, { recursive: true, force: true });
let imageCount = 0;
const imagesDir = path.join(ROOT, IMAGES_IN);
if (existsSync(imagesDir)) {
  for (const rel of walk2(imagesDir)) {
    if (!IMAGE_FILE.test(rel)) continue;
    const copy = path.join(IMAGES_OUT, rel);
    mkdirSync(path.dirname(copy), { recursive: true });
    copyFileSync(path.join(imagesDir, rel), copy);
    imageCount++;
  }
}

/** Every file under a directory, as paths relative to it. */
function walk2(dir, prefix = '', found = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk2(path.join(dir, entry.name), rel, found);
    else found.push(rel);
  }
  return found;
}

console.log(
  `collect: ${pages.length} pages written to src/content/docs/, ` +
    `${stats.toPages} links to pages and ${stats.toRepository} to the repository on GitHub, ` +
    `${stats.variables ?? 0} deployment variables named on the settings page, ${imageCount} images copied`,
);
