// Builds the PerunCS Pages site: Markdown, the live examples that it names, and the API reference from the staged
// custom elements manifest. Look and behavior are in peruncs/docs/{templates,assets,examples}.
import { marked } from 'marked';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { PCS_LABEL_DEFAULTS } from '../../packages/webawesome/src/internal/pcs/catalog.ts';
import { escapeHtml, renderCemReference, undocumentedApi } from './cem-reference.mjs';
import { insertChangelog } from './changelog.mjs';
import { freshOutputDir, runMain } from './cli.mjs';
import {
  defaultRepoRoot,
  loadReleaseConfig,
  PAGES_BASE_URL,
  pagesRoutes,
  validateReleaseConfig,
} from './release-config.mjs';
import { fillPlaceholders, releaseValues, renderReleaseText } from './release-text.mjs';
import { checkExamplesResolve, DEFAULT_STAGE_DIR, markupErrors, pagesLinkErrors } from './stage-release.mjs';

const DEMO = /^<!-- demo: ([a-z0-9-]+) -->$/gm;
const LABELS = '<!-- labels -->';

function parseFrontmatter(markdown) {
  const match = /^---\n([\s\S]*?)\n---\n/.exec(markdown);

  if (!match) {
    throw new Error('The page has no front matter');
  }

  const data = Object.fromEntries(
    match[1].split('\n').map(line => {
      const separator = line.indexOf(':');

      return [line.slice(0, separator).trim(), line.slice(separator + 1).trim()];
    }),
  );

  return { data, body: markdown.slice(match[0].length) };
}

