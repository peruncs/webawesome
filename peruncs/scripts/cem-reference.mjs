// Renders the API reference of a component from the custom elements manifest. The JSDoc of the source is the only place
// where the API is described, so the pages cannot drift from it.

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const typeText = type => (typeof type === 'string' ? type : (type?.text ?? ''));

const code = value => (value ? `<code>${escapeHtml(value)}</code>` : '');

/** JSDoc text: line breaks are only wrapping, and backticks mark code. */
const text = value =>
  escapeHtml(value)
    .replace(/\s*\n\s*/g, ' ')
    .replace(/`([^`]+)`/g, '<code>$1</code>');

function section(title, headers, rows) {
  if (rows.length === 0) return '';

  const cells = (tag, row) => `<tr>${row.map(cell => `<${tag}>${cell}</${tag}>`).join('')}</tr>`;
  const id = `api-${title.toLowerCase().replace(/ /g, '-')}`;

  return `<h3 id="${id}">${title}</h3>
<div class="table-wrap"><table><thead>${cells('th', headers)}</thead><tbody>${rows.map(row => cells('td', row)).join('')}</tbody></table></div>`;
}

const named = (entries, nameOf = entry => entry.name) =>
  (entries ?? []).map(entry => [code(nameOf(entry)), text(entry.description)]);

const isPublic = member => !member.static && !['private', 'protected'].includes(member.privacy);

/** The public API of a component that lacks a description or a type. Members of Core's base classes are not ours. */
export function undocumentedApi(decl) {
  const members = (decl.members ?? []).filter(isPublic);
  const entries = [
    members,
    decl.attributes,
    decl.events,
    decl.slots,
    decl.cssParts,
    decl.cssStates,
    decl.cssProperties,
  ];
  const incomplete = entry => !entry.description?.trim() || (entry.kind === 'field' && !typeText(entry.type));

  return entries
    .flatMap(list => list ?? [])
    .filter(entry => !entry.inheritedFrom && incomplete(entry))
    .map(entry => entry.name || '(default slot)');
}

/** The generated API reference of one component page. */
export function renderCemReference(decl) {
  // Members without a description are the machinery of Core's base classes, see `undocumentedApi()`.
  const members = (decl.members ?? []).filter(member => isPublic(member) && member.description?.trim());
  const attributes = new Map((decl.attributes ?? []).map(attribute => [attribute.fieldName, attribute.name]));
  const properties = members.filter(member => member.kind === 'field');
  const methods = members.filter(member => member.kind === 'method');
  const parameters = method =>
    (method.parameters ?? []).map(({ name, optional, type }) => `${name}${optional ? '?' : ''}: ${typeText(type)}`);

  return `<section class="manifest-reference">
<h2 id="api-reference">API reference</h2>
${[
  section(
    'Attributes and properties',
    ['Property', 'Attribute', 'Type', 'Default', 'Description'],
    properties.map(({ name, type, default: initial, description, readonly }) => [
      code(name),
      attributes.has(name) ? code(attributes.get(name)) : readonly ? 'read-only' : 'property only',
      code(typeText(type)),
      code(initial),
      text(description),
    ]),
  ),
  section(
    'Methods',
    ['Method', 'Returns', 'Description'],
    methods.map(method => [
      code(`${method.name}(${parameters(method).join(', ')})`),
      code(typeText(method.return?.type)),
      text(method.description),
    ]),
  ),
  section(
    'Events',
    ['Event', 'Detail', 'Description'],
    (decl.events ?? []).map(({ name, type, description }) => [
      code(name),
      // Native events have their own class as type, which says nothing about a detail.
      code(/Event$/.test(typeText(type)) ? '' : typeText(type)) || 'none',
      text(description),
    ]),
  ),
  section(
    'Slots',
    ['Slot', 'Description'],
    named(decl.slots, slot => slot.name || '(default)'),
  ),
  section('CSS parts', ['Part', 'Description'], named(decl.cssParts)),
  section(
    'Custom states',
    ['State', 'Description'],
    named(decl.cssStates, state => `:state(${state.name})`),
  ),
].join('\n')}
</section>`;
}
