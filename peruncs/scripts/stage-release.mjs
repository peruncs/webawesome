// Stages an external @peruncs/webawesome release directory and validates it with --check.
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  canonicalComponentUrl,
  compareStrings,
  defaultRepoRoot,
  deriveVersion,
  loadReleaseConfig,
  PACKAGE_NAME,
  PAGES_BASE_URL,
  pagesRoutes,
  REPO_URL,
  validateReleaseConfig,
} from './release-config.mjs';
import { renderReleaseText, rewriteUpstreamText } from './release-text.mjs';
import { verifyBuild } from './verify-build.mjs';

export const DEFAULT_STAGE_DIR = path.join(os.tmpdir(), 'peruncs-webawesome-stage');
const SKILLS_SOURCE = [
  'peruncs/skills/templates/webawesome/SKILL.md',
  'peruncs/skills/templates/webawesome-design/SKILL.md',
];
const SHARED_METADATA = [
  'custom-elements.json',
  'web-types.json',
  'vscode.html-custom-data.json',
  'llms.txt',
  'custom-elements-jsx.d.ts',
  'webawesome.d.ts',
  'ssr/all.d.ts',
];

function readJsonFile(file, errors = null) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    if (errors) errors.push(`Invalid JSON in ${file}: ${error.message}`);
    return null;
  }
}

function writeJsonFile(file, value) {
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);
}

function walkFiles(dir, base = dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, base));
    else if (entry.isFile()) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort(compareStrings);
}

function textFilesUnder(dir, extensions = ['.md', '.txt', '.json', '.html', '.js', '.mjs']) {
  return walkFiles(dir).filter(rel => extensions.some(ext => rel.endsWith(ext)));
}

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceUpstreamPcsDocs(value, routeByTag) {
  if (typeof value === 'string') {
    for (const [tag, url] of routeByTag) {
      const slug = tag.slice(3);
      const bad = [
        `https://webawesome.com/docs/components/${slug}`,
        `https://webawesome.com/docs/components/${tag}`,
        `${PAGES_BASE_URL}/components/${slug}`,
      ];
      if (bad.some(prefix => value.startsWith(prefix)) && !value.startsWith(url)) return url;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map(item => replaceUpstreamPcsDocs(item, routeByTag));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) out[key] = replaceUpstreamPcsDocs(item, routeByTag);
    return out;
  }
  return value;
}

/** Rewrites CEM, web-types and VS Code metadata with fork identity and canonical PCS URLs. */
export function rewriteMetadata(dir, { config, version }) {
  const tags = config.components ?? [];
  const routeByTag = new Map(
    pagesRoutes(config)
      .filter(r => r.kind === 'component')
      .map(r => [r.tag, r.url]),
  );
  const errors = [];

  const cemPath = path.join(dir, 'custom-elements.json');
  const cem = readJsonFile(cemPath, errors);
  if (cem) {
    cem.package = {
      ...(cem.package ?? {}),
      name: PACKAGE_NAME,
      version,
      description: 'PerunCS Web Awesome: Web Awesome Core with wa-pcs-* components.',
      author: 'PerunCS',
      homepage: `${PAGES_BASE_URL}/`,
      license: 'MIT',
    };
    cem.modules = (cem.modules ?? []).map(mod => ({
      ...mod,
      declarations: (mod.declarations ?? []).map(decl => {
        let next = replaceUpstreamPcsDocs(decl, routeByTag);
        if (next.customElement && tags.includes(next.tagName)) {
          next = { ...next, documentation: canonicalComponentUrl(next.tagName) };
        }
        return next;
      }),
    }));
    writeJsonFile(cemPath, cem);
  }

  const webTypesPath = path.join(dir, 'web-types.json');
  const webTypes = readJsonFile(webTypesPath, errors);
  if (webTypes) {
    webTypes.name = PACKAGE_NAME;
    if (/^\d+\.\d+\.\d+/.test(String(webTypes.version ?? ''))) webTypes.version = version;
    for (const element of webTypes.contributions?.html?.elements ?? []) {
      if (tags.includes(element.name)) {
        element['doc-url'] = canonicalComponentUrl(element.name);
      }
    }
    writeJsonFile(webTypesPath, webTypes);
  }

  const vscodePath = path.join(dir, 'vscode.html-custom-data.json');
  const vscode = readJsonFile(vscodePath, errors);
  if (vscode) {
    for (const tag of vscode.tags ?? []) {
      if (tags.includes(tag.name)) tag.url = canonicalComponentUrl(tag.name);
    }
    writeJsonFile(vscodePath, vscode);
  }

  return errors;
}

