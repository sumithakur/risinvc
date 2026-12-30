// What can be edited, in plain words. The forms are drawn from this file.
// kinds: colour, line, rich, long, article, image, link, choice, switch, number, date, strings, list, group

import { COLOURS, FONTS as FACES } from '/admin/site/design.js';

const f = (name, label, kind = 'line', more = {}) => ({ name, label, kind, ...more });

const LOOKS = [['', 'White'], ['dim', 'Light grey'], ['lavender', 'Soft colour'], ['dark', 'Main colour (dark)'], ['custom', 'My own colour'], ['image', 'Picture behind']];
const eyebrow = f('eyebrow', 'Small label above the heading');
const heading = f('heading', 'Heading', 'rich');
const text = f('text', 'Text', 'long');
const look = f('theme', 'Background', 'choice', { options: LOOKS.slice(0, 5) });
const button = (name, label) => f(name, label, 'group', { fields: [f('label', 'Words'), f('url', 'Opens', 'link')], optional: true });
const buttons = f('buttons', 'Buttons', 'list', { item: 'button', title: (x) => x.label, fields: [f('label', 'Words'), f('url', 'Opens', 'link'), f('style', 'Style', 'choice', { options: [['primary', 'Filled'], ['outline', 'Outline']] })], make: () => ({ label: 'New button', url: '/contact', style: 'primary' }) });
const block = (more = []) => [f('title', 'Title', 'rich'), f('text', 'Text', 'long'), ...more];
const auto = f('autoplay', 'Move by itself', 'switch', { when: (s) => s.layout === 'carousel', help: 'Visitors get a pause button.' });
const cardsOrCarousel = f('layout', 'Layout', 'choice', { options: [['', 'Cards'], ['carousel', 'Carousel']] });
const cardSize = f('cardSize', 'Card size', 'choice', { when: (s) => s.layout !== 'rows', options: [['', 'Small'], ['medium', 'Medium'], ['large', 'Large']] });
const perRow = (usual) => f('columns', 'Cards per row', 'choice', { when: (s) => s.layout !== 'rows', options: [['', `Automatic (${usual})`], [2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']] });
const items = (item, fields, make, label = 'Items') => f('items', label, 'list', { item, title: (x) => x.title || x.name || x.label || x.value, fields, make });

// ------------------------------------------------ elements for free sections

const only = (...kinds) => ({ when: (b) => kinds.includes(b.kind) });
export const BLOCKS = {
  heading: ['Heading', () => ({ kind: 'heading', text: 'New *heading*' })],
  text: ['Text', () => ({ kind: 'text', text: 'Write your text here.' })],
  button: ['Button', () => ({ kind: 'button', label: 'Contact us', url: '/contact', style: 'primary' })],
  image: ['Picture', () => ({ kind: 'image', image: '', alt: '' })],
  gallery: ['Several pictures', () => ({ kind: 'gallery', images: [], columns: 3 })],
  video: ['Video', () => ({ kind: 'video', url: '', title: 'Video' })],
  points: ['Bullet points', () => ({ kind: 'points', points: ['First point', 'Second point'] })],
  label: ['Small label', () => ({ kind: 'label', text: 'Small label' })],
  number: ['Large number', () => ({ kind: 'number', value: '100+', label: 'What it counts' })],
  icon: ['Icon', () => ({ kind: 'icon', icon: 'check' })],
  quote: ['Quote', () => ({ kind: 'quote', text: 'What they said.', name: 'Name, role' })],
  questions: ['Questions and answers', () => ({ kind: 'questions', items: [{ title: 'First question?', text: 'The answer.' }, { title: 'Second question?', text: 'The answer.' }] })],
  line: ['Line', () => ({ kind: 'line' })],
  space: ['Empty space', () => ({ kind: 'space', height: 32 })],
};
const blockFields = [
  f('text', 'Words', 'rich', only('heading', 'label', 'quote')),
  f('level', 'Size', 'choice', { ...only('heading'), options: [['', 'Medium'], ['large', 'Large'], ['small', 'Small']] }),
  f('text', 'Text', 'long', only('text')),
  f('name', 'Who said it', 'line', only('quote')),
  f('value', 'Number', 'line', only('number')), f('label', 'What it counts', 'line', only('number')),
  f('label', 'Words', 'line', only('button')), f('style', 'Look', 'choice', { ...only('button'), options: [['primary', 'Filled'], ['outline', 'Outline']] }),
  f('image', 'Picture', 'image', only('image')), f('alt', 'Picture description', 'line', { ...only('image'), help: 'For visitors who use a screen reader' }), f('caption', 'Words under the picture', 'line', only('image')),
  f('url', 'Opens', 'link', only('button', 'image')),
  f('url', 'Video address', 'line', { ...only('video'), help: 'A YouTube or Vimeo address. Videos stay there, so the site stays fast.' }), f('title', 'Video name', 'line', only('video')),
  f('images', 'Pictures', 'list', { ...only('gallery'), item: 'picture', title: (x) => x.alt || (x.image || '').split('/').pop(), fields: [f('image', 'Picture', 'image'), f('alt', 'Picture description')], make: () => ({ image: '', alt: '' }) }),
  f('layout', 'Layout', 'choice', { ...only('gallery'), options: [['', 'Grid'], ['carousel', 'Carousel']] }), f('columns', 'Pictures per row', 'choice', { ...only('gallery'), options: [[2, '2'], [3, '3'], [4, '4'], [5, '5']] }),
  f('points', 'Points', 'strings', only('points')),
  f('icon', 'Icon', 'choice', { ...only('icon'), options: [['check', 'Tick'], ['arrow', 'Arrow'], ['mail', 'Letter'], ['phone', 'Phone'], ['pin', 'Map pin'], ['clock', 'Clock'], ['linkedin', 'LinkedIn'], ['youtube', 'YouTube'], ['instagram', 'Instagram'], ['facebook', 'Facebook']] }),
  f('items', 'Questions', 'list', { ...only('questions'), item: 'question', title: (x) => x.title, fields: [f('title', 'Question'), f('text', 'Answer', 'long')], make: () => ({ title: 'New question?', text: 'The answer.' }) }),
  f('height', 'Height', 'px', { ...only('space'), max: 400 }),
];
const make = (kind, more = {}) => ({ ...BLOCKS[kind][1](), ...more });
const column = (...list) => ({ width: 1, blocks: list });
/** Ready-made starting points for a free section. */
export const LAYOUTS = [
  ['Two columns', 'Text on one side, anything on the other', () => ({ type: 'columns', cols: [column(make('heading'), make('text'), make('button')), column(make('image'))] })],
  ['Three columns', 'Three equal parts', () => ({ type: 'columns', heading: 'New *section*', cols: [1, 2, 3].map(() => column(make('icon'), make('heading', { text: 'Title', level: 'small' }), make('text'))) })],
  ['One column', 'A single, empty column to fill', () => ({ type: 'columns', cols: [column()] })],
  ['Video', 'A video with a heading above it', () => ({ type: 'columns', heading: 'Watch the *film*', cols: [column(make('video'))] })],
  ['Questions and answers', 'Questions that open when clicked', () => ({ type: 'columns', cols: [column(make('heading', { text: 'Common *questions*' })), { ...column(make('questions')), width: 2 }] })],
  ['Picture gallery', 'Several pictures in a grid or carousel', () => ({ type: 'columns', heading: 'New *gallery*', cols: [column(make('gallery'))] })],
];

// ------------------------------------------------ the style of one element

const px = (name, label, css, more = {}) => f(name, label, 'px', { css, max: 200, ...more });
const col = (name, label, css) => f(name, label, 'colour', { css, fallback: '' });
const spaceAround = [px('top', 'Space above', 'marginTop', { min: -100 }), px('bottom', 'Space below', 'marginBottom', { min: -100 })];
const SHOW = f('show', 'Show on', 'choice', { base: true, options: [['', 'Every device'], ['computer', 'Computers only'], ['mobile', 'Phones and tablets only'], ['none', 'Nowhere (hidden)']] });
const align = f('align', 'Position', 'choice', { options: [['', 'As designed'], ['left', 'Left'], ['center', 'Centre'], ['right', 'Right']] });
const face = f('font', 'Font', 'choice', { options: [['', 'As designed'], ...Object.entries(FACES).map(([k, [n]]) => [k, n])] });
const weight = f('weight', 'Thickness', 'choice', { options: [['', 'As designed'], [300, 'Light'], [400, 'Normal'], [500, 'Medium'], [600, 'Half bold'], [700, 'Bold'], [800, 'Extra bold']] });
const shadow = f('shadow', 'Shadow', 'choice', { options: [['', 'As designed'], ['none', 'None'], ['soft', 'Soft'], ['medium', 'Medium'], ['strong', 'Strong']] });
export const LOOKS_FOR = {
  text: [px('size', 'Size', 'fontSize', { min: 8, max: 140 }), col('color', 'Colour', 'color'), col('accent', 'Colour of words in italics', 'color'), face, weight, align, px('leading', 'Line height', '', { min: 0.8, max: 2.5, step: 0.05, unit: '×' }), px('tracking', 'Space between letters', 'letterSpacing', { min: -4, max: 12, step: 0.1 }), f('caps', 'Capital letters', 'choice', { options: [['', 'As designed'], ['yes', 'All capitals'], ['no', 'Normal']] }), px('max', 'Widest', '', { min: 40, max: 1600 }), ...spaceAround, SHOW],
  button: [col('bg', 'Button colour', 'backgroundColor'), col('color', 'Words', 'color'), col('border', 'Border', 'borderColor'), px('size', 'Size of words', 'fontSize', { min: 8, max: 40 }), px('radius', 'Corners', 'borderRadius', { max: 60 }), px('padX', 'Space left and right', 'paddingLeft', { max: 100 }), px('minH', 'Height', 'minHeight', { min: 32, max: 120 }), f('full', 'Full width', 'switch'), shadow, ...spaceAround, SHOW],
  image: [px('height', 'Height', 'height', { max: 900 }), px('width', 'Width', '', { min: 5, max: 100, unit: '%' }), f('fit', 'Fit', 'choice', { options: [['', 'As designed'], ['cover', 'Fill the space'], ['contain', 'Show the whole picture']] }), px('round', 'Corners', 'borderRadius', { max: 200 }), f('grey', 'Black and white', 'choice', { options: [['', 'As designed'], ['yes', 'Yes'], ['no', 'No, in colour']] }), align, ...spaceAround, SHOW],
  box: [col('bg', 'Background', 'backgroundColor'), col('bg2', 'Fades into', 'backgroundColor'), col('color', 'Colour of all words inside', 'color'), col('border', 'Border colour', 'borderTopColor'), px('borderW', 'Border thickness', 'borderTopWidth', { max: 12 }), px('radius', 'Corners', 'borderRadius', { max: 80 }), px('pad', 'Space inside', 'paddingLeft', { max: 160 }), shadow, px('minH', 'Smallest height', 'minHeight', { max: 900 }), align, ...spaceAround, SHOW],
};
LOOKS_FOR.section = [px('padT', 'Space at the top', 'paddingTop', { max: 300 }), px('padB', 'Space at the bottom', 'paddingBottom', { max: 300 }), px('inner', 'Width of the content', '', { min: 300, max: 2200 }), ...LOOKS_FOR.box.filter((x) => !['pad', 'align', 'radius', 'shadow'].includes(x.name))];

export const SECTIONS = {
  columns: { name: 'Free section', about: 'Columns you fill with any elements, in any order', free: true, fields: [eyebrow, heading, text, f('cols', 'Columns', 'list', { item: 'column', max: 6, title: (c) => (c.blocks || []).map((b) => BLOCKS[b.kind]?.[0]).slice(0, 3).join(', ') || 'Empty column', fields: [f('blocks', 'Elements', 'list', { item: 'element', title: (b) => b.text || b.label || b.title || b.caption || BLOCKS[b.kind]?.[0], sub: (b) => BLOCKS[b.kind]?.[0], fields: blockFields, kinds: BLOCKS }), f('width', 'Share of the width', 'choice', { options: [[1, '1 part'], [2, '2 parts'], [3, '3 parts'], [4, '4 parts'], [5, '5 parts']], help: 'With 2 parts and 1 part side by side, the first is twice as wide.' })], make: () => column() }), f('valign', 'Line up columns', 'choice', { options: [['', 'At the top'], ['center', 'In the middle'], ['bottom', 'At the bottom'], ['stretch', 'Same height']] }), f('gap', 'Space between columns', 'choice', { options: [['', 'Normal'], ['small', 'Small'], ['large', 'Large']] }), f('flip', 'Last column first on phones', 'switch'), f('theme', 'Background', 'choice', { options: LOOKS }), f('image', 'Picture behind the section', 'image', { when: (s) => s.theme === 'image' })], make: () => LAYOUTS[0][2]() },
  hero: { name: 'Page opening', about: 'The first thing visitors see: heading, intro and buttons', fields: [eyebrow, heading, text, buttons, f('image', 'Picture', 'image'), f('slides', 'More pictures behind, shown in turn', 'list', { when: (s) => s.image && (s.size === 'large' || s.theme === 'dark' || s.theme === 'image'), item: 'picture', title: (x) => (x.image || '').split('/').pop(), fields: [f('image', 'Picture', 'image')], make: () => ({ image: '' }) }), f('size', 'Size', 'choice', { options: [['large', 'Large, with picture behind'], ['page', 'Normal']] }), f('theme', 'Background', 'choice', { options: [['', 'White'], ['dark', 'Main colour (dark)'], ['image', 'Picture behind']] }), f('aside', 'Side box', 'group', { optional: true, fields: [f('label', 'Small label'), f('title', 'Title'), f('text', 'Text', 'rich')] }), f('facts', 'Short points on the right', 'list', { item: 'point', title: (x) => x.title, fields: [f('title', 'Title'), f('text', 'Text', 'rich')], make: () => ({ title: 'New point', text: '' }) }), f('figures', 'Key numbers under the heading', 'figures', { help: 'Edit the numbers themselves under Lists, Key numbers.' }), f('alt', 'Picture description', 'line', { help: 'For visitors who use a screen reader' })], make: () => ({ size: 'page', eyebrow: 'Small label', heading: 'New *page heading*', text: 'A short introduction.', buttons: [] }) },
  split: { name: 'Text with picture', about: 'Text on one side, a picture on the other', fields: [eyebrow, heading, text, f('points', 'Bullet points', 'strings'), buttons, f('image', 'Picture', 'image'), f('alt', 'Picture description', 'line', { help: 'For visitors who use a screen reader' }), f('flip', 'Picture on the right', 'switch'), look], make: () => ({ heading: 'New *section*', text: 'Write your text here.', points: [], image: '', alt: '' }) },
  cards: { name: 'Cards', about: 'A row of cards with text, pictures or links', fields: [eyebrow, heading, text, f('columns', 'Cards per row', 'choice', { options: [[2, '2'], [3, '3'], [4, '4']] }), f('layout', 'Layout', 'choice', { options: [['', 'Cards'], ['lines', 'Columns with a line on top'], ['rows', 'Rows, picture on the left'], ['carousel', 'Carousel']] }), auto, items('card', [...block(), f('label', 'Small label'), f('image', 'Picture', 'image'), f('points', 'Bullet points', 'strings'), f('linkLabel', 'Link words'), f('url', 'Link opens', 'link'), f('moreLabel', 'First link words'), f('moreUrl', 'First link opens', 'link')], () => ({ title: 'New card', text: 'A sentence or two.' }), 'Cards'), button('link', 'Link beside the heading'), f('theme', 'Background', 'choice', { options: LOOKS }), f('image', 'Picture behind the section', 'image', { when: (s) => s.theme === 'image' })], make: () => ({ heading: 'New *cards*', columns: 3, items: [{ title: 'First card', text: 'A sentence or two.' }, { title: 'Second card', text: 'A sentence or two.' }, { title: 'Third card', text: 'A sentence or two.' }] }) },
  steps: { name: 'Numbered steps', about: 'A process, step by step', fields: [eyebrow, heading, text, items('step', block(), () => ({ title: 'New step', text: '' }), 'Steps'), look], make: () => ({ heading: 'How it *works*', items: [{ title: 'First step', text: '' }, { title: 'Second step', text: '' }, { title: 'Third step', text: '' }] }) },
  tabs: { name: 'Tabs', about: 'Two or three groups of cards behind buttons', fields: [eyebrow, heading, text, f('tabs', 'Tabs', 'list', { item: 'tab', title: (x) => x.label, fields: [f('label', 'Button words'), items('card', [f('label', 'Small label'), ...block()], () => ({ label: '', title: 'New card', text: '' }), 'Cards')], make: () => ({ label: 'New tab', items: [{ label: '', title: 'New card', text: '' }] }) }), look], make: () => ({ heading: 'New *tabs*', tabs: [{ label: 'First tab', items: [{ title: 'Card', text: '' }] }, { label: 'Second tab', items: [{ title: 'Card', text: '' }] }] }) },
  sticky: { name: 'Picture section with cards', about: 'Cards on a full-width picture', fields: [eyebrow, heading, text, f('layout', 'Layout', 'choice', { options: [['', 'Heading on top, cards in a row'], ['side', 'Heading beside the cards'], ['stack', 'Heading beside one tall column of cards']] }), cardSize, { ...perRow('fits the number of cards'), when: (s) => !s.layout }, f('image', 'Picture behind', 'image'), items('card', [f('label', 'Small label'), ...block()], () => ({ label: '', title: 'New card', text: '' }), 'Cards')], make: () => ({ heading: 'New *section*', text: '', image: '/media/photos/corniche.jpg', items: [{ label: '', title: 'New card', text: '' }] }) },
  figures: { name: 'Key numbers', about: 'Large numbers with a short label', fields: [eyebrow, heading, f('keys', 'Shared numbers to show', 'figures', { help: 'Edit the numbers themselves under Lists, Key numbers. They change everywhere at once.' }), items('number', [f('value', 'Number'), f('label', 'What it counts')], () => ({ value: '0', label: 'New number' }), 'Numbers only for this page'), f('showNote', 'Show the note under the numbers', 'switch'), look], make: () => ({ keys: ['ventures', 'startups'] }) },
  photo: { name: 'Wide picture', about: 'One picture across the page', fields: [f('image', 'Picture', 'image'), f('alt', 'Picture description', 'line', { help: 'For visitors who use a screen reader' })], make: () => ({ image: '', alt: '' }) },
  logos: { name: 'Partner logos', about: 'A group of logos from the Partners list', fields: [eyebrow, heading, text, f('group', 'Which logos', 'group-choice'), f('size', 'Tile size', 'choice', { options: [['', 'Normal'], ['compact', 'Small']] }), f('layout', 'Layout', 'choice', { options: [['', 'Grid'], ['carousel', 'Carousel'], ['moving', 'Moving strip']], help: 'A moving strip suits groups of eight logos or more.' }), auto, button('link', 'Link beside the heading'), look], make: () => ({ heading: 'Partners', group: 'trusted' }) },
  ventures: { name: 'Ventures', about: 'Companies from the Ventures list', fields: [eyebrow, heading, text, f('show', 'Which ventures', 'choice', { options: [['all', 'All'], ['featured', 'Only those marked for the home page']] }), f('layout', 'Layout', 'choice', { options: [['', 'Cards'], ['rows', 'Directory rows'], ['carousel', 'Carousel']] }), auto, cardSize, perRow(4), f('filters', 'Show filter buttons', 'switch'), button('link', 'Link beside the heading'), look], make: () => ({ heading: 'Our *ventures*', show: 'all' }) },
  team: { name: 'Team', about: 'People from the Team list', fields: [eyebrow, heading, text, f('detail', 'Offer the full biography', 'switch'), f('style', 'Card style', 'choice', { options: [['', 'Small photo beside the name'], ['photo', 'Wide photo on top']] }), cardsOrCarousel, auto, cardSize, perRow(3), button('link', 'Link beside the heading'), look], make: () => ({ heading: 'Our *team*', detail: false }) },
  news: { name: 'Articles', about: 'From the Articles list, newest first. Substack posts appear here too', fields: [eyebrow, heading, text, f('limit', 'How many to show', 'number', { help: '0 shows all' }), f('featured', 'Show the newest one large', 'switch'), cardsOrCarousel, auto, cardSize, perRow(4), button('link', 'Link beside the heading'), look], make: () => ({ heading: 'Latest *news*', limit: 3 }) },
  cases: { name: 'Case studies', about: 'From the Case studies list. Hidden while the list is empty', fields: [eyebrow, heading, text, f('limit', 'How many to show', 'number', { help: '0 shows all' }), f('featured', 'Show the newest one large', 'switch'), cardsOrCarousel, auto, cardSize, perRow(4), button('link', 'Link beside the heading'), look], make: () => ({ heading: 'Case *studies*', limit: 0 }) },
  events: { name: 'Events', about: 'Events from the Events list. Hidden while the list is empty', fields: [eyebrow, heading, text, look], make: () => ({ heading: 'Events' }) },
  testimonials: { name: 'Quotes', about: 'Quotes from the Quotes list', fields: [eyebrow, heading, text, cardsOrCarousel, auto, look], make: () => ({ heading: 'What founders *say*' }) },
  results: { name: 'Results', about: 'Programs with one large number each', fields: [eyebrow, heading, text, items('result', [f('name', 'Program'), f('figure', 'Number'), f('result', 'What was achieved', 'long'), f('with', 'With')], () => ({ name: 'New program', figure: '', result: '', with: '' }), 'Results'), look], make: () => ({ heading: 'Programs we have *delivered*', items: [] }) },
  tags: { name: 'Word list', about: 'Short words in small boxes, such as sectors', fields: [eyebrow, heading, text, f('items', 'Words', 'strings'), look], make: () => ({ heading: 'Sectors', items: ['Fintech', 'AI'] }) },
  jobs: { name: 'Open positions', about: 'Jobs from the Careers list', fields: [eyebrow, heading, text, f('emptyText', 'Message when there are no jobs', 'long'), look], make: () => ({ heading: 'Open *positions*', emptyText: 'There are no open positions right now.' }) },
  contact: { name: 'Contact details', about: 'Email, phone, address and map', fields: [eyebrow, heading, text, f('map', 'Show the map', 'switch'), f('offices', 'Other offices', 'list', { item: 'office', title: (x) => x.title, fields: [f('title', 'Name'), f('text', 'Address')], make: () => ({ title: 'New office', text: '' }) }), look], make: () => ({ heading: 'Contact', map: true }) },
  form: { name: 'Form', about: 'Questions for visitors to answer', fields: [eyebrow, heading, text, f('roles', 'Types of application', 'strings', { help: 'Shown as buttons at the top. Leave empty for a simple form.' }), f('fields', 'Questions', 'list', { item: 'question', title: (x) => x.label, fields: [f('label', 'Question'), f('kind', 'Answer', 'choice', { options: [['text', 'Short text'], ['textarea', 'Long text'], ['email', 'Email'], ['tel', 'Phone'], ['url', 'Web link'], ['select', 'Pick from a list']] }), f('options', 'Choices', 'strings', { when: (x) => x.kind === 'select' }), f('required', 'Must be answered', 'switch'), f('placeholder', 'Example inside the box'), f('help', 'Hint under the box'), f('roles', 'Only for these types', 'strings', { help: 'Leave empty to ask everyone' })], make: () => ({ name: `question-${Date.now().toString(36)}`, label: 'New question', kind: 'text', required: false }) }), f('submit', 'Button words'), f('layout', 'Layout', 'choice', { options: [['', 'Heading above the form'], ['side', 'Heading and contact details on the left']] }), f('contact', 'Show contact details', 'switch', { when: (s) => s.layout === 'side' }), f('offices', 'Other offices', 'list', { when: (s) => s.layout === 'side', item: 'office', title: (x) => x.title, fields: [f('title', 'Name'), f('text', 'Address')], make: () => ({ title: 'New office', text: '' }) }), look], make: () => ({ name: `form-${Date.now().toString(36)}`, heading: 'Write to *us*', submit: 'Send', roles: [], fields: [{ name: 'name', label: 'Your name', kind: 'text', required: true }, { name: 'email', label: 'Email', kind: 'email', required: true }, { name: 'message', label: 'Your message', kind: 'textarea', required: true }] }) },
  cta: { name: 'Call to action', about: 'A closing line with a button', fields: [eyebrow, heading, text, buttons, f('card', 'Box around the buttons', 'group', { optional: true, fields: [f('label', 'Small label'), f('title', 'Title', 'rich'), f('text', 'Text', 'rich')] }), look], make: () => ({ heading: 'Ready to *talk*?', text: '', buttons: [{ label: 'Contact us', url: '/contact', style: 'primary' }] }) },
};
for (const type of Object.values(SECTIONS)) {
  const at = type.fields.findIndex((x) => x.name === 'theme' && x.options.some(([v]) => v === 'custom'));
  if (at >= 0) type.fields.splice(at + 1, 0, f('bg', 'Background colour', 'colour', { when: (s) => s.theme === 'custom', fallback: '#F3EFE7', help: 'Text turns white by itself on a dark colour.' }));
}

/** Design choices every section has. */
const MOVES = [['none', 'No movement'], ['fade', 'Fade in'], ['rise', 'Fade in and rise'], ['side', 'Slide in from the side'], ['zoom', 'Grow into place']];
const noHeader = new Set(['hero', 'photo']);
export const sectionDesign = (type) => [
  ...(type === 'photo' ? [] : [f('pad', 'Space above and below', 'choice', { options: [['', 'Normal'], ['none', 'None'], ['tight', 'Less'], ['roomy', 'More']] })]),
  ...(noHeader.has(type) ? [] : [f('align', 'Heading', 'choice', { options: [['', 'On the left'], ['center', 'Centred']], when: (s) => !s.link?.label })]),
  ...(type === 'hero' ? [] : [f('motion', 'When visitors scroll to it', 'choice', { options: [['', 'Same as the whole site'], ...MOVES] })]),
];

export const ANCHOR = f('anchor', 'Name for links', 'line', { help: 'Lets a link jump here, for example /careers#openings' });

export const PAGE = [
  f('navTitle', 'Page name', 'line', { help: 'Used in this editor' }),
  f('seo', 'Search engines and sharing', 'group', { fields: [f('title', 'Title in Google and the browser tab', 'line', { count: 60 }), f('description', 'Description in Google', 'plain', { count: 160 }), f('image', 'Picture when shared', 'image', { help: 'Leave empty to use the standard Risin picture' })] }),
  f('noindex', 'Hide this page from search engines', 'switch'),
];

export const LISTS = {
  ventures: { name: 'Ventures', page: '/portfolio', item: 'venture', title: (x) => x.name, note: 'The number of ventures is counted from this list everywhere on the site.', fields: [f('name', 'Name'), f('text', 'One line about it', 'rich'), f('label', 'Small label', 'line', { help: 'For example Fintech • Qatar' }), f('sector', 'Filter group', 'line', { suggest: 'sector' }), f('logo', 'Logo', 'image', { help: 'A PNG at least 600 pixels wide with a clear background looks best. Leave empty to show the initials' }), f('url', 'Website', 'link'), f('featured', 'Show on the home page', 'switch')], make: () => ({ name: 'New venture', sector: 'Fintech', label: 'Fintech • Qatar', text: '', url: '', logo: '', featured: false }) },
  team: { name: 'Team', page: '/team', item: 'person', title: (x) => x.name, fields: [f('name', 'Name'), f('role', 'Role'), f('photo', 'Photo', 'image'), f('linkedin', 'LinkedIn', 'link'), f('short', 'Short text for the home page', 'rich'), f('bio', 'Full biography', 'long'), f('tags', 'Topics', 'strings')], make: () => ({ name: 'New person', role: '', photo: '', linkedin: '', short: '', bio: '', tags: [] }) },
  news: { name: 'Articles', page: '/news', item: 'article', title: (x) => x.title, sub: (x) => [x.date, x.hidden && x.held ? `Held back: mentions ${x.held}` : x.source?.name || (x.link ? 'Opens another website' : '')].filter(Boolean).join(' · '), newest: true, note: 'Write articles here, or link a Substack under Article sources and new posts come in by themselves. The newest is always shown first on the website.', fields: [f('title', 'Title'), f('body', 'Article', 'article', { when: (x) => !x.link }), f('date', 'Date', 'date'), f('category', 'Type', 'line', { suggest: 'category' }), f('image', 'Picture', 'image'), f('imageAlt', 'Picture description'), f('summary', 'Summary', 'plain'), f('link', 'Opens on another website', 'line', { help: 'For a LinkedIn article, paste its link here. Leave empty to show the article on this website.' }), f('slug', 'Web address', 'slug', { prefix: '/news/', when: (x) => !x.link })], make: () => ({ slug: `article-${Date.now().toString(36)}`, title: 'New article', category: 'Article', date: new Date().toISOString().slice(0, 10), image: '', imageAlt: '', summary: '', body: '' }) },
  cases: { name: 'Case studies', page: '/news', item: 'case study', title: (x) => x.title, sub: (x) => x.client, newest: true, note: 'Case studies appear on the Insights page once there is one here, newest first.', fields: [f('title', 'Title'), f('body', 'Full story', 'article'), f('client', 'Client or startup'), f('sector', 'Small label', 'line', { help: 'For example Fintech' }), f('date', 'Date', 'date', { help: 'Used only for the order' }), f('image', 'Picture', 'image'), f('imageAlt', 'Picture description'), f('summary', 'Summary', 'plain'), f('results', 'Results in numbers', 'list', { item: 'result', max: 4, title: (x) => `${x.value}  ${x.label}`, fields: [f('value', 'Number'), f('label', 'What it means')], make: () => ({ value: '0', label: 'New result' }) }), f('slug', 'Web address', 'slug', { prefix: '/case-studies/' })], make: () => ({ slug: `case-${Date.now().toString(36)}`, title: 'New case study', client: '', sector: '', date: new Date().toISOString().slice(0, 10), image: '', imageAlt: '', summary: '', results: [], body: '## The challenge\n\nWhat the client needed.\n\n## What we did\n\nHow Risin helped.\n\n## The outcome\n\nWhat changed.' }) },
  events: { name: 'Events', page: '/', item: 'event', title: (x) => x.title, sub: (x) => x.start, note: 'Events move from upcoming to past when the site is next published. The section appears on the home page once there is an event here.', fields: [f('title', 'Name'), f('start', 'Starts', 'date'), f('end', 'Ends', 'date'), f('place', 'Place'), f('text', 'Text', 'rich'), f('image', 'Picture', 'image'), f('url', 'Link', 'link'), f('linkLabel', 'Link words')], make: () => ({ title: 'New event', start: new Date().toISOString().slice(0, 10), end: '', place: 'Doha', text: '', image: '', url: '', linkLabel: '' }) },
  jobs: { name: 'Careers', page: '/careers', item: 'job', title: (x) => x.title, note: 'When this list is empty, the Careers page says there are no openings.', fields: [f('title', 'Job title'), f('place', 'Place'), f('kind', 'Type', 'line', { help: 'For example Full time' }), f('text', 'About the job', 'long'), f('url', 'Application link', 'link', { help: 'Leave empty to receive applications by email' })], make: () => ({ title: 'New job', place: 'Doha', kind: 'Full time', text: '', url: '' }) },
  testimonials: { name: 'Quotes', page: '/programs', item: 'quote', title: (x) => x.name, fields: [f('name', 'Name'), f('role', 'Role'), f('quote', 'Quote', 'long'), f('photo', 'Photo', 'image')], make: () => ({ name: 'New name', role: '', photo: '', hidden: false, quote: '' }) },
};

export const PARTNERS = { fields: [f('name', 'Name'), f('logo', 'Logo', 'image'), f('url', 'Website', 'link')], make: () => ({ name: 'New partner', logo: '', url: '' }) };

const menuLink = [f('label', 'Words'), f('url', 'Opens', 'link')];
const makeLink = () => ({ label: 'New link', url: '/' });
const FONTS = (first, rest) => [['', first], ...rest];
export const SETTINGS = {
  design: { name: 'Colours and fonts', page: '/', group: 'design', reset: true, note: 'These change every page at once. Nobody sees them until you publish.', fields: [
    f('design', 'Colours', 'group', { fields: [
      f('primary', 'Main colour', 'colour', { fallback: COLOURS.primary, help: 'Headings, dark sections and selected buttons. Choose a dark colour.' }),
      f('accent', 'Button colour', 'colour', { fallback: COLOURS.accent, help: 'Main buttons and links' }),
      f('highlight', 'Highlight colour', 'colour', { fallback: COLOURS.highlight, help: 'Small labels, dots and lines' }),
      f('tint', 'Soft background', 'colour', { fallback: COLOURS.tint, help: 'The “Soft colour” sections and boxes' }),
    ] }),
    f('design', 'Fonts', 'group', { fields: [
      f('headingFont', 'Headings', 'choice', { options: FONTS('Playfair Display (original)', [['fraunces', 'Fraunces'], ['lora', 'Lora'], ['jakarta', 'Plus Jakarta Sans'], ['inter', 'Inter'], ['manrope', 'Manrope'], ['dmsans', 'DM Sans']]) }),
      f('bodyFont', 'Text', 'choice', { options: FONTS('Plus Jakarta Sans (original)', [['inter', 'Inter'], ['manrope', 'Manrope'], ['dmsans', 'DM Sans'], ['lora', 'Lora']]) }),
      f('headings', 'Heading size', 'choice', { options: [['', 'Normal'], ['small', 'Smaller'], ['large', 'Larger']] }),
    ] }),
    f('design', 'Shape and space', 'group', { fields: [
      f('corners', 'Corners', 'choice', { options: [['', 'Slightly rounded'], ['square', 'Square'], ['round', 'Round']] }),
      f('buttons', 'Buttons', 'choice', { options: [['', 'Same corners as the rest'], ['pill', 'Fully round']] }),
      f('spacing', 'Space between sections', 'choice', { options: [['', 'Normal'], ['compact', 'Less'], ['roomy', 'More']] }),
    ] }),
  ] },
  motion: { name: 'Animation', page: '/', group: 'design', note: 'Press Play above the preview to see the movement. Visitors who have asked their device for less motion do not get any.', fields: [f('motion', 'Animation', 'group', { fields: [
    f('loader', 'Loading animation', 'choice', { options: [['', 'None'], ['logo', 'Logo on a full screen, once per visit'], ['line', 'Thin line at the top of each page']] }),
    f('scroll', 'When visitors scroll to a section', 'choice', { options: [['', 'No movement'], ...MOVES.slice(1)], help: 'Any section can have its own, under Spacing and animation.' }),
    f('count', 'Numbers count up', 'switch'),
    f('hover', 'When the mouse is over a card', 'choice', { options: [['', 'Lifts a little'], ['strong', 'Lifts with a shadow'], ['none', 'Nothing']] }),
    f('pages', 'Between pages', 'choice', { options: [['', 'Soft fade'], ['none', 'Nothing']] }),
    f('speed', 'Speed', 'choice', { options: [['', 'Normal'], ['slow', 'Slower'], ['fast', 'Faster']] }),
  ] })] },
  figures: { name: 'Key numbers', page: '/', group: 'lists', note: 'These numbers appear on several pages. Change them once here. {ventures} counts the Ventures list by itself.', fields: [f('figures', 'Numbers', 'list', { item: 'number', title: (x) => `${x.value}  ${x.label}`, fields: [f('value', 'Number'), f('label', 'What it counts')], make: () => ({ key: `n${Date.now().toString(36)}`, value: '0', label: 'New number' }) }), f('figuresNote', 'Note under the numbers')] },
  sources: { name: 'Article sources', page: '/news', group: 'lists', note: 'New posts from these addresses are added to Articles by themselves.', fields: [f('sources', 'Sources', 'list', { item: 'source', title: (x) => x.name || x.url, fields: [f('url', 'Address', 'line', { help: 'Your Substack address, for example https://yourname.substack.com. Other blogs with a public feed work too. LinkedIn does not allow this.' }), f('name', 'Name shown to visitors', 'line', { help: 'Leave empty to use the name of the publication' }), f('category', 'Type for its articles', 'line', { help: 'Shown on the card. “Article” if empty' }), f('read', 'Visitors read it', 'choice', { options: [['', 'On this website'], ['there', 'On the original website']] }), f('hold', 'Hold back posts that mention a fund or LPs', 'switch', { help: 'Also words on your Checks list. They wait under Articles until you show them.' })], noHide: true, make: () => ({ url: '', name: '' }) })] },
  contact: { name: 'Contact details', page: '/contact', fields: [f('contact', 'Contact details', 'group', { fields: [f('email', 'Email'), f('phone', 'Phone'), f('hours', 'Office hours'), f('address', 'Address'), f('mapQuery', 'Map search', 'line', { help: 'What to look up on the map' })] }), f('social', 'Social media', 'group', { fields: [f('linkedin', 'LinkedIn', 'link'), f('facebook', 'Facebook', 'link'), f('youtube', 'YouTube', 'link'), f('instagram', 'Instagram', 'link')] })] },
  menu: { name: 'Menu', page: '/', fields: [f('menu', 'Menu', 'list', { item: 'menu item', title: (x) => x.label, fields: [...menuLink, f('children', 'Links underneath', 'list', { item: 'link', title: (x) => x.label, fields: menuLink, make: makeLink })], make: () => ({ label: 'New', url: '/', children: [] }) }), f('menuButton', 'Menu button', 'group', { fields: menuLink }), f('header.@box', 'Style of the top bar', 'look')] },
  footer: { name: 'Footer', page: '/', fields: [f('footer', 'Footer', 'group', { fields: [f('about', 'About text', 'plain'), f('columns', 'Columns', 'list', { item: 'column', title: (x) => x.title, max: 2, fields: [f('title', 'Title'), f('links', 'Links', 'list', { item: 'link', title: (x) => x.label, fields: menuLink, make: makeLink })], make: () => ({ title: 'New column', links: [] }) }), f('locations', 'Cities'), f('copyright', 'Copyright')] }), f('footer.@box', 'Style of the footer', 'look')] },
  forms: { name: 'Forms', page: '/contact', note: 'Put the address of our form service here and every form on the site sends its answers there. While it is empty, forms open the visitor’s email app instead.', fields: [f('forms', 'Forms', 'group', { fields: [f('endpoint', 'Form address', 'line', { help: 'For example https://api.example.com/forms' }), f('thanks', 'Thank-you message', 'plain')] })] },
  site: { name: 'Logo and site address', page: '/', fields: [f('logo', 'Logo', 'group', { fields: [f('light', 'Logo', 'image'), f('dark', 'Logo for dark backgrounds', 'image'), f('icon', 'Browser tab icon', 'image')] }), f('shareImage', 'Picture when a page is shared', 'image'), f('siteUrl', 'Web address of the site', 'line', { help: 'Change this when the site moves to its final address' }), f('redirects', 'Old addresses', 'list', { item: 'address', title: (x) => `${x.from} → ${x.to}`, fields: [f('from', 'Old address'), f('to', 'Now opens', 'link')], make: () => ({ from: '/old-page', to: '/' }) })] },
};
