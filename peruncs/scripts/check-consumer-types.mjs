// Compiles component, event, helper and React wrapper imports from the installed consumer package
// with strict TypeScript settings, then checks the package declarations with skipLibCheck disabled.
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { defaultRepoRoot, loadReleaseConfig } from './release-config.mjs';

function parseArgs(argv) {
  const args = { consumerDir: null, json: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--consumer-dir') args.consumerDir = path.resolve(argv[++i] ?? '');
    else if (arg === '--json') args.json = true;
    else if (arg === '--help' || arg === '-h') args.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return args;
}

const PROBE = `import { createElement } from 'react';
import WaPcsFileUpload from '@peruncs/webawesome/dist/components/pcs-file-upload/pcs-file-upload.js';
import { WaPcsCropApplyEvent } from '@peruncs/webawesome/dist/events/pcs-crop-apply.js';
import { WaPcsUploadProgressEvent } from '@peruncs/webawesome/dist/events/pcs-upload-progress.js';
import { createImagePrepare } from '@peruncs/webawesome/dist/utilities/pcs-image-prepare.js';
import { getPcsTranslation, registerPcsTranslation, type PcsLabels } from '@peruncs/webawesome/dist/utilities/pcs-localize.js';
import { PcsUploadError } from '@peruncs/webawesome/dist/utilities/pcs-upload.js';
import ReactWaPcsFileUpload from '@peruncs/webawesome/dist/react/pcs-file-upload/index.js';

const upload = document.querySelector<WaPcsFileUpload>('wa-pcs-file-upload');
if (!upload) throw new Error('Upload element not found');
upload.addEventListener('wa-pcs-upload-progress', event => {
  if (event instanceof WaPcsUploadProgressEvent) console.log(event.detail.loaded, event.detail.total);
});
upload.prepare = createImagePrepare({
  crop: { x: 0, y: 0, width: 1, height: 1 },
  variants: [{ name: 'thumb', maxWidth: 320, mimeType: 'image/webp', quality: 0.8 }],
});
const cropper = document.querySelector('wa-pcs-image-cropper');
cropper?.addEventListener('wa-pcs-crop-apply', event => {
  if (event instanceof WaPcsCropApplyEvent) console.log(event.detail.crop);
});
const labels: PcsLabels = { uploadStartAction: 'Start upload', presets: { today: 'Today' } };
registerPcsTranslation('fr', labels);
console.log(getPcsTranslation('fr')?.done);
const error = new PcsUploadError('http', { status: 503, retryAfterMs: 500 });
console.log(error.code, error.status, error.retryAfterMs);
console.log(WaPcsFileUpload, createElement(ReactWaPcsFileUpload, { label: 'Upload' }));
`;

function declarationProbe() {
  const components = loadReleaseConfig(defaultRepoRoot()).config.components ?? [];
  const imports = components.flatMap(tag => {
    const slug = tag.replace(/^wa-/, '');

    return [
      `import '@peruncs/webawesome/dist/components/${slug}/${slug}.js';`,
      `import '@peruncs/webawesome/dist/react/${slug}/index.js';`,
    ];
  });

  return [
    ...imports,
    "import '@peruncs/webawesome/dist/webawesome.js';",
    "import '@peruncs/webawesome/dist/events/pcs-crop-apply.js';",
    "import '@peruncs/webawesome/dist/utilities/pcs-image-prepare.js';",
    "import '@peruncs/webawesome/dist/utilities/pcs-localize.js';",
    "import '@peruncs/webawesome/dist/utilities/pcs-upload.js';",
  ].join('\n');
}

function formatDiagnostics(diagnostics) {
  return diagnostics.map(diagnostic => {
    const message = ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n');

    if (diagnostic.file && diagnostic.start !== undefined) {
      const { line, character } = diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start);

      return `${path.basename(diagnostic.file.fileName)}:${line + 1}:${character + 1} ${message}`;
    }

    return message;
  });
}

function compile(file, options) {
  const program = ts.createProgram([file], options);

  return formatDiagnostics(ts.getPreEmitDiagnostics(program));
}

export function checkConsumerTypes(consumerDir) {
  const packageDir = path.join(consumerDir, 'node_modules/@peruncs/webawesome');

  if (!existsSync(path.join(packageDir, 'package.json'))) {
    return { ok: false, errors: [`Installed package not found at ${packageDir}`] };
  }

  // Use a fresh directory so an existing consumer file with the same name is never overwritten or removed.
  const tempDir = mkdtempSync(path.join(consumerDir, '.pcs-consumer-types-'));
  const file = path.join(tempDir, 'strict-consumer-probe.ts');
  const declarationsFile = path.join(tempDir, 'declaration-probe.ts');

  try {
    writeFileSync(file, PROBE);
    writeFileSync(declarationsFile, declarationProbe());
    const baseOptions = {
      strict: true,
      noEmit: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
      lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
      types: [],
      jsx: ts.JsxEmit.ReactJSX,
    };
    const usageErrors = compile(file, { ...baseOptions, skipLibCheck: true });
    const declarationErrors = compile(declarationsFile, { ...baseOptions, skipLibCheck: false });
    const errors = [
      ...usageErrors.map(message => `usage: ${message}`),
      ...declarationErrors.map(message => `declarations: ${message}`),
    ];

    return { ok: errors.length === 0, errors, usageErrors, declarationErrors };
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node peruncs/scripts/check-consumer-types.mjs --consumer-dir DIR [--json]');
    return 0;
  }
  if (!args.consumerDir) throw new Error('--consumer-dir is required');
  const result = checkConsumerTypes(args.consumerDir);
  if (args.json) console.log(JSON.stringify(result, null, 2));
  else if (result.ok) console.log('Packed consumer strict TypeScript check OK');
  else console.error(result.errors.join('\n'));
  return result.ok ? 0 : 1;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    process.exit(await main());
  } catch (error) {
    console.error(String(error?.stack ?? error));
    process.exit(1);
  }
}

export { PROBE };