function buildStagedPackageJson(source, config, version) {
  const pkg = { ...source };
  delete pkg.scripts;
  delete pkg.devDependencies;
  delete pkg['lint-staged'];
  pkg.name = PACKAGE_NAME;
  pkg.version = version;
  pkg.description = 'PerunCS Web Awesome: Web Awesome Core with wa-pcs-* components.';
  pkg.homepage = `${PAGES_BASE_URL}/`;
  pkg.author = 'PerunCS (fork of Web Awesome by Fonticons, Inc.)';
  pkg.license = 'MIT';
  pkg.repository = { type: 'git', url: 'git+https://github.com/peruncs/webawesome.git' };
  pkg.bugs = { url: `${REPO_URL}/issues` };
  pkg.publishConfig = { access: 'public' };
  pkg.jsdelivr = './dist-cdn/webawesome.loader.js';
  pkg.files = [
    'README.md',
    'LICENSE.md',
    'LICENSE-PERUNCS.md',
    'NOTICE.md',
    'custom-elements.json',
    'dist',
    'dist-cdn',
  ];
  return pkg;
}

function rewritePcsDocsUrls(text, config) {
  let out = String(text);
  for (const route of pagesRoutes(config)) {
    if (route.kind !== 'component') continue;
    const slug = route.slug;
    out = out.replace(
      new RegExp(`https?://(?:www\\.)?webawesome\\.com/docs/components/${escapeRegExp(slug)}(?![a-z0-9-])`, 'g'),
      route.url,
    );
    out = out.replace(
      new RegExp(`${escapeRegExp(PAGES_BASE_URL)}/components/${escapeRegExp(slug)}(?!/)`, 'g'),
      route.url,
    );
  }
  return out;
}

function stageSkillsTree(targetDir, { repoRoot, config }) {
  const skillsDir = path.join(targetDir, 'skills');
  rmSync(skillsDir, { recursive: true, force: true });
  const upstreamSkills = path.join(repoRoot, 'packages/webawesome/dist/skills');

  for (const skillName of ['webawesome', 'webawesome-design']) {
    const sourceRefs = path.join(upstreamSkills, skillName, 'references');
    if (!existsSync(sourceRefs)) continue;
    cpSync(sourceRefs, path.join(skillsDir, skillName, 'references'), { recursive: true });

    if (skillName === 'webawesome') {
      const choosing = path.join(skillsDir, skillName, 'references', 'choosing-components.md');
      if (existsSync(choosing))
        writeFileSync(choosing, readFileSync(path.join(repoRoot, 'peruncs/skills/choosing-components.md'), 'utf8'));
    }

    const templateRel = `peruncs/skills/templates/${skillName}/SKILL.md`;
    const template = readFileSync(path.join(repoRoot, templateRel), 'utf8');
    const rendered = renderReleaseText(template, config);
    writeFileSync(path.join(skillsDir, skillName, 'SKILL.md'), rewritePcsDocsUrls(rendered, config));
  }
}

