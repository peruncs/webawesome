// Builds the additions-only PerunCS Pages site from peruncs/docs plus staged CEM metadata.
import { marked } from 'marked';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  compareStrings,
  componentSlug,
  defaultRepoRoot,
  loadReleaseConfig,
  PACKAGE_NAME,
  PAGES_BASE_URL,
  pagesRoutes,
  validateReleaseConfig,
} from './release-config.mjs';
import { DEFAULT_STAGE_DIR } from './stage-release.mjs';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inlineCode(value) {
  const text = String(value ?? '').trim();
  return text ? `<code>${escapeHtml(text)}</code>` : '';
}

function cellText(value) {
  return escapeHtml(value ?? '').replace(/\r?\n/g, '<br>');
}

function typeText(type) {
  if (!type) return '';
  if (typeof type === 'string') return type;
  return type.text ?? '';
}

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { body: markdown, data: {} };
  const data = {};
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) data[kv[1]] = kv[2].trim();
  }
  return { body: markdown.slice(match[0].length), data };
}

function table(headers, rows) {
  if (!rows.length) return '';
  return `<div class="table-wrap"><table><thead><tr>${headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${rows
    .map(row => `<tr>${row.map(cell => `<td>${cell}</td>`).join('')}</tr>`)
    .join('')}</tbody></table></div>`;
}

function renderCemReference(decl, tag) {
  if (!decl) return `<p class="warning">No custom elements manifest entry found for ${escapeHtml(tag)}.</p>`;
  const parts = [];
  const attrs = (decl.attributes ?? []).map(attr => [
    inlineCode(attr.name),
    inlineCode(attr.fieldName ?? ''),
    cellText(typeText(attr.type)),
    inlineCode(attr.default ?? ''),
    cellText(attr.description ?? ''),
  ]);
  parts.push('<h2 id="manifest-attributes">Attributes</h2>');
  parts.push(
    attrs.length
      ? table(['Attribute', 'Property', 'Type', 'Default', 'Description'], attrs)
      : '<p>No documented attributes.</p>',
  );

  const members = (decl.members ?? []).filter(
    m => (m.kind === 'field' || m.kind === 'property') && m.privacy !== 'private' && !m.name.startsWith('_'),
  );
  parts.push('<h2 id="manifest-properties">Properties</h2>');
  parts.push(
    members.length
      ? table(
          ['Name', 'Type', 'Default', 'Description'],
          members.map(m => [
            inlineCode(m.name),
            cellText(typeText(m.type)),
            inlineCode(m.default ?? ''),
            cellText(m.description ?? ''),
          ]),
        )
      : '<p>No documented properties.</p>',
  );

  const methods = (decl.members ?? []).filter(
    m => m.kind === 'method' && m.privacy !== 'private' && !m.name.startsWith('_'),
  );
  parts.push('<h2 id="manifest-methods">Methods</h2>');
  parts.push(
    methods.length
      ? table(
          ['Method', 'Parameters', 'Returns', 'Description'],
          methods.map(m => [
            inlineCode(`${m.name}(${(m.parameters ?? []).map(p => `${p.name}${p.optional ? '?' : ''}`).join(', ')})`),
            cellText((m.parameters ?? []).map(p => `${p.name}: ${typeText(p.type)}`).join('; ')),
            cellText(typeText(m.return?.type)),
            cellText(m.description ?? ''),
          ]),
        )
      : '<p>No documented methods.</p>',
  );

  const events = (decl.events ?? []).map(event => [
    inlineCode(event.name),
    cellText(typeText(event.type) || event.type?.text || ''),
    cellText(event.description ?? ''),
  ]);
  parts.push('<h2 id="manifest-events">Events</h2>');
  parts.push(events.length ? table(['Event', 'Detail', 'Description'], events) : '<p>No documented events.</p>');

  const slots = (decl.slots ?? []).map(slot => [
    inlineCode(slot.name || '(default)'),
    cellText(slot.description ?? ''),
  ]);
  parts.push('<h2 id="manifest-slots">Slots</h2>');
  parts.push(slots.length ? table(['Slot', 'Description'], slots) : '<p>No documented slots.</p>');

  const cssParts = (decl.cssParts ?? []).map(part => [inlineCode(part.name), cellText(part.description ?? '')]);
  parts.push('<h2 id="manifest-css-parts">CSS parts</h2>');
  parts.push(cssParts.length ? table(['Part', 'Description'], cssParts) : '<p>No documented CSS parts.</p>');

  return `<section class="manifest-reference">${parts.join('\n')}</section>`;
}