export function headingSlug(value) {
  return value
    .replace(/<[^>]*>|&[a-z#0-9]+;/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/[\s-]+/g, '-');
}

function addHeadingIds(html) {
  const used = new Map();

  return html.replace(/<h([1-6])>([\s\S]*?)<\/h\1>/g, (_match, depth, inner) => {
    const slug = headingSlug(inner) || 'section';
    const count = (used.get(slug) ?? 0) + 1;
    used.set(slug, count);

    return `<h${depth} id="${count === 1 ? slug : `${slug}-${count}`}">${inner}</h${depth}>`;
  });
}

/** The label keys and their English texts as a Markdown table. */
function labelTable() {
  const { presets, ...labels } = PCS_LABEL_DEFAULTS;
  const rows = [
    ...Object.entries(labels),
    ...Object.entries(presets).map(([key, label]) => [`presets.${key}`, label]),
  ].map(([key, label]) => `| \`${key}\` | ${label} |`);

  return ['| Key | English text |', '| --- | --- |', ...rows].join('\n');
}

/**
 * Renders Markdown. `<!-- demo: name -->` becomes the source of that example followed by the running example, so a page
 * never shows other code than it runs. `<!-- labels -->` becomes the table of the label keys.
 */
export function renderMarkdown(markdown, { examples, eventsOf }) {
  const html = addHeadingIds(marked.parse(markdown.replace(LABELS, labelTable), { gfm: true }))
    .replace(/<table>/g, '<div class="table-wrap"><table>')
    .replace(/<\/table>/g, '</table></div>');

  return html.replace(DEMO, (_match, name) => {
    const source = examples.get(name);

    if (source === undefined) {
      throw new Error(`There is no example named ${name}`);
    }

    // The log below an example shows the events that its component documents.
    const component = /<(wa-pcs-[a-z-]+)/.exec(source)[1];

    return `<pre><code class="language-html">${escapeHtml(source)}</code></pre>
<section class="demo" aria-label="Live example" data-demo="${name}" data-component="${component}" data-events="${escapeHtml(eventsOf(component).join(' '))}">
${source}<output></output>
</section>`;
  });
}

function anchorErrors(pages) {
  const errors = [];
  const idsByPath = new Map(
    pages.map(({ route, html }) => [
      new URL(route.url).pathname,
      new Set(Array.from(html.matchAll(/\bid="([^"]+)"/g), match => match[1])),
    ]),
  );

  for (const { route, html } of pages) {
    for (const [, href] of html.matchAll(/<a\b[^>]*\bhref="([^"]*#[^"]*)"/g)) {
      const target = new URL(href.replace(/&amp;/g, '&'), route.url);
      const ids = idsByPath.get(target.pathname);

      if (target.origin === new URL(route.url).origin && ids && !ids.has(decodeURIComponent(target.hash.slice(1)))) {
        errors.push(`${route.file}: there is no anchor for ${href}`);
      }
    }
  }

  return errors;
}

function readExamples(dir) {
  return new Map(
    readdirSync(dir)
      .filter(file => file.endsWith('.html'))
      .map(file => [path.basename(file, '.html'), readFileSync(path.join(dir, file), 'utf8')]),
  );
}

/** Builds the site in `outDir`. Throws one error that lists everything that is wrong. */
/** A folder that this script built before: its home page names the fork's site as its own address. */
function isBuiltSite(dir) {
  const home = path.join(dir, 'index.html');
  return existsSync(home) && readFileSync(home, 'utf8').includes(`<link rel="canonical" href="${PAGES_BASE_URL}/"`);
}

export function buildPages({ stagedDir, outDir, repoRoot = defaultRepoRoot() }) {
  const { ok, errors, config, version } = validateReleaseConfig(loadReleaseConfig(repoRoot).config, { repoRoot });

  if (!ok) {
    throw new Error(errors.join('\n'));
  }

  const docsDir = path.join(repoRoot, 'peruncs/docs');
  const cdnDir = path.join(stagedDir, 'dist-cdn');
  const examples = readExamples(path.join(docsDir, 'examples'));
  const template = readFileSync(path.join(docsDir, 'templates/page.html'), 'utf8');
  const routes = pagesRoutes(config);
  const declarations = JSON.parse(readFileSync(path.join(stagedDir, 'custom-elements.json'), 'utf8')).modules.flatMap(
    module => module.declarations ?? [],
  );
  const byTag = new Map(declarations.filter(decl => decl.customElement).map(decl => [decl.tagName, decl]));
  const coreTranslations = readdirSync(path.join(cdnDir, 'translations'))
    .filter(file => file.endsWith('.js'))
    .map(file => path.basename(file, '.js'))
    .join(' ');
  const componentList = routes
    .filter(route => route.kind === 'component')
    .map(route => `<li><a href=".${route.route}"><code>${route.tag}</code></a></li>`)
    .join('');
  const usedExamples = new Set();
  const pages = [];

  for (const route of routes) {
    try {
      const markdown = insertChangelog(
        renderReleaseText(readFileSync(path.join(docsDir, route.docFile), 'utf8'), config),
        repoRoot,
      );
      const { data, body } = parseFrontmatter(markdown);
      const declaration = byTag.get(route.tag);
      const demos = Array.from(body.matchAll(DEMO), match => match[1]);
      demos.forEach(name => usedExamples.add(name));

      const snippets = Array.from(body.matchAll(/```html\n([\s\S]*?)```/g), match => match[1]);
      const label = route.docFile;

      for (const markup of [...snippets, ...demos.map(name => examples.get(name) ?? '')]) {
        errors.push(...markupErrors(markup, { label, byTag }));
      }

      checkExamplesResolve(markdown, { label, version, cdnDir, errors });

      if (route.kind === 'component' && (!declaration || demos.length === 0)) {
        throw new Error(`The page needs a declared component and a <!-- demo: name --> for ${route.tag}`);
      }

      for (const name of undocumentedApi(declaration ?? {})) {
        errors.push(`${route.tag}: ${name} has no description or type in its JSDoc`);
      }

      const article = renderMarkdown(body, {
        examples,
        eventsOf: tag => (byTag.get(tag)?.events ?? []).map(event => event.name),
      });
      const rest =
        route.kind === 'root'
          ? `<section><h2>Component pages</h2><ul>${componentList}</ul></section>`
          : renderCemReference(declaration);
      const html = fillPlaceholders(template, {
        ...releaseValues(config),
        title: escapeHtml(route.kind === 'root' ? data.title : `${data.title} (${route.tag})`),
        description: escapeHtml(data.description),
        url: route.url,
        home: route.kind === 'root' ? './' : '../../',
        coreTranslations,
        body: `<article>${article}</article>\n${rest}`,
      });
      pages.push({ route, html });
    } catch (error) {
      errors.push(`${route.docFile}: ${error.message}`);
    }
  }

  for (const name of examples.keys()) {
    if (!usedExamples.has(name)) errors.push(`examples/${name}.html is not used by any page`);
  }

  const documented = new Set(routes.map(route => route.docFile));

  for (const file of readdirSync(path.join(docsDir, 'components'))) {
    if (!documented.has(`components/${file}`)) errors.push(`components/${file} documents no released component`);
  }

  freshOutputDir(outDir, isBuiltSite);
  cpSync(path.join(docsDir, 'assets'), path.join(outDir, 'assets'), { recursive: true });

  for (const { route, html } of pages) {
    mkdirSync(path.dirname(path.join(outDir, route.file)), { recursive: true });
    writeFileSync(path.join(outDir, route.file), html);
  }

  errors.push(...anchorErrors(pages), ...pagesLinkErrors(outDir, config));

  if (errors.length > 0) {
    rmSync(outDir, { recursive: true, force: true });
    throw new Error(`Pages build failed:\n${errors.join('\n')}`);
  }

  return { routes, outDir, version };
}

await runMain(import.meta.url, argv => {
  const { values } = parseArgs({
    args: argv,
    options: {
      staged: { type: 'string', default: DEFAULT_STAGE_DIR },
      out: { type: 'string', default: path.join(defaultRepoRoot(), 'peruncs/pages-site') },
    },
  });

  if (!existsSync(path.join(values.staged, 'custom-elements.json'))) {
    throw new Error(`${values.staged} is not a staged package; run stage-release.mjs first`);
  }

  const { routes, outDir } = buildPages({
    stagedDir: path.resolve(values.staged),
    outDir: path.resolve(process.cwd(), values.out),
  });
  console.log(`Built ${routes.length} pages in ${outDir}`);
});