export async function stageRelease(options = {}) {
  const { repoRoot = defaultRepoRoot(), outDir = DEFAULT_STAGE_DIR, allowEmptyComponents = false } = options;
  const loaded = loadReleaseConfig(repoRoot);
  const validation = validateReleaseConfig(loaded.config, { repoRoot, allowEmptyComponents });
  if (!validation.ok) throw new Error(`Release config invalid:\n${validation.errors.join('\n')}`);
  const { config, version, tag } = validation;
  const pkgDir = path.join(repoRoot, 'packages/webawesome');

  for (const rel of ['dist/webawesome.js', 'dist-cdn/webawesome.js', 'dist/custom-elements.json', 'dist/llms.txt']) {
    if (!existsSync(path.join(pkgDir, rel))) throw new Error(`Missing build output ${rel}; run npm run build first`);
  }

  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  cpSync(path.join(pkgDir, 'dist'), path.join(outDir, 'dist'), { recursive: true });
  cpSync(path.join(pkgDir, 'dist-cdn'), path.join(outDir, 'dist-cdn'), { recursive: true });

  const sourcePkg = readJsonFile(path.join(pkgDir, 'package.json'));
  writeJsonFile(path.join(outDir, 'package.json'), buildStagedPackageJson(sourcePkg, config, version));
  writeFileSync(
    path.join(outDir, 'README.md'),
    rewritePcsDocsUrls(
      renderReleaseText(readFileSync(path.join(repoRoot, 'peruncs/README.md'), 'utf8'), config),
      config,
    ),
  );
  cpSync(path.join(pkgDir, 'LICENSE.md'), path.join(outDir, 'LICENSE.md'));
  cpSync(path.join(repoRoot, 'peruncs/LICENSE-PERUNCS.md'), path.join(outDir, 'LICENSE-PERUNCS.md'));
  writeFileSync(
    path.join(outDir, 'NOTICE.md'),
    renderReleaseText(readFileSync(path.join(repoRoot, 'peruncs/NOTICE.md'), 'utf8'), config),
  );

  for (const tree of ['dist', 'dist-cdn']) {
    const treeDir = path.join(outDir, tree);
    stageSkillsTree(treeDir, { repoRoot, config });

    const llms = path.join(treeDir, 'llms.txt');
    if (existsSync(llms))
      writeFileSync(llms, rewritePcsDocsUrls(rewriteUpstreamText(readFileSync(llms, 'utf8'), config), config));
    for (const rel of textFilesUnder(path.join(treeDir, 'skills'), ['.md', '.txt', '.json', '.html'])) {
      const file = path.join(treeDir, 'skills', rel);
      writeFileSync(file, rewritePcsDocsUrls(rewriteUpstreamText(readFileSync(file, 'utf8'), config), config));
    }
    const metadataErrors = rewriteMetadata(treeDir, { config, version });
    if (metadataErrors.length) throw new Error(metadataErrors.join('\n'));
  }
  cpSync(path.join(outDir, 'dist/custom-elements.json'), path.join(outDir, 'custom-elements.json'));

  const check = await checkStagedRelease({
    dir: outDir,
    repoRoot,
    allowEmptyComponents,
    skipBuildVerify: options.skipBuildVerify,
  });
  if (!check.ok) throw new Error(`Staged release failed --check:\n${check.errors.join('\n')}`);
  return { outDir, version, tag, errors: [], warnings: check.warnings };
}

function parseExpectedReferences(repoRoot) {
  const readme = readFileSync(path.join(repoRoot, 'peruncs/skills/README.md'), 'utf8');
  const section = { 'webawesome references': [], 'webawesome-design references': [] };
  let current = null;
  for (const line of readme.split('\n')) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      current = heading[1] in section ? heading[1] : null;
      continue;
    }
    if (!current) continue;
    const item = line.match(/^-\s+([^\s]+)\s*$/);
    if (item) section[current].push(item[1]);
  }
  return section;
}

function stripCode(markdown) {
  return markdown.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
}

function parseFrontmatter(markdown) {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const fields = {};
  for (const line of match[1].split('\n')) {
    const kv = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);
    if (kv) fields[kv[1]] = kv[2].trim();
  }
  return fields;
}

