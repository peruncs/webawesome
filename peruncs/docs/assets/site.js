// Scheme, theme and language switches, and an event log below each live example. The examples bring their own scripts.
const { cdnRoot, coreTranslations } = document.documentElement.dataset;

const schemeSelect = document.getElementById('scheme-select');

function applyScheme() {
  document.documentElement.classList.toggle('wa-dark', schemeSelect.value === 'dark');
  document.documentElement.classList.toggle('wa-light', schemeSelect.value === 'light');
}

schemeSelect.value = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
schemeSelect.addEventListener('change', applyScheme);
applyScheme();

// Core's themes other than the default apply through a class on <html>, with the palette that each theme imports.
const THEME_PALETTES = { awesome: 'bright', shoelace: 'shoelace' };

// webawesome.css brings the default theme, so only another theme adds a stylesheet, placed before webawesome.css.
document.getElementById('theme-select').addEventListener('change', event => {
  const theme = event.target.value;
  document.getElementById('theme')?.remove();
  if (theme !== 'default') {
    const link = Object.assign(document.createElement('link'), {
      id: 'theme',
      rel: 'stylesheet',
      href: `${cdnRoot}/styles/themes/${theme}.css`,
    });
    document.querySelector('link[href$="/styles/webawesome.css"]').before(link);
  }
  for (const [name, palette] of Object.entries(THEME_PALETTES)) {
    document.documentElement.classList.toggle(`wa-theme-${name}`, name === theme);
    document.documentElement.classList.toggle(`wa-palette-${palette}`, name === theme);
  }
});

const localeSelect = document.getElementById('locale-select');

localeSelect.addEventListener('change', async () => {
  const lang = localeSelect.value;
  const language = lang.split('-')[0];
  const direction = language === 'ar' ? 'rtl' : 'ltr';

  try {
    if (coreTranslations.split(' ').includes(language)) {
      await import(`${cdnRoot}/translations/${language}.js`);
    }
  } catch (error) {
    console.error(error);

    // The page stays in its language, so the switch goes back to it.
    if (localeSelect.value === lang) localeSelect.value = document.documentElement.lang;

    return;
  }

  // The visitor may have chosen another language during the import.
  if (localeSelect.value !== lang) return;

  document.documentElement.lang = lang;
  document.documentElement.dir = direction;

  for (const element of document.querySelectorAll('.demo [lang]')) {
    element.lang = lang;
  }
});

/** Event details hold files, errors and elements, which JSON would show as empty objects. */
function describe(key, value) {
  if (value instanceof File) return `${value.name} (${value.size} bytes)`;
  if (value instanceof Error) return value.message;
  if (value instanceof Node) return value.nodeName.toLowerCase();

  return value;
}

for (const demo of document.querySelectorAll('.demo')) {
  const output = demo.querySelector(':scope > output');
  const { component, events } = demo.dataset;

  const log = (name, detail) => {
    const text = detail ? JSON.stringify(detail, describe) : '';
    output.textContent = `${name} ${text.length > 240 ? `${text.slice(0, 240)}…` : text}`;
  };

  for (const name of events.split(' ').filter(Boolean)) {
    demo.addEventListener(name, event => {
      // Other elements in the example can emit events with the same name.
      if (event.target.localName === component) log(name, event.detail ?? { value: event.target.value });
    });
  }

  // Visitors can try native form submission, but nothing leaves the page.
  demo.addEventListener('submit', event => {
    event.preventDefault();
    log('submit (not sent)', [...new FormData(event.target)]);
  });
}