function pageShell({ title, description, routeUrl, homeHref, body, version, extraHead = '' }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)} · PerunCS Web Awesome</title>
  <meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${escapeHtml(routeUrl)}">
  <link rel="stylesheet" data-pcs-theme href="https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${version}/dist-cdn/styles/themes/default.css">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${version}/dist-cdn/styles/webawesome.css">
  <script type="module" src="https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${version}/dist-cdn/webawesome.loader.js"></script>
  <style>
    :root { color-scheme: light dark; }
    body { margin: 0; font-family: system-ui, sans-serif; line-height: 1.55; }
    header.site, main, footer.site { max-width: 68rem; margin: 0 auto; padding: 1rem 1.25rem; }
    header.site { border-bottom: 1px solid color-mix(in srgb, currentColor 20%, transparent); }
    nav.site a { margin-right: 0.75rem; }
    pre { overflow-x: auto; padding: 0.85rem; border: 1px solid color-mix(in srgb, currentColor 20%, transparent); border-radius: 0.4rem; }
    code { font-family: ui-monospace, monospace; }
    table { border-collapse: collapse; width: 100%; font-size: 0.92rem; }
    th, td { border: 1px solid color-mix(in srgb, currentColor 20%, transparent); padding: 0.4rem 0.55rem; text-align: start; vertical-align: top; }
    .table-wrap { overflow-x: auto; }
    .site-actions { display: flex; gap: 0.75rem; flex-wrap: wrap; align-items: center; margin-top: 0.5rem; }
    .warning { font-weight: 600; }
  </style>${extraHead}
</head>
<body>
  <header class="site">
    <a href="${escapeHtml(homeHref)}"><strong>PerunCS Web Awesome</strong></a> <span>v${escapeHtml(version)}</span>
    <nav class="site" aria-label="Site">
      <a href="${escapeHtml(homeHref)}">Home</a>
      <a href="https://webawesome.com/docs/">Upstream Core docs</a>
      <a href="https://github.com/peruncs/webawesome">GitHub</a>
    </nav>
    <div class="site-actions" aria-label="Live demo controls">
      <label>Theme
        <select id="pcs-theme">
          <option value="default">Default</option>
          <option value="awesome">Awesome</option>
          <option value="shoelace">Shoelace</option>
        </select>
      </label>
      <label>Locale
        <select id="pcs-locale">
          <option value="">English</option>
          <option value="bg-BG">Bulgarian (bg-BG)</option>
          <option value="de">German (de)</option>
          <option value="ar">Arabic (ar, RTL)</option>
        </select>
      </label>
    </div>
  </header>
  <main>
${body}
  </main>
  <footer class="site">
    <p>Fork of Web Awesome Core ${escapeHtml(version.split('-pcs.')[0])}. Core documentation and credits belong to
    <a href="https://webawesome.com/docs/">Web Awesome</a>. PerunCS additions are MIT licensed.</p>
  </footer>
  <script>
    (() => {
      const base = 'https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${version}/dist-cdn';
      const themeSelect = document.getElementById('pcs-theme');
      const localeSelect = document.getElementById('pcs-locale');
      themeSelect?.addEventListener('change', () => {
        const link = document.querySelector('link[data-pcs-theme]');
        if (link) link.href = base + '/styles/themes/' + themeSelect.value + '.css';
      });
      localeSelect?.addEventListener('change', () => {
        const lang = localeSelect.value;
        document.documentElement.lang = lang || 'en';
        document.querySelectorAll('#pcs-live-demo *').forEach(el => {
          if (!el.localName.startsWith('wa-pcs-')) return;
          if (lang) el.setAttribute('lang', lang);
          else el.removeAttribute('lang');
          if (lang === 'ar') el.setAttribute('dir', 'rtl');
          else el.removeAttribute('dir');
        });
      });
    })();
  </script>
  <script type="module">
    const waitForUpload = customElements.whenDefined('wa-pcs-file-upload');
    waitForUpload.then(() => {
      for (const upload of document.querySelectorAll('#pcs-live-demo wa-pcs-file-upload')) {
        upload.transport = async (file, parts, ctx) => {
          const total = Math.max(file.size, 1);
          for (let step = 1; step <= 4; step++) {
            await new Promise(resolve => setTimeout(resolve, 120));
            if (ctx.signal.aborted) throw new DOMException('Aborted', 'AbortError');
            ctx.progress?.(Math.round((total * step) / 4), total);
          }
          return { status: 200, body: { ok: true, name: file.name, bytes: total } };
        };
      }
    });
    const waitForPicker = customElements.whenDefined('wa-pcs-file-input');
    waitForPicker.then(() => {
      for (const form of document.querySelectorAll('#pcs-live-demo form')) {
        form.addEventListener('submit', event => {
          event.preventDefault();
          const data = new FormData(form);
          const summary = [];
          for (const [name, value] of data.entries()) {
            summary.push(value instanceof File ? name + ': ' + value.name + ' (' + value.size + ' bytes)' : name + ': ' + value);
          }
          let output = form.parentElement.querySelector('.pcs-form-demo-output');
          if (!output) {
            output = document.createElement('p');
            output.className = 'pcs-form-demo-output';
            output.setAttribute('role', 'status');
            form.insertAdjacentElement('afterend', output);
          }
          output.textContent = summary.length
            ? 'Local Pages demo only; no files were sent. Prepared: ' + summary.join(', ')
            : 'Local Pages demo only; no files were sent.';
        });
      }
    });
  </script>