export function markdownHygieneErrors(text, label) {
  const errors = [];
  if (/https?:\/\/(?:www\.)?webawesome\.com\/docs\/components\/pcs-[a-z0-9-]+/i.test(text)) {
    errors.push(`${label}: contains an upstream Web Awesome docs URL for a PerunCS component`);
  }
  const withoutCode = stripCode(text);
  for (const line of withoutCode.split('\n')) {
    if (/\\[\[\]()_*#`]/.test(line)) {
      errors.push(`${label}: contains backslash-escaped Markdown`);
      break;
    }
  }
  return errors;
}

function checkSkillMarkdown(file, { version, errors, warnings }, stagedSkillsDir) {
  const text = readFileSync(file, 'utf8');
  const rel = path.relative(stagedSkillsDir, file).split(path.sep).join('/');
  if (text.includes('{{')) errors.push(`${rel}: unresolved {{...}} placeholder`);
  if ((text.match(/\n/g) ?? []).length + 1 > 500 && rel.endsWith('SKILL.md'))
    warnings.push(`${rel}: more than 500 lines`);
  if (Buffer.byteLength(text) > 100 * 1024) warnings.push(`${rel}: larger than 100 KiB`);
  if (rel.endsWith('SKILL.md') && Buffer.byteLength(text) > 24 * 1024) warnings.push(`${rel}: larger than 24 KiB`);
  for (const [i, line] of text.split('\n').entries()) {
    if (line.length > 2000) errors.push(`${rel}:${i + 1}: line is longer than 2,000 characters`);
  }
  if (/cloudsmith/i.test(text)) errors.push(`${rel}: contains Cloudsmith instructions`);
  if (/npm\s+(?:install|login|adduser)[^\n]*webawesome-pro/i.test(text))
    errors.push(`${rel}: contains Pro install/auth instructions`);
  if (rel.endsWith('/SKILL.md')) {
    const fm = parseFrontmatter(text);
    if (!fm) errors.push(`${rel}: missing YAML frontmatter`);
    else {
      for (const key of ['name', 'description', 'license'])
        if (!fm[key]) errors.push(`${rel}: frontmatter missing ${key}`);
      const metaVersion = text.match(/^\s+version:\s*"?([^"\n]+)"?\s*$/m)?.[1];
      if (metaVersion !== version)
        errors.push(`${rel}: frontmatter metadata.version is ${JSON.stringify(metaVersion)}, expected ${version}`);
      if (!text.includes(`homepage: ${PAGES_BASE_URL}/`))
        errors.push(`${rel}: frontmatter homepage is not the Pages URL`);
      if (!text.includes(`repository: ${REPO_URL}`))
        errors.push(`${rel}: frontmatter repository is not the fork repository`);
    }
  }
  if (text.includes('dist-cdn/dist-cdn')) errors.push(`${rel}: contains duplicate dist-cdn segment`);
  errors.push(...markdownHygieneErrors(text, rel));
  if ((text.match(/size=(?:"|')(?:small|medium|large)(?:"|')/g) ?? []).length > 0) {
    errors.push(`${rel}: uses deprecated size value`);
  }

  const stripped = stripCode(text);
  const linkRe = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let match;
  while ((match = linkRe.exec(stripped))) {
    let target = match[1].replace(/^<|>$/g, '');
    if (/^(https?:|mailto:|tel:|#)/i.test(target)) continue;
    target = target.split('#')[0].split('?')[0];
    if (!target) continue;
    let decoded;
    try {
      decoded = decodeURIComponent(target);
    } catch {
      decoded = target;
    }
    if (decoded.endsWith('/')) {
      errors.push(`${rel}: relative link points to a directory: ${target}`);
      continue;
    }
    const resolved = path.resolve(path.dirname(file), decoded);
    const inside = resolved === stagedSkillsDir || resolved.startsWith(`${stagedSkillsDir}${path.sep}`);
    if (!inside) errors.push(`${rel}: relative link escapes staged skills: ${target}`);
    else if (!existsSync(resolved) || !statSync(resolved).isFile())
      errors.push(`${rel}: relative link target is missing: ${target}`);
  }
}

/** Finds `wa-*` tags and attributes in example markup that the manifest does not know. */
export function markupErrors(text, { label, byTag }) {
  const errors = [];
  const globalAttrs = new Set([
    'class',
    'id',
    'style',
    'slot',
    'part',
    'exportparts',
    'lang',
    'dir',
    'hidden',
    'title',
    'role',
    'tabindex',
    'for',
    'href',
    'target',
  ]);
  const tagRe = /<(wa-[a-z0-9-]+)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let match;
  while ((match = tagRe.exec(text))) {
    const tag = match[1];
    const attrs = match[2];
    const decl = byTag.get(tag);
    if (!decl) {
      errors.push(`${label}: unknown tag <${tag}>`);
      continue;
    }
    const knownAttrs = new Set((decl.attributes ?? []).map(attr => attr.name));
    const knownProps = new Set(
      (decl.members ?? []).filter(m => m.kind === 'field' || m.kind === 'property').map(m => m.name),
    );
    const attrRe = /([^\s=<>/]+)(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/g;
    let attrMatch;
    while ((attrMatch = attrRe.exec(attrs))) {
      const name = attrMatch[1];
      if (!name || name === '/') continue;
      if (name.startsWith('@') || name.startsWith(':') || name.startsWith('.') || name.startsWith('?')) continue;
      if (name.startsWith('aria-') || name.startsWith('data-') || globalAttrs.has(name)) continue;
      if (!knownAttrs.has(name) && !knownProps.has(name)) {
        errors.push(`${label}: <${tag}> has unknown attribute ${name}`);
      }
    }
  }
  return errors;
}

function checkSelectionGuide(file, cem, errors) {
  const text = readFileSync(file, 'utf8');
  errors.push(...markdownHygieneErrors(text, 'choosing-components.md'));
  if (/\(Pro\)/.test(text)) errors.push(`${path.basename(file)}: contains (Pro) rows`);
  const declarations = [];
  for (const mod of cem?.modules ?? []) {
    for (const decl of mod.declarations ?? []) if (decl.customElement) declarations.push(decl);
  }
  const byTag = new Map(declarations.map(decl => [decl.tagName, decl]));
  errors.push(...markupErrors(text, { label: 'choosing-components.md', byTag }));
  for (const tag of byTag.keys()) {
    if (!tag.startsWith('wa-pcs-')) continue;
    if (!text.includes(`<${tag}`)) errors.push(`choosing-components.md: missing PerunCS component <${tag}>`);
  }
}

export function checkExamplesResolve(text, { label, version, cdnDir, errors }) {
  const re = /https:\/\/cdn\.jsdelivr\.net\/npm\/@peruncs\/webawesome@([^/\s"'`)]+)\/dist-cdn\/([^\s"'`)<>\]]+)/g;
  let match;
  while ((match = re.exec(text))) {
    const [, foundVersion, rawRel] = match;
    if (foundVersion !== version) {
      errors.push(`${label}: stale CDN version ${foundVersion} in ${match[0]}`);
      continue;
    }
    const rel = decodeURIComponent(rawRel.split('?')[0].split('#')[0]).replace(/\/$/, '');
    if (!rel || rel === 'dist-cdn') continue;
    if (!existsSync(path.join(cdnDir, rel))) errors.push(`${label}: CDN example does not resolve in dist-cdn: ${rel}`);
  }
}

/** Checks local href/src values in built Pages files, including the /webawesome/ project base path. */
export function pagesLinkErrors(pagesDir, config) {
  const errors = [];
  const basePath = new URL(PAGES_BASE_URL).pathname.replace(/\/$/, '');
  const routes = pagesRoutes(config);

  const resolveWithinBase = (within, rawPath) => {
    const segments = within.split('/').filter(Boolean);
    for (const rawSegment of rawPath.split('/')) {
      if (!rawSegment || rawSegment === '.') continue;
      if (rawSegment === '..') {
        if (segments.length === 0) return null;
        segments.pop();
        continue;
      }
      let segment;
      try {
        segment = decodeURIComponent(rawSegment);
      } catch {
        return null;
      }
      if (!segment || segment === '.' || segment === '..' || segment.includes('/') || segment.includes('\\'))
        return null;
      segments.push(segment);
    }
    return `/${segments.join('/')}${rawPath.endsWith('/') ? '/' : ''}`;
  };

  for (const route of routes) {
    const file = path.join(pagesDir, route.file);
    if (!existsSync(file) || statSync(file).size === 0) continue;
    const routePath = new URL(route.url).pathname;
    const within = routePath.slice(basePath.length) || '/';
    const html = readFileSync(file, 'utf8')
      .replace(/<script\b([^>]*)>[\s\S]*?<\/script>/gi, '<script$1></script>')
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
    const attrRe = /\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi;
    let match;
    while ((match = attrRe.exec(html))) {
      const raw = (match[1] ?? match[2] ?? '').trim().replace(/&amp;/g, '&');
      if (!raw || raw.startsWith('#') || raw.startsWith('//')) continue;
      if (/^[a-z][a-z0-9+.-]*:/i.test(raw)) continue;
      const pathOnly = raw.split('#')[0].split('?')[0];
      if (!pathOnly) continue;
      let target;
      if (pathOnly.startsWith('/')) {
        if (pathOnly === basePath || pathOnly === `${basePath}/`) target = '/';
        else if (pathOnly.startsWith(`${basePath}/`)) target = resolveWithinBase('/', pathOnly.slice(basePath.length));
        else target = null;
      } else {
        target = resolveWithinBase(within, pathOnly);
      }
      if (target === null) {
        errors.push(`${route.file}: link ${JSON.stringify(raw)} escapes the Pages base path ${basePath}/`);
        continue;
      }
      const rel = target.replace(/^\//, '');
      const candidates =
        target.endsWith('/') || target === '/' ? [`${rel}index.html`] : [rel, `${rel}/index.html`, `${rel}.html`];
      if (
        !candidates.some(candidate => {
          const full = path.join(pagesDir, candidate);
          return existsSync(full) && statSync(full).isFile();
        })
      ) {
        errors.push(`${route.file}: link ${JSON.stringify(raw)} does not resolve in the Pages output`);
      }
    }
  }
  return errors;
}

export async function checkStagedRelease(options = {}) {
  const {
    dir,
    repoRoot = defaultRepoRoot(),
    allowEmptyComponents = false,
    skipBuildVerify = false,
    pagesDir = null,
  } = options;
  const errors = [];
  const warnings = [];
  if (!dir || !existsSync(dir)) return { ok: false, errors: [`Staged directory not found: ${dir}`], warnings };

  const loaded = loadReleaseConfig(repoRoot);
  const validation = validateReleaseConfig(loaded.config, { repoRoot, allowEmptyComponents });
  if (!validation.ok) return { ok: false, errors: validation.errors, warnings };
  const { config, version } = validation;
  const tags = config.components ?? [];
  const routeByTag = new Map(
    pagesRoutes(config)
      .filter(r => r.kind === 'component')
      .map(r => [r.tag, r.url]),
  );

  const pkgPath = path.join(dir, 'package.json');
  if (!existsSync(pkgPath)) errors.push('package.json is missing');
  else {
    const pkg = readJsonFile(pkgPath, errors);
    if (pkg) {
      if (pkg.name !== PACKAGE_NAME) errors.push(`package.json name must be ${PACKAGE_NAME}`);
      if (pkg.version !== version) errors.push(`package.json version must be ${version}`);
      if (pkg.scripts && Object.keys(pkg.scripts).length > 0) errors.push('package.json still has source-only scripts');
      if (pkg.devDependencies && Object.keys(pkg.devDependencies).length > 0)
        errors.push('package.json still has devDependencies');
      if (pkg.repository?.url !== 'git+https://github.com/peruncs/webawesome.git')
        errors.push('package.json repository is not the fork repository');
      if (pkg.homepage !== `${PAGES_BASE_URL}/`) errors.push('package.json homepage is not the Pages URL');
      if (pkg.publishConfig?.access !== 'public') errors.push('package.json publishConfig.access must be public');
      if (pkg.jsdelivr !== './dist-cdn/webawesome.loader.js') {
        errors.push('package.json jsdelivr must point to ./dist-cdn/webawesome.loader.js');
      } else if (!existsSync(path.join(dir, 'dist-cdn/webawesome.loader.js'))) {
        errors.push('package.json jsdelivr target dist-cdn/webawesome.loader.js is missing');
      }
      const files = new Set(pkg.files ?? []);
      for (const needed of [
        'README.md',
        'LICENSE.md',
        'LICENSE-PERUNCS.md',
        'NOTICE.md',
        'custom-elements.json',
        'dist',
        'dist-cdn',
      ]) {
        if (!files.has(needed)) errors.push(`package.json files is missing ${needed}`);
      }
    }
  }

  for (const rel of ['README.md', 'LICENSE.md', 'LICENSE-PERUNCS.md', 'NOTICE.md', 'custom-elements.json']) {
    if (!existsSync(path.join(dir, rel))) errors.push(`${rel} is missing`);
  }
  const rootCemPath = path.join(dir, 'custom-elements.json');
  if (existsSync(rootCemPath)) {
    const rootCem = readJsonFile(rootCemPath, errors);
    const distCemPath = path.join(dir, 'dist/custom-elements.json');
    if (rootCem) {
      if (rootCem.package?.name !== PACKAGE_NAME)
        errors.push('custom-elements.json package.name is not ' + PACKAGE_NAME);
      if (rootCem.package?.version !== version) errors.push(`custom-elements.json package.version is not ${version}`);
    }
    if (rootCem && existsSync(distCemPath)) {
      if (readFileSync(rootCemPath, 'utf8') !== readFileSync(distCemPath, 'utf8')) {
        errors.push('root custom-elements.json differs from dist/custom-elements.json');
      }
    }
  }
  if (
    existsSync(path.join(dir, 'LICENSE.md')) &&
    !readFileSync(path.join(dir, 'LICENSE.md'), 'utf8').includes('2025 Fonticons')
  ) {
    errors.push('LICENSE.md does not contain the upstream 2025 Fonticons license');
  }
  if (
    existsSync(path.join(dir, 'LICENSE-PERUNCS.md')) &&
    !readFileSync(path.join(dir, 'LICENSE-PERUNCS.md'), 'utf8').includes('PerunCS')
  ) {
    errors.push('LICENSE-PERUNCS.md does not contain the PerunCS license');
  }
  if (
    existsSync(path.join(dir, 'NOTICE.md')) &&
    !readFileSync(path.join(dir, 'NOTICE.md'), 'utf8').includes('2023 Fonticons')
  ) {
    errors.push('NOTICE.md does not contain the upstream 2023 Fonticons notice');
  }

  if (!skipBuildVerify) {
    const originalLog = console.log;
    console.log = () => {};
    let build;
    try {
      build = await verifyBuild({
        repoRoot,
        packageDir: dir,
        config,
        allowEmptyComponents,
        skipImport: !existsSync(path.join(dir, 'node_modules')),
      });
    } finally {
      console.log = originalLog;
    }
    errors.push(...build.errors);
    warnings.push(...build.warnings);
  }

  const expectedRefs = parseExpectedReferences(repoRoot);
  let expectedSkillsTree = null;

  for (const tree of ['dist', 'dist-cdn']) {
    const treeDir = path.join(dir, tree);
    if (!existsSync(treeDir)) {
      errors.push(`${tree} is missing`);
      continue;
    }
    const cem = readJsonFile(path.join(treeDir, 'custom-elements.json'), errors);
    if (cem) {
      if (cem.package?.name !== PACKAGE_NAME)
        errors.push(`${tree}/custom-elements.json package.name is not ${PACKAGE_NAME}`);
      if (cem.package?.version !== version)
        errors.push(`${tree}/custom-elements.json package.version is not ${version}`);
      const declarations = [];
      for (const mod of cem.modules ?? []) {
        for (const decl of mod.declarations ?? []) if (decl.customElement) declarations.push(decl);
      }
      const byTag = new Map(declarations.map(decl => [decl.tagName, decl]));
      for (const tag of tags) {
        const decl = byTag.get(tag);
        if (!decl) {
          errors.push(`${tree}/custom-elements.json is missing ${tag}`);
          continue;
        }
        if (decl.documentation !== canonicalComponentUrl(tag)) {
          errors.push(`${tree}/custom-elements.json <${tag}> documentation is not ${canonicalComponentUrl(tag)}`);
        }
        if (!routeByTag.has(tag)) errors.push(`No Pages route for ${tag}`);
      }
      const coreDecls = declarations.filter(d => !String(d.tagName ?? '').startsWith('wa-pcs-'));
      for (const decl of coreDecls) {
        const doc = String(decl.documentation ?? '');
        if (doc.includes('peruncs.github.io')) {
          errors.push(`${tree}/custom-elements.json rewrote Core docs URL for <${decl.tagName}>`);
        }
      }
      if (!coreDecls.some(d => String(d.documentation ?? '').includes('webawesome.com'))) {
        errors.push(`${tree}/custom-elements.json lost Core documentation URLs`);
      }
    }

    const webTypes = readJsonFile(path.join(treeDir, 'web-types.json'), errors);
    if (webTypes) {
      if (webTypes.name !== PACKAGE_NAME) errors.push(`${tree}/web-types.json name is not ${PACKAGE_NAME}`);
      if (/^\d+\.\d+\.\d+/.test(String(webTypes.version ?? '')) && webTypes.version !== version) {
        errors.push(`${tree}/web-types.json version is not ${version}`);
      }
      for (const element of webTypes.contributions?.html?.elements ?? []) {
        if (tags.includes(element.name) && element['doc-url'] !== canonicalComponentUrl(element.name)) {
          errors.push(`${tree}/web-types.json <${element.name}> doc-url is not canonical`);
        }
        if (!tags.includes(element.name) && String(element['doc-url'] ?? '').includes('peruncs.github.io')) {
          errors.push(`${tree}/web-types.json rewrote Core doc-url for <${element.name}>`);
        }
      }
    }

    const vscode = readJsonFile(path.join(treeDir, 'vscode.html-custom-data.json'), errors);
    if (vscode) {
      for (const entry of vscode.tags ?? []) {
        if (tags.includes(entry.name) && entry.url !== canonicalComponentUrl(entry.name)) {
          errors.push(`${tree}/vscode.html-custom-data.json <${entry.name}> url is not canonical`);
        }
        if (!tags.includes(entry.name) && String(entry.url ?? '').includes('peruncs.github.io')) {
          errors.push(`${tree}/vscode.html-custom-data.json rewrote Core url for <${entry.name}>`);
        }
      }
    }

    const llmsPath = path.join(treeDir, 'llms.txt');
    if (existsSync(llmsPath)) {
      const llms = readFileSync(llmsPath, 'utf8');
      if (/\{\{/.test(llms)) errors.push(`${tree}/llms.txt has unresolved placeholders`);
      if (llms.includes('ka-f.webawesome.com')) errors.push(`${tree}/llms.txt still points to the upstream CDN host`);
      if (llms.includes('dist-cdn/dist-cdn')) errors.push(`${tree}/llms.txt has duplicate dist-cdn`);
      if (!llms.includes(`https://cdn.jsdelivr.net/npm/${PACKAGE_NAME}@${version}/dist-cdn/`)) {
        errors.push(`${tree}/llms.txt does not contain the fork CDN URL`);
      }
      for (const tag of tags) if (!llms.includes(tag)) errors.push(`${tree}/llms.txt does not mention ${tag}`);
      if (/cloudsmith/i.test(llms)) errors.push(`${tree}/llms.txt contains Cloudsmith instructions`);
      errors.push(...markdownHygieneErrors(llms, `${tree}/llms.txt`));
      if (/npm\s+install\s+@awesome\.me\/webawesome/.test(llms))
        errors.push(`${tree}/llms.txt still contains an upstream npm install`);
      checkExamplesResolve(llms, { label: `${tree}/llms.txt`, version, cdnDir: path.join(dir, 'dist-cdn'), errors });
    }

    const skillsDir = path.join(treeDir, 'skills');
    if (!existsSync(skillsDir)) {
      errors.push(`${tree}/skills is missing`);
      continue;
    }
    for (const skillName of ['webawesome', 'webawesome-design']) {
      const skillDir = path.join(skillsDir, skillName);
      const skillFile = path.join(skillDir, 'SKILL.md');
      const refsDir = path.join(skillDir, 'references');
      if (!existsSync(skillFile)) errors.push(`${tree}/skills/${skillName}/SKILL.md is missing`);
      if (!existsSync(refsDir)) {
        errors.push(`${tree}/skills/${skillName}/references is missing`);
        continue;
      }
      const actual = readdirSync(refsDir).sort(compareStrings);
      const expected = [...(expectedRefs[`${skillName} references`] ?? [])].sort(compareStrings);
      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        errors.push(
          `${tree}/skills/${skillName}/references tree ${JSON.stringify(actual)} does not match expected ${JSON.stringify(expected)}`,
        );
      }
      for (const rel of walkFiles(skillDir).filter(f => f.endsWith('.md'))) {
        const file = path.join(skillDir, rel);
        checkSkillMarkdown(file, { version, errors, warnings }, skillsDir);
        checkExamplesResolve(readFileSync(file, 'utf8'), {
          label: `${tree}/skills/${skillName}/${rel}`,
          version,
          cdnDir: path.join(dir, 'dist-cdn'),
          errors,
        });
      }
      const refsSnapshot = walkFiles(refsDir).map(rel => [rel, readFileSync(path.join(refsDir, rel), 'utf8')]);
      if (skillName === 'webawesome') expectedSkillsTree = expectedSkillsTree ?? refsSnapshot;
    }

    const guideFile = path.join(skillsDir, 'webawesome/references/choosing-components.md');
    if (cem && existsSync(guideFile)) checkSelectionGuide(guideFile, cem, errors);
  }

  const readmePath = path.join(dir, 'README.md');
  if (existsSync(readmePath)) {
    const readme = readFileSync(readmePath, 'utf8');
    if (readme.includes('{{')) errors.push('README.md has unresolved placeholders');
    if (readme.includes('dist-cdn/dist-cdn')) errors.push('README.md has duplicate dist-cdn');
    checkExamplesResolve(readme, { label: 'README.md', version, cdnDir: path.join(dir, 'dist-cdn'), errors });
    for (const tag of tags) if (!readme.includes(tag)) errors.push(`README.md does not mention ${tag}`);
  }

  if (pagesDir) {
    for (const route of pagesRoutes(config)) {
      if (!existsSync(path.join(pagesDir, route.file))) errors.push(`Pages output is missing route ${route.file}`);
    }
    errors.push(...pagesLinkErrors(pagesDir, config));
  }

  return { ok: errors.length === 0, errors, warnings, version };
}

function parseArgs(argv) {
  const args = {
    repoRoot: defaultRepoRoot(),
    outDir: DEFAULT_STAGE_DIR,
    check: false,
    pagesDir: null,
    allowEmptyComponents: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--repo-root') args.repoRoot = path.resolve(argv[++i] ?? '');
    else if (arg === '--out' || arg === '--dir') args.outDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--check') args.check = true;
    else if (arg === '--pages-dir') args.pagesDir = path.resolve(argv[++i] ?? '');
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
        'Usage: node peruncs/scripts/stage-release.mjs [--out DIR] [--check] [--pages-dir DIR] [--allow-empty-components] [--json]',
      );
      process.exit(0);
    }
    let result;
    if (args.check) {
      const check = await checkStagedRelease({
        dir: args.outDir,
        repoRoot: args.repoRoot,
        allowEmptyComponents: args.allowEmptyComponents,
        pagesDir: args.pagesDir,
      });
      result = { outDir: args.outDir, ...check };
    } else {
      const staged = await stageRelease(args);
      result = { ...staged, ok: true };
    }
    if (args.json) console.log(JSON.stringify(result, null, 2));
    else if (result.ok) {
      console.log(`Staged release OK: ${PACKAGE_NAME}@${result.version} -> ${result.outDir}`);
      for (const warning of result.warnings ?? []) console.warn(`  warning: ${warning}`);
    } else {
      console.error(`Staged release check failed with ${result.errors.length} error(s):`);
      for (const error of result.errors) console.error(`  - ${error}`);
      for (const warning of result.warnings ?? []) console.error(`  warning: ${warning}`);
    }
    process.exit(result.ok ? 0 : 1);
  } catch (error) {
    console.error(String(error?.stack ?? error));
    process.exit(1);
  }
}