</body>
</html>
`;
}

function liveDemoMarkup(markdown) {
  const match = markdown.match(/```html\r?\n([\s\S]*?)```/);
  if (!match) return '';
  const markup = match[1].replace(/<link\b[^>]*>/gi, '').replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
  const trimmed = markup.trim();
  return /<wa-pcs-[a-z0-9-]+/i.test(trimmed) ? trimmed : '';
}

function checkExampleLinks(text, { label, version, cdnDir, errors }) {
  const re = /https:\/\/cdn\.jsdelivr\.net\/npm\/@peruncs\/webawesome@([^/\s"'`)]+)\/dist-cdn\/([^\s"'`)<>\]]+)/g;
  let match;
  while ((match = re.exec(text))) {
    const [, foundVersion, rawRel] = match;
    if (foundVersion !== version) {
      errors.push(`${label}: stale CDN version ${foundVersion}`);
      continue;
    }
    const rel = decodeURIComponent(rawRel.split('?')[0].split('#')[0]).replace(/\/$/, '');
    if (!rel) continue;
    if (!existsSync(path.join(cdnDir, rel))) errors.push(`${label}: example does not resolve in dist-cdn: ${rel}`);
  }
}

/** Validates docs routes and renders the Pages tree. Returns `{ ok, errors, routes }`. */
export function buildPages(options = {}) {
  const {
    repoRoot = defaultRepoRoot(),
    stagedDir = DEFAULT_STAGE_DIR,
    outDir = path.join(repoRoot, 'peruncs/pages-site'),
    allowEmptyComponents = false,
  } = options;
  const errors = [];
  if (!existsSync(path.join(stagedDir, 'custom-elements.json'))) {
    return { ok: false, errors: [`Staged package not found at ${stagedDir}; run stage-release.mjs first`], routes: [] };
  }
  const loaded = loadReleaseConfig(repoRoot);
  const validation = validateReleaseConfig(loaded.config, { repoRoot, allowEmptyComponents });
  if (!validation.ok) return { ok: false, errors: validation.errors, routes: [] };
  const { config, version } = validation;
  const routes = pagesRoutes(config);
  const routeUrls = new Set();
  const routeFiles = new Set();
  for (const route of routes) {
    if (routeUrls.has(route.url)) errors.push(`Duplicate Pages route URL: ${route.url}`);
    if (routeFiles.has(route.file)) errors.push(`Duplicate Pages route file: ${route.file}`);
    routeUrls.add(route.url);
    routeFiles.add(route.file);
  }

  const docsDir = path.join(repoRoot, 'peruncs/docs');
  const componentDocsDir = path.join(docsDir, 'components');
  const configuredSlugs = new Set(routes.filter(r => r.kind === 'component').map(r => r.slug));
  if (existsSync(componentDocsDir)) {
    for (const file of readdirSync(componentDocsDir)
      .filter(name => name.endsWith('.md'))
      .sort(compareStrings)) {
      const slug = file.replace(/\.md$/, '');
      if (!configuredSlugs.has(slug)) errors.push(`Documentation file for unconfigured component: components/${file}`);
    }
  }
  for (const route of routes) {
    if (!existsSync(path.join(docsDir, route.docFile)))
      errors.push(`Missing documentation for route ${route.url}: peruncs/docs/${route.docFile}`);
  }

  const cem = JSON.parse(readFileSync(path.join(stagedDir, 'custom-elements.json'), 'utf8'));
  const declByTag = new Map();
  const docLinkByTag = new Map();
  for (const mod of cem.modules ?? []) {
    for (const decl of mod.declarations ?? []) {
      if (!decl.customElement) continue;
      declByTag.set(decl.tagName, decl);
      docLinkByTag.set(decl.tagName, decl.documentation);
    }
  }

  const cdnDir = path.join(stagedDir, 'dist-cdn');
  for (const route of routes) {
    if (route.kind !== 'component') continue;
    const decl = declByTag.get(route.tag);
    if (!decl) errors.push(`CEM is missing declaration for ${route.tag}`);
    else if (decl.documentation !== route.url) {
      errors.push(
        `CEM documentation URL for ${route.tag} is ${JSON.stringify(decl.documentation)}, expected ${route.url}`,
      );
    }
  }

  const docsTexts = new Map();
  for (const route of routes) {
    const docPath = path.join(docsDir, route.docFile);
    if (!existsSync(docPath)) continue;
    let markdown = readFileSync(docPath, 'utf8');
    markdown = markdown
      .replace(
        /https:\/\/ka-f\.webawesome\.com\/webawesome@[^/\s)"']+\/?/g,
        `https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${version}/dist-cdn/`,
      )
      .replace(
        /https:\/\/cdn\.jsdelivr\.net\/npm\/@awesome\.me\/webawesome@[^/\s)"']+\/dist-cdn\//g,
        `https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${version}/dist-cdn/`,
      );
    docsTexts.set(route.file, markdown);
    checkExampleLinks(markdown, { label: `peruncs/docs/${route.docFile}`, version, cdnDir, errors });
  }

  if (errors.length > 0) return { ok: false, errors, routes };

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const pageHrefs = new Map(
    routes.map(route => [route.file, route.route === '/' ? './' : `../../${route.route.replace(/^\//, '')}`]),
  );

  const navLinks = routes
    .filter(route => route.kind === 'component')
    .map(
      route =>
        `<li><a href="${escapeHtml(`../../${route.route.replace(/^\//, '')}`)}"><code>${escapeHtml(route.tag)}</code></a></li>`,
    )
    .join('');

  for (const route of routes) {
    const markdown = docsTexts.get(route.file);
    const { body: mdBody, data } = parseFrontmatter(markdown);
    const htmlBody = marked.parse(mdBody, { gfm: true, mangle: false, headerIds: false });
    const homeHref = route.route === '/' ? './' : '../../';
    let body = '';
    let title = data.title ?? 'PerunCS Web Awesome';
    let description = data.description ?? 'PerunCS Web Awesome documentation.';
    if (route.kind === 'root') {
      const rootDemo = liveDemoMarkup(markdown);
      body = `<article class="doc">${htmlBody}</article>${rootDemo ? `\n<section class="live-demo"><h2>Live example</h2><div id="pcs-live-demo">${rootDemo}</div></section>` : ''}\n<section class="route-index"><h2>Component pages</h2><ul>${navLinks}</ul></section>`;
    } else {
      const decl = declByTag.get(route.tag);
      const demo = liveDemoMarkup(markdown);
      body = `<nav class="breadcrumb" aria-label="Breadcrumb"><a href="${escapeHtml(homeHref)}">Home</a> / ${escapeHtml(route.tag)}</nav>
<article class="doc">${htmlBody}</article>
${demo ? `<section class="live-demo"><h2>Live example</h2><div id="pcs-live-demo">${demo}</div></section>` : ''}
${renderCemReference(decl, route.tag)}`;
      title = `${data.title ?? route.slug} (${route.tag})`;
    }
    const html = pageShell({ title, description, routeUrl: route.url, homeHref, body, version });
    const outFile = path.join(outDir, route.file);
    mkdirSync(path.dirname(outFile), { recursive: true });
    writeFileSync(outFile, html);
  }

  for (const route of routes) {
    const outFile = path.join(outDir, route.file);
    if (!existsSync(outFile)) errors.push(`Built page missing for route ${route.url}`);
    else if (route.kind === 'component' && !readFileSync(outFile, 'utf8').includes(route.tag)) {
      errors.push(`Built page ${route.file} does not contain ${route.tag}`);
    }
  }
  return { ok: errors.length === 0, errors, routes, outDir, version };
}

function parseArgs(argv) {
  const args = {
    repoRoot: defaultRepoRoot(),
    stagedDir: DEFAULT_STAGE_DIR,
    outDir: null,
    allowEmptyComponents: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--repo-root') args.repoRoot = path.resolve(argv[++i] ?? '');
    else if (arg === '--staged' || arg === '--staged-dir') args.stagedDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--out' || arg === '--out-dir') args.outDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--allow-empty-components') args.allowEmptyComponents = true;
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

function isRunAsMain() {
  return process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
}

if (isRunAsMain()) {
  try {
    const args = parseArgs(process.argv.slice(2));
    if (args.help) {
      console.log(
        'Usage: node peruncs/scripts/build-pages.mjs [--staged DIR] [--out DIR] [--allow-empty-components] [--json]',
      );
      process.exit(0);
    }
    const result = buildPages(args);
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else if (result.ok) {
      console.log(
        `Pages built (${PACKAGE_NAME}@${result.version}): ${result.routes.length} route(s) -> ${result.outDir}`,
      );
      for (const route of result.routes) console.log(`  ${route.url} (.${route.route === '/' ? '/' : route.route})`);
    } else {
      console.error(`Pages build failed with ${result.errors.length} error(s):`);
      for (const error of result.errors) console.error(`  - ${error}`);
    }
    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error(String(error?.stack ?? error));
    process.exit(1);
  }
}
