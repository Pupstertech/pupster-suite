/**
 * Sprocket's local, deterministic answer selector.
 *
 * This module has no network, model, filesystem, command or remote-access API.
 * Knowledge is supplied by the caller, and only explicitly enabled records can
 * be returned. Keep the returned context with its conversation between turns.
 */

export const HELP_REVISION = '3';

const BUILTIN_APPS = [
  ['launcher', 'Pupster Launcher', ['launcher']],
  ['pupster-photo', 'Pupster Photo', ['photo', 'pupster-photo']],
  ['pupster-vector', 'Pupster Vector', ['vector', 'pupster-vector']],
  ['pupster-film', 'Pupster Film', ['film', 'pupster-film']],
  ['pupster-light', 'Pupster Light', ['light', 'pupster-light']],
  ['pupster-pdf', 'Pupster PDF', ['pdf', 'pupster-pdf']],
  ['pupster-effects', 'Pupster Effects', ['effects', 'pupster-effects']],
  ['pupster-design', 'Pupster Design', ['design', 'pupster-design']],
  ['pupster-writer', 'Pupster Writer', ['writer', 'pupster-writer']],
  ['pupster-slides', 'Pupster Slides', ['slides', 'pupster-slides']],
  ['pupster-sheets', 'Pupster Sheets', ['sheets', 'pupster-sheets']],
  ['pupster-cad', 'Pupster CAD', ['cad', 'pupster-cad']],
  ['pupster-sound', 'Pupster Sound', ['sound', 'pupster-sound']],
  ['pupster-ocr', 'Pupster OCR', ['ocr', 'text extraction']],
  ['pupster-pos', 'Pupster POS', ['pos', 'point of sale']],
  ['pupster-hq', 'Pupster HQ', ['hq']],
  ['pupster-studio', 'Pupster Studio', ['studio', 'obs', 'recording and streaming']],
  ['pupster-stream', 'Pupster Stream', ['stream', 'pupster-stream', 'meeting recorder']],
  ['pupster-video', 'Pupster Video', ['video', 'video player', 'vlc', 'media player']],
  ['pupster-company', 'Pupster services and store', ['pupster services', 'pupster company', 'pupster shop']],
  ['suite-help', 'Help across the suite', ['suite help', 'all apps']],
  ['assistant', 'Pupster Assistant', ['assistant', 'sprocket']],
  ['mesh', 'Pupster Mesh', ['mesh']],
  ['problem-report', 'Report a Problem', ['report a problem', 'problem report']],
  ['paid-support', 'Request Pupster IT Support', ['paid support', 'pupster support', 'it support']],
  ['phone-help', 'Phone and tablet help', ['phone help', 'phone repair', 'tablet help']],
  ['computer-help', 'Computer help', ['computer help', 'computer repair']],
  ['household-help', 'Home internet and household tech', ['household tech', 'home tech', 'home internet help']],
];

const STOP_WORDS = new Set(('a an the i me my we our you your it its this that these those to of for in on at by from with as is are was were be been being am do does did how what which where when why who can could should would will may please help tell show explain want need using use app application pupster something someone any have has had get getting got really just also about then while if').split(' '));
const ALIASES = new Map(Object.entries({
  saving: 'save', saved: 'save', saves: 'save', opening: 'open', opened: 'open', opens: 'open',
  exporting: 'export', exported: 'export', exports: 'export', importing: 'import', imported: 'import', imports: 'import',
  printing: 'print', printed: 'print', prints: 'print', copying: 'copy', copied: 'copy', copies: 'copy',
  deleting: 'delete', deleted: 'delete', deletes: 'delete', removing: 'remove', removed: 'remove',
  recording: 'record', recorded: 'record', recordings: 'record', connecting: 'connect', connected: 'connect',
  freezing: 'freeze', frozen: 'freeze', crashes: 'crash', crashing: 'crash', crashed: 'crash',
  fails: 'fail', failing: 'fail', failed: 'fail', errors: 'error', working: 'work', works: 'work',
  pictures: 'image', picture: 'image', photos: 'image', photo: 'image', images: 'image', photograph: 'image', photographs: 'image',
  documents: 'document', files: 'file', folders: 'folder', videos: 'video', movies: 'video', movie: 'video',
  spreadsheets: 'spreadsheet', workbooks: 'workbook', presentations: 'presentation', slideshows: 'presentation',
  calculations: 'calculation', formulas: 'formula', margins: 'margin', passwords: 'password',
  colours: 'colour', color: 'colour', colors: 'colour', customising: 'customise', customize: 'customise',
  computers: 'computer', devices: 'device', accounts: 'account', permissions: 'permission',
  products: 'product', item: 'product', items: 'product', costs: 'cost', costing: 'cost',
  masks: 'mask', layers: 'layer',
  adding: 'add', putting: 'add', put: 'add', insertions: 'insertion', deletions: 'deletion',
  total: 'sum', totals: 'sum', totalling: 'sum', totaling: 'sum',
  headings: 'heading', headers: 'heading', labels: 'heading', scrolling: 'scroll', scrolled: 'scroll',
  pasting: 'paste', pasted: 'paste', fonts: 'font', blurry: 'blur', fuzzy: 'blur', blurred: 'blur',
  enlarging: 'enlarge', enlarged: 'enlarge', letters: 'letter', numbers: 'number',
  chunks: 'section', groups: 'group', movable: 'move', alter: 'edit',
  gaps: 'spacing', rectangles: 'object', boxes: 'object', shapes: 'object',
  redaction: 'redact', redactions: 'redact', translating: 'translate', translation: 'translate',
  attachments: 'attachment', attached: 'attachment', metadata: 'metadata',
  worksheets: 'sheet', worksheet: 'sheet', lose: 'lost', loses: 'lost',
  remains: 'remain', remaining: 'remain', filtering: 'filter', filtered: 'filter',
  chats: 'chat', conversations: 'chat', conversation: 'chat', old: 'previous',
  everywhere: 'throughout', deletions: 'deletion', insertions: 'insertion',
  permanently: 'permanent', recognised: 'recognise', recognized: 'recognise',
  received: 'receive', receives: 'receive', reach: 'receive', delivered: 'receive',
  manager: 'admin', billed: 'charge', bill: 'charge', billing: 'charge',
  twice: 'duplicate', reuse: 'duplicate', reusing: 'duplicate', another: 'new', next: 'new',
  offline: 'offline', internet: 'internet', online: 'internet', wifi: 'network', network: 'network',
  unable: 'cannot', cant: 'cannot', wont: 'cannot', doesnt: 'not', isnt: 'not',
}));
const ACTION_WORDS = new Set(['save', 'open', 'export', 'import', 'print', 'connect', 'record', 'hear', 'load', 'install', 'delete', 'recover', 'edit', 'resize', 'crop', 'backup', 'work', 'crash', 'freeze']);
const GENERIC_ACTIONS = new Set(['save', 'open', 'export', 'import', 'print', 'edit', 'install', 'recover', 'backup', 'crop', 'resize', 'rotate', 'trim', 'draw', 'cut', 'write']);
const SYMPTOM_WORDS = new Set(['error', 'fail', 'crash', 'freeze', 'missing', 'lost', 'wrong', 'slow', 'blank', 'damage', 'damaged', 'blocked', 'disappear', 'rejected', 'unavailable']);
const SAFE_FLOW_IDS = new Set(['cannot-open', 'cannot-save', 'file-looks-wrong', 'export-fails', 'hq-missing-change', 'pos-card-uncertain', 'report-or-support', 'network-outage', 'no-known-answer']);
const COMMON_APP_WORDS = new Set(['photo', 'film', 'light', 'pdf', 'sound', 'design', 'effects', 'slides', 'sheets', 'stream', 'video']);
// These words describe a request for orientation. A task-specific word such
// as "masks", "margins" or "save" must survive this filter so that an
// actual question or fault cannot accidentally turn into a beginner guide.
const BEGINNER_WORDS = new Set(('a an the i me my we us our you u your it its this that these those am is are be been do does did can could should would will may have has had to of for in on at by from with as how what which where when who why please help hand tell show explain want need using use used app application program software pupster something someone any really just also about understand understanding know not dont cannot don t cant s m im ive ve confused confusing new beginner beginners basic basics first time start starting started begin beginning getting get learn learning teach guide walkthrough tutorial introduction around before never step steps overview simple way work works properly again all at so much completely lost and or both no idea clue walk through click clicking').split(' '));

function normalise(value) {
  return String(value ?? '').slice(0, 8000).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[’‘]/g, "'").replace(/\bcan't\b/g, 'cannot').replace(/\bwon't\b/g, 'will not')
    .replace(/\b(does|do|did|is|are|was|were|has|have|could|should|would|will)n'?t\b/g, '$1 not')
    .replace(/\bcan not\b/g, 'cannot').replace(/\bnz\$(\d+)/g, (_, amount) => `$${amount}`).replace(/[^a-z0-9@$]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function words(value) {
  return normalise(value).split(' ').filter(Boolean).map(word => ALIASES.get(word) ?? word);
}

function contentWords(value) {
  return [...new Set(words(value).filter(word => !STOP_WORDS.has(word)))];
}

function escapeRegExp(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function safeString(value, max = 500) { return typeof value === 'string' ? value.slice(0, max) : ''; }

// Bounded edit distance is used only for spelling, never for guessing actions.
function editDistance(a, b, limit = 2) {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let previous = Array.from({length: b.length + 1}, (_, index) => index);
  let previousPrevious = null;
  for (let i = 1; i <= a.length; i++) {
    const current = [i];
    let minimum = i;
    for (let j = 1; j <= b.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (previousPrevious && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) current[j] = Math.min(current[j], previousPrevious[j - 2] + 1);
      minimum = Math.min(minimum, current[j]);
    }
    if (minimum > limit) return limit + 1;
    previousPrevious = previous;
    previous = current;
  }
  return previous[b.length];
}

function tokenSimilarity(a, b) {
  if (a === b) return 1;
  // Negation and short, meaningful terms must match exactly.
  if (['not', 'cannot', 'no', 'without'].includes(a) || ['not', 'cannot', 'no', 'without'].includes(b)) return 0;
  if (a.length > 5 && a.endsWith('s')) a = a.slice(0, -1);
  if (b.length > 5 && b.endsWith('s')) b = b.slice(0, -1);
  if (a === b) return 1;
  if (Math.min(a.length, b.length) < 5) return 0;
  if (a[0] !== b[0]) return 0;
  const limit = Math.min(a.length, b.length) >= 9 ? 2 : 1;
  const distance = editDistance(a, b, limit);
  return distance <= limit ? (distance === 1 ? 0.88 : 0.78) : 0;
}

function features(value) {
  const sequence = words(value);
  const tokens = contentWords(value);
  const polarity = {};
  for (let index = 0; index < sequence.length; index++) {
    const token = sequence[index];
    if (!ACTION_WORDS.has(token) && !SYMPTOM_WORDS.has(token)) continue;
    const before = sequence.slice(Math.max(0, index - 4), index);
    const lastNegation = Math.max(before.lastIndexOf('cannot'), before.lastIndexOf('not'), before.lastIndexOf('no'), before.lastIndexOf('never'));
    const boundary = Math.max(before.lastIndexOf('but'), before.lastIndexOf('and'));
    polarity[token] = lastNegation > boundary ? -1 : 1;
  }
  const negated = sequence.some(token => ['cannot', 'not', 'no', 'never'].includes(token));
  const problem = negated || tokens.some(token => SYMPTOM_WORDS.has(token));
  return {tokens, polarity, negated, problem};
}

function contradictory(query, candidate) {
  for (const [token, polarity] of Object.entries(query.polarity)) {
    if (candidate.polarity[token] !== undefined && candidate.polarity[token] !== polarity) return true;
  }
  // A broken action must not be mistaken for an ordinary how-to question.
  if (query.negated && !candidate.problem) return true;
  if (!query.problem && candidate.negated) return true;
  return false;
}

function cleanContext(input = {}) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  return {
    ...source,
    appId: safeString(source.appId, 80) || null,
    triedAnswerIds: Array.isArray(source.triedAnswerIds) ? source.triedAnswerIds.filter(value => typeof value === 'string').slice(-50) : [],
    failedFlowIds: Array.isArray(source.failedFlowIds) ? source.failedFlowIds.filter(value => typeof value === 'string').slice(-12) : [],
    pendingChoices: Array.isArray(source.pendingChoices) ? source.pendingChoices.filter(value => value && typeof value === 'object' && typeof value.id === 'string').slice(0, 30) : [],
  };
}

function response(context, overrides = {}) {
  return {text: '', steps: [], question: null, choices: [], answerId: null, context, references: [], status: 'answer', ...overrides};
}

export class SprocketEngine {
  constructor({knowledge = {}, flows = {}} = {}) {
    this.apps = new Map(BUILTIN_APPS.map(([id, name, aliases]) => [id, {id, name, aliases}]));
    for (const app of Array.isArray(knowledge.apps) ? knowledge.apps : []) {
      if (this.apps.has(app.id)) this.apps.set(app.id, {...this.apps.get(app.id), name: app.id === 'assistant' ? 'Pupster Assistant' : safeString(app.name, 100) || this.apps.get(app.id).name});
    }
    const sourceEntries = Array.isArray(knowledge) ? knowledge : Array.isArray(knowledge.entries) ? knowledge.entries : [];
    this.entries = sourceEntries.filter(entry => entry && entry.runtime_enabled === true && entry.availability !== 'needs-verification'
      && typeof entry.id === 'string' && this.apps.has(entry.app_id) && typeof entry.answer === 'string' && entry.answer.trim()
      && typeof entry.question === 'string' && entry.question.trim());
    this.byId = new Map(this.entries.map(entry => [entry.id, entry]));
    this.variants = this.entries.flatMap(entry => [entry.question, ...(Array.isArray(entry.alternate_questions) ? entry.alternate_questions : [])]
      .filter(question => typeof question === 'string' && question.trim()).map(question => {
        const stripped = this.stripApp(question, entry.app_id);
        return {entry, question, normalised: normalise(question), strippedNormalised: normalise(stripped), ...features(this.matchingQuestion(stripped, entry.app_id))};
      }));
    this.frequencies = new Map();
    for (const entry of this.entries) {
      const tokens = new Set(this.variants.filter(variant => variant.entry === entry).flatMap(variant => variant.tokens));
      for (const token of tokens) this.frequencies.set(token, (this.frequencies.get(token) ?? 0) + 1);
    }
    this.semanticEntries = this.entries.map(entry => ({entry, questionTokens: contentWords(this.matchingQuestion([entry.question, ...(entry.alternate_questions ?? [])].join(' '), entry.app_id)), tokens: contentWords(this.matchingQuestion([
      entry.question, ...(entry.alternate_questions ?? []), entry.topic ?? '', entry.answer, ...(entry.steps ?? []),
    ].join(' '), entry.app_id))}));
    this.flows = new Map((Array.isArray(flows) ? flows : Array.isArray(flows.flows) ? flows.flows : [])
      .filter(flow => flow && SAFE_FLOW_IDS.has(flow.id) && typeof flow.start === 'string' && Array.isArray(flow.nodes))
      .map(flow => [flow.id, {...flow, nodeMap: new Map(flow.nodes.filter(node => node && typeof node.id === 'string' && typeof node.prompt === 'string').map(node => [node.id, node]))}]));
  }

  weight(token) { return 1 + Math.log(1 + (this.entries.length + 1) / ((this.frequencies.get(token) ?? 0) + 1)); }

  resolveFramedAppName(token) {
    this.appNameCache ??= new Map();
    if (this.appNameCache.has(token)) return this.appNameCache.get(token);
    const candidates = [];
    for (const app of this.apps.values()) {
      const names = app.aliases.filter(alias => /^[a-z][a-z0-9]+$/.test(alias));
      const exact = names.includes(token);
      const distance = exact ? 0 : Math.min(...names.filter(name => name.length >= 4 && token.length >= 4).map(name => editDistance(token, name, 1)), 2);
      if (distance <= 1) candidates.push({app, distance});
    }
    candidates.sort((a, b) => a.distance - b.distance);
    const result = candidates.length && (!candidates[1] || candidates[1].distance > candidates[0].distance)
      ? candidates[0].app.aliases.find(alias => /^[a-z][a-z0-9]+$/.test(alias)) : null;
    this.appNameCache.set(token, result);
    return result;
  }

  canonicaliseAppNames(text) {
    let value = normalise(text);
    // Fuzzy app-name spelling is confined to a brand, an explicit app frame,
    // or a word followed by "app". Ordinary verbs such as "write a letter"
    // must never identify Writer just because its name is similar.
    const replace = (_, prefix, token) => `${prefix}${this.resolveFramedAppName(token) ?? token}`;
    value = value.replace(/\b(pupster\s+)([a-z][a-z0-9]*)\b/g, replace);
    value = value.replace(/\b((?:(?:in|using|use|about|learn|learning|launch|open)\s+|(?:teach|show)\s+me\s+|(?:get\s+started|start|begin|help)\s+with\s+|(?:guide|basics)\s+(?:for|to|of)\s+|walk\s+me\s+through\s+)(?:the\s+)?)([a-z][a-z0-9]*)\b/g, replace);
    value = value.replace(/\b([a-z][a-z0-9]*)(\s+(?:app|application))\b/g, (_, token, suffix) => `${this.resolveFramedAppName(token) ?? token}${suffix}`);
    return value;
  }

  isPurposeRequest(text, appId = null) {
    let value = this.matchingQuestion(appId ? this.stripApp(text, appId) : text)
      .replace(/^what(?: s|s)\b/, 'what is')
      .replace(/\b(?:actually|exactly|basically|simply)\b/g, ' ')
      .replace(/\bwhat is s purpose\b/, 'what is the purpose')
      .replace(/\s+/g, ' ').trim();
    // The grammar is deliberately closed. Extra words describing a task,
    // feature, error or file must keep the question out of app-purpose help.
    value = value.replace(/^(?:(?:can|could|would) you )?(?:please )?(?:tell me|explain to me|explain)\s+(?=what\b)/, '')
      .replace(/\s+(?:please|in simple words|in plain english)$/, '')
      .replace(/^(?:and|or)\s+|\s+(?:and|or)$/, '').trim();
    const reference = '(?:(?:the |this |that )?(?:app|application|program|software)|it|this|that)?';
    return [
      `^what (?:is|are)(?: ${reference})?(?: (?:for|used for|about))?$`,
      `^what (?:does|do|can)(?: ${reference})?(?: do| help me do)?$`,
      `^what does(?: ${reference})? do for (?:me|us)$`,
      `^what (?:can|could) (?:i|we) (?:do|make)(?: (?:in|with|using))?(?: ${reference})?$`,
      `^what (?:would|should|do) (?:i|we|people) use(?: ${reference})? for$`,
      `^what (?:is|s) (?:the )?(?:point|purpose|job|role)(?: of)?(?: ${reference})?$`,
      `^what (?:kind|sort|type) of (?:app|application|program|software) (?:is|is this|is that)$`,
      `^what is(?: ${reference})? (?:designed to do|used to make)$`,
      `^why (?:would (?:i|we) )?use(?: ${reference})?$`,
      `^(?:tell me about|about|describe|explain|overview of|give me (?:an )?overview of|what about|how about)(?: ${reference})?$`,
      `^(?:the )?(?:purpose|point)(?: of)?(?: ${reference})?$`,
    ].some(pattern => new RegExp(pattern).test(value));
  }

  unknownBrandedApp(text) {
    const value = this.canonicaliseAppNames(text);
    for (const match of value.matchAll(/\bpupster\s+([a-z][a-z0-9]*)/g)) {
      const tail = value.slice(match.index);
      const prefix = value.slice(0, match.index);
      const appFrame = /(?:\b(?:what is|what are|what s|whats|about|use|using|learn|launch|open|named|called)\s+(?:the\s+)?)$/.test(prefix)
        || new RegExp(`^pupster ${escapeRegExp(match[1])}(?: app| application)?$`).test(value)
        || new RegExp(`^pupster ${escapeRegExp(match[1])} (?:app|application)\\b`).test(tail);
      // "Pupster can help" and "Pupster's contact page" refer to the
      // company. They are not attempts to name an unknown application.
      if (!appFrame || STOP_WORDS.has(match[1]) || match[1] === 's' || ['app', 'apps', 'program', 'programs', 'application', 'applications', 'suite', 'hardware', 'security', 'services', 'company', 'shop', 'technology'].includes(match[1])) continue;
      const known = [...this.apps.values()].some(app => [app.name, ...app.aliases.map(alias => `pupster ${alias}`)]
        .some(name => new RegExp(`^${escapeRegExp(normalise(name))}\\b`).test(tail)));
      if (!known) return `Pupster ${match[1][0].toUpperCase()}${match[1].slice(1)}`;
    }
    return null;
  }

  purposeHelp(appId, context, originalQuestion) {
    const exact = this.ranked(originalQuestion, appId, context).find(match => match.exact && !match.entry.id.startsWith('tutorial:'));
    if (exact) return this.answer(exact.entry, context, originalQuestion);
    const candidates = this.entries.filter(entry => entry.app_id === appId && !context.triedAnswerIds.includes(entry.id));
    const entry = candidates.find(item => item.purpose_answer === true)
      ?? candidates.find(item => item.id === `purpose:${appId}`)
      ?? candidates.find(item => !item.id.startsWith('tutorial:') && this.isPurposeRequest(item.question, appId));
    return entry ? this.answer(entry, context, originalQuestion) : this.appHelp(appId, context);
  }

  isBeginnerRequest(text, appId = null) {
    const value = appId ? this.stripApp(text, appId) : this.canonicaliseAppNames(text);
    if (/\b(?:not (?:a )?(?:new|beginner)|already (?:know|understand))\b/.test(value) || /^(?:i|we) (?:know|understand) how to use\b/.test(value)) return false;
    if (/^(?:what is|what does|which|who)\b/.test(value) && !/\b(?:basics|beginner|first)\b/.test(value)) return false;
    const signal = /\b(?:how (?:(?:do|can|should) (?:i|we) |to )?(?:use|learn)|where (?:do|can|should) (?:i|we) (?:start|begin)|teach me|guide me|show me|walk me through|getting started|(?:do not|cannot|not) (?:understand|know)|confused|lost|new to|never used|first time|(?:what|where) (?:do|can|should) (?:i|we) (?:do first|click(?: first)?)|beginner|basics|basic guide|help|explain|walkthrough|tutorial|introduction)\b/.test(value);
    return signal && normalise(value).split(' ').filter(Boolean).every(word => BEGINNER_WORDS.has(word));
  }

  matchingQuestion(text, appId = null) {
    let value = normalise(text);
    value = value.replace(/^(?:(?:and|also|okay|ok|so|then|now|well|please)\s+)+/, '');
    // A person not understanding an instruction is different from the app
    // being unable to do it. Retain all negation inside the technical clause.
    value = value.replace(/^(?:i|we) (?:do not|cannot) (?:understand|know)(?: (?:really|quite|yet))?\s+(?=(?:how|why|what|where|when|which)\b)/, '');
    value = value.replace(/^(?:i am|i m|im|we are) (?:completely |really )?(?:new|a beginner)(?: to)?(?: this)?(?: app)?\s+(?=(?:how|why|what|where|when|which)\b)/, '');
    if (appId === 'pupster-slides') value = value.replace(/\bpages?\b/g, match => match === 'pages' ? 'slides' : 'slide');
    value = value.replace(/\bblack(?:ing)? out\b/g, 'redact').replace(/\bfull screen\b/g, 'fullscreen')
      .replace(/\bsame (?:gaps|spacing)\b/g, 'even spacing').replace(/\bback up\b/g, 'backup');
    const languages = value.match(/\b(?:english|french|german|spanish|italian|chinese|japanese|maori|arabic|russian|korean|hindi|portuguese|samoan|tongan)\b/g);
    if (languages && new Set(languages).size > 1 && /\b(?:turn|change|convert|translate)\b/.test(value) && !/\b(?:not|cannot|without|never|no)\b/.test(value)
      && contentWords(value).every(token => languages.includes(token) || ['turn', 'change', 'convert', 'translate', 'into', 'language', 'document', 'word'].includes(token))) value = 'translate language';
    if (/\b(?:chat|chats|conversation|conversations)\b/.test(value)) {
      value = value.replace(/\bsaved (?=(?:chat|chats|conversation|conversations)\b)/g, '');
      if (!/\b(?:not|cannot|without|never|no)\b/.test(value)) {
        if (/\b(?:find|search)\b/.test(value) && contentWords(value).every(token => ['find', 'search', 'previous', 'chat', 'save', 'history', 'past', 'earlier'].includes(token))) value = 'search chat';
        else if (/\b(?:all|every)\b/.test(value) && (/\b(?:backup|export)\b/.test(value) || /\b(?:save|keep)\b.*\bcopy\b/.test(value))
          && contentWords(value).every(token => ['backup', 'export', 'all', 'every', 'chat', 'save', 'keep', 'copy', 'history', 'sprocket'].includes(token))) value = 'backup all chat';
      }
    }
    const formatTokens = value.match(/\b(?:pdf|mp4|png|jpeg|svg|tiff|wav|mp3|docx|xlsx|pptx)\b/g);
    if (formatTokens && new Set(formatTokens).size === 1 && /\b(?:turn|convert|make|create|export|save)\b/.test(value) && !/\b(?:not|cannot|without|never|no)\b/.test(value) && !/^does (?:save|saving|export|exporting)\b/.test(value)) {
      const formatWords = new Set('turn convert make create export save document file project picture photo image video movie clip edit finished work copy watchable into as to from pdf mp4 png jpeg svg tiff wav mp3 docx xlsx pptx'.split(' '));
      if (contentWords(value).every(token => formatWords.has(token) || formatTokens.includes(token))) value = `export ${formatTokens[0]}`;
    }
    if (!/\b(?:not|cannot|without|never|no)\b/.test(value)) {
      if (/\b(?:page numbers|number every page|numbered pages|page numbering)\b/.test(value) && contentWords(value).every(token => ['add', 'insert', 'number', 'numbers', 'page', 'pages', 'every', 'numbered', 'numbering', 'document'].includes(token))) value = 'add page number';
      if (/\b(?:total|sum|add)\b/.test(value) && /\bcolumn\b/.test(value) && contentWords(value).every(token => ['sum', 'add', 'column', 'number', 'numbers'].includes(token))) value = 'sum column';
      if (/\b(?:headings?|labels?|headers?)\b/.test(value) && /\b(?:visible|on screen|freeze)\b/.test(value) && contentWords(value).every(token => ['keep', 'top', 'heading', 'visible', 'scroll', 'while', 'down', 'column', 'on', 'screen', 'freeze', 'row', 'first'].includes(token))) value = 'freeze heading scroll';
      if (appId === 'pupster-slides' && /\badd\b/.test(value) && /\bslide\b/.test(value) && contentWords(value).every(token => ['add', 'new', 'slide', 'presentation'].includes(token))) value = 'add slide';
    }
    value = value.replace(/\bshow(?: me)? only (?:the )?(?:[a-z]+ )?rows\b/g, 'filter rows');
    return value;
  }

  semanticSuggestions(text, appId, context) {
    if (!appId || /\b(?:not|never|do not) (?:want|need|wish|intend)(?: to)? (?:delete|remove|erase|format|reset)\b/.test(normalise(text))) return [];
    const query = contentWords(this.matchingQuestion(this.stripApp(text, appId), appId));
    const generic = new Set('file document project work image text word page pages slide slides number row column new add remove delete save open export import print make create change show keep see only all same other first last part screen start end want needs use app not cannot no never'.split(' '));
    const concepts = new Set(['redact', 'translate', 'metadata', 'attachment', 'layer', 'subtotal', 'autofilter', 'hyperlink', 'fullscreen', 'duplicate']);
    const ranked = [];
    for (const item of this.semanticEntries) {
      if (item.entry.app_id !== appId || context.triedAnswerIds.includes(item.entry.id) || item.entry.id.startsWith('tutorial:') || item.entry.purpose_answer === true) continue;
      const matched = query.filter(token => item.tokens.some(candidate => tokenSimilarity(token, candidate) >= 0.88));
      const anchors = matched.filter(token => !generic.has(token) && !ACTION_WORDS.has(token));
      if (!(matched.length >= 2 && anchors.length >= 1) && !anchors.some(token => concepts.has(token))) continue;
      const score = matched.reduce((sum, token) => sum + this.weight(token) * (generic.has(token) ? 0.3 : 1) * (item.questionTokens.includes(token) ? 1.5 : 1), 0);
      ranked.push({entry: item.entry, score, anchors: anchors.length});
    }
    ranked.sort((a, b) => b.score - a.score || b.anchors - a.anchors || a.entry.id.localeCompare(b.entry.id));
    return ranked.filter(item => item.score >= (ranked[0]?.score ?? 0) * 0.57).slice(0, 4);
  }

  beginnerHelp(appId, context, originalQuestion) {
    const tutorial = this.byId.get(`tutorial:${appId}:start`);
    if (tutorial && tutorial.app_id === appId && !context.triedAnswerIds.includes(tutorial.id)) return this.answer(tutorial, context, originalQuestion);
    // A missing or disabled tutorial must not bypass the runtime publication
    // gate. Existing exact questions remain usable in an older answer bank.
    const exact = this.ranked(originalQuestion, appId, context).find(match => match.exact);
    if (exact) return this.answer(exact.entry, context, originalQuestion);
    return this.appHelp(appId, context);
  }

  stripApp(text, appId) {
    const app = this.apps.get(appId);
    if (!app) return String(text ?? '');
    let value = this.canonicaliseAppNames(text);
    for (const name of [app.id, app.name, ...app.aliases].sort((a, b) => b.length - a.length)) {
      const term = normalise(name);
      if (!term) continue;
      if (COMMON_APP_WORDS.has(term)) {
        // "a photo" is still an image when the user has selected Photo.
        // Removing every occurrence used to lose the object being cropped.
        if (value.trim() === term) value = '';
        value = value.replace(new RegExp(`\\b((?:in|using|use|from|about|learn|learning|launch|start|open|teach me|show me|guide for|guide to|basics of|walk me through|begin with|get started with|start with|help with|what is|what are|what does|what can|what s|whats|describe|explain|between)\\s+(?:the\\s+)?)${escapeRegExp(term)}\\b`, 'g'), '$1 ');
        value = value.replace(new RegExp(`\\b${escapeRegExp(term)}\\s+(?:app|application)\\b`, 'g'), ' ');
      } else value = value.replace(new RegExp(`\\b${escapeRegExp(term)}\\b`, 'g'), ' ');
    }
    return value.replace(/\s+/g, ' ').trim();
  }

  detectApps(text) {
    const value = this.canonicaliseAppNames(text);
    const matches = [];
    for (const app of this.apps.values()) {
      const fullName = normalise(app.name);
      let strength = fullName && new RegExp(`\\b${escapeRegExp(fullName)}\\b`).test(value) ? 4 : 0;
      for (const alias of app.aliases) {
        const term = normalise(alias);
        if (!new RegExp(`\\b${escapeRegExp(term)}\\b`).test(value)) continue;
        // Common nouns such as photo, light, sound and design are app names
        // only when their surrounding words actually identify an app.
        const common = COMMON_APP_WORDS.has(term);
        const framed = new RegExp(`(?:\\b(?:in|using|use|from|about|learn|learning|launch|start|open|teach me|show me|guide for|guide to|basics of|walk me through|begin with|get started with|start with|help with|what is|what are|what does|what can|what s|whats|describe|explain|between)\\s+(?:the\\s+)?(?:pupster\\s+)?${escapeRegExp(term)}\\b|\\b${escapeRegExp(term)}\\s+(?:app|application)\\b|^(?:(?:and|also|now|then)\\s+)?${escapeRegExp(term)}$)`).test(value);
        if (!common || framed) strength = Math.max(strength, 2);
      }
      if (strength) matches.push({...app, strength});
    }
    return matches.sort((a, b) => b.strength - a.strength || a.id.localeCompare(b.id));
  }

  ranked(text, appId = null, context = {}) {
    const query = features(this.matchingQuestion(appId ? this.stripApp(text, appId) : text, appId));
    const full = normalise(text);
    const stripped = normalise(appId ? this.stripApp(text, appId) : text);
    const best = new Map();
    for (const variant of this.variants) {
      if (appId && variant.entry.app_id !== appId) continue;
      if (context.triedAnswerIds?.includes(variant.entry.id)) continue;
      const exact = full === variant.normalised || (stripped.length > 2 && stripped === variant.strippedNormalised);
      if (!query.tokens.length && !exact) continue;
      if (!exact && contradictory(query, variant)) continue;
      let matchedQuery = 0;
      const used = new Set();
      for (const token of query.tokens) {
        let similarity = 0;
        let chosen = null;
        for (const candidate of variant.tokens) {
          if (used.has(candidate)) continue;
          const value = tokenSimilarity(token, candidate);
          if (value > similarity) { similarity = value; chosen = candidate; }
        }
        if (chosen) used.add(chosen);
        matchedQuery += this.weight(token) * similarity;
      }
      const queryTotal = query.tokens.reduce((sum, token) => sum + this.weight(token), 0);
      const candidateTotal = variant.tokens.reduce((sum, token) => sum + this.weight(token), 0);
      const recall = queryTotal ? matchedQuery / queryTotal : Number(exact);
      const matchedCandidate = [...used].reduce((sum, token) => sum + this.weight(token), 0);
      const precision = candidateTotal ? matchedCandidate / candidateTotal : 0;
      let score = 0.76 * recall + 0.24 * precision;
      // "How do I add a product?" and "Can I add an item?" carry the
      // same local intent. Extra qualifiers such as "product groups" do not.
      if (!contradictory(query, variant) && query.tokens.length === variant.tokens.length && query.tokens.every(token => variant.tokens.includes(token))) score = 0.995;
      if (exact) score = 1;
      const record = {entry: variant.entry, score, recall, precision, exact};
      const previous = best.get(variant.entry.id);
      if (!previous || previous.score < score || (previous.score === score && exact && !previous.exact)) best.set(variant.entry.id, record);
    }
    return [...best.values()].filter(match => match.exact || (match.score >= 0.70 && match.recall >= 0.72))
      .sort((a, b) => b.score - a.score || Number(b.exact) - Number(a.exact) || b.recall - a.recall || a.entry.id.localeCompare(b.entry.id));
  }

  answer(entry, context, originalQuestion) {
    const lastSteps = Array.isArray(entry.steps) ? entry.steps.filter(step => typeof step === 'string') : [];
    const pendingChoices = [...new Set(Array.isArray(entry.next_answer_ids) ? entry.next_answer_ids : [])].map(id => this.byId.get(id))
      .filter(nextEntry => nextEntry && nextEntry.id !== entry.id && !context.triedAnswerIds.includes(nextEntry.id)).slice(0, 3)
      .map(nextEntry => ({id: `answer:${nextEntry.id}`, label: nextEntry.question, kind: 'answer', answerId: nextEntry.id}));
    const next = {...context, appId: entry.app_id, lastAnswerId: entry.id, lastQuestion: originalQuestion, pendingChoices, pendingQuestion: null, flow: null, historyRequested: false, lastSteps, currentStep: null, instructionMode: false};
    return response(next, {
      text: entry.answer,
      steps: lastSteps,
      question: typeof entry.follow_up === 'string' ? entry.follow_up : null,
      answerId: entry.id,
      choices: pendingChoices.map(({id, label}) => ({id, label})),
    });
  }

  clarifyApps(text, context, apps = null) {
    const enabledApps = [...new Set(this.entries.map(entry => entry.app_id))];
    const ids = apps?.length ? [...new Set(apps)] : enabledApps.filter(id => !['suite-help', 'problem-report', 'paid-support', 'mesh', 'assistant', 'phone-help', 'computer-help', 'household-help'].includes(id));
    const pendingChoices = ids.filter(id => this.apps.has(id)).slice(0, 22).map(id => ({id: `app:${id}`, label: this.apps.get(id).name, kind: 'app', appId: id}));
    return response({...context, pendingChoices, pendingQuestion: text, flow: null}, {
      text: 'I can help with that using the prepared information for the app you are using.',
      question: 'Which Pupster app is this about?',
      choices: pendingChoices.map(({id, label}) => ({id, label})), status: 'clarify',
    });
  }

  clarifyAnswers(matches, text, context) {
    const pendingChoices = matches.slice(0, 4).map(({entry}) => ({id: `answer:${entry.id}`, label: entry.question, kind: 'answer', answerId: entry.id}));
    return response({...context, pendingQuestion: text, pendingChoices, flow: null}, {
      text: 'A few prepared answers could fit. Please choose the question closest to yours.',
      question: 'Which of these best describes what you need?',
      choices: pendingChoices.map(({id, label}) => ({id, label})), status: 'clarify',
    });
  }

  flowNode(flowId, nodeId, context, trail = []) {
    const flow = this.flows.get(flowId);
    const node = flow?.nodeMap.get(nodeId);
    if (!node) return this.fallback(context, 'I do not have a suitable prepared troubleshooting step for that result.');
    const pendingChoices = (Array.isArray(node.choices) ? node.choices : []).filter(choice => typeof choice.label === 'string' && flow.nodeMap.has(choice.next))
      .map((choice, index) => ({id: `flow:${flowId}:${nodeId}:${index}`, label: choice.label, kind: 'flow', flowId, nodeId: choice.next}));
    const next = {...context, flow: {id: flowId, nodeId, trail: trail.slice(-20)}, pendingChoices, pendingQuestion: null};
    return response(next, {
      text: pendingChoices.length ? `Let us check one detail for “${flow.title}”.` : node.prompt,
      question: pendingChoices.length ? node.prompt : null,
      steps: !pendingChoices.length && typeof node.outcome === 'string' ? [node.outcome] : [],
      choices: pendingChoices.map(({id, label}) => ({id, label})), status: 'flow',
    });
  }

  startFlow(flowId, context) {
    const flow = this.flows.get(flowId);
    if (!flow || context.failedFlowIds?.includes(flowId)) return null;
    const nodeId = flowId === 'cannot-open' && context.appId && !['launcher', 'suite-help'].includes(context.appId) && flow.nodeMap.has('blank') ? 'blank' : flow.start;
    return this.flowNode(flowId, nodeId, context);
  }

  inferFlow(text, appId) {
    const value = this.matchingQuestion(text);
    if (appId === 'pupster-pos' && /\b(?:card|payment|charged|terminal)\b/.test(value) && /\b(?:uncertain|unclear|twice|again|unsure|unknown|not sure)\b/.test(value)) return 'pos-card-uncertain';
    if (appId === 'pupster-hq' && /\b(?:change|edit|update|record)\b/.test(value) && /\b(?:missing|appeared|appear|not|other computer)\b/.test(value)) return 'hq-missing-change';
    if (/\b(?:save|saving|saved)\b/.test(value) && /\b(?:cannot|not|fail|fails|failed|error|unable|permission|space)\b/.test(value)) return 'cannot-save';
    if (/\b(?:export|exporting|output)\b/.test(value) && /\b(?:cannot|not|fail|fails|failed|error|missing|wrong|stops)\b/.test(value)) return 'export-fails';
    if (/\b(?:open|opening|launch|start)\b/.test(value) && /\b(?:cannot|not|fail|fails|failed|error|unable|nothing)\b/.test(value)) return 'cannot-open';
    if (/\b(?:import|imported|document)\b/.test(value) && /\b(?:wrong|changed|missing|looks different)\b/.test(value)) return 'file-looks-wrong';
    if (/\b(?:network|server|shared drive|whole office)\b/.test(value) && /\b(?:cannot|not|outage|down|offline|unavailable)\b/.test(value)) return 'network-outage';
    return null;
  }

  failed(context) {
    const triedAnswerIds = [...new Set([...context.triedAnswerIds, context.lastAnswerId].filter(Boolean))];
    const next = {...context, triedAnswerIds, pendingChoices: [], pendingQuestion: null};
    if (context.flow) {
      next.failedFlowIds = [...new Set([...next.failedFlowIds, context.flow.id])];
      next.flow = null;
      return this.fallback(next, 'That troubleshooting path has not solved the problem. I will keep the steps already tried in this conversation so they can be included in a problem report.');
    }
    const relatedFlow = this.inferFlow(context.lastQuestion ?? '', context.appId)
      ?? (/\b(?:save|saving|saved)\b/.test(normalise(context.lastQuestion)) ? 'cannot-save' : null)
      ?? (/\b(?:open|opening|launch|start)\b/.test(normalise(context.lastQuestion)) ? 'cannot-open' : null);
    const flow = relatedFlow && this.startFlow(relatedFlow, next);
    if (flow) return flow;
    return this.fallback(next, 'Thank you for telling me. I will not repeat that answer. Please describe what happened after the last step, including the exact error if there is one.');
  }

  history(text, context, history) {
    const references = (Array.isArray(history) ? history : []).filter(item => item && typeof item.chatId === 'string' && typeof item.excerpt === 'string')
      .slice(0, 5).map(item => ({chatId: safeString(item.chatId, 100), messageId: safeString(item.messageId, 100), title: safeString(item.title, 150) || 'Earlier chat', excerpt: safeString(item.excerpt, 400)}));
    const next = {...context, pendingChoices: [], pendingQuestion: null, historyRequested: true, historyQuery: text};
    if (!references.length) return response(next, {text: 'I could not find an earlier saved message to reference for that question. You can open a previous chat from the chat list, or tell me a little more about the topic.', status: 'fallback'});
    return response(next, {
      text: 'Here are related messages from your saved chats. These are previous conversation notes, so they do not confirm that a fix worked or that a feature is available.',
      references,
    });
  }

  fallback(context, text = null) {
    return response({...context, pendingChoices: [], pendingQuestion: null}, {
      text: text ?? 'I apologise I have not been able to help you today. I do not have enough reliable Pupster information to answer this question yet.',
      question: 'Please tell me the app name, what you expected to happen, and what actually happened. If you remain stuck, use Report a Problem to prepare a local report for Senior Admin.',
      status: 'fallback',
    });
  }

  respond({text = '', appId = 'auto', context = {}, choiceId = null, history = []} = {}) {
    let state = cleanContext(context);
    const input = safeString(text, 8000).trim();
    const value = normalise(input);

    if (choiceId !== null) {
      const choice = state.pendingChoices.find(item => item.id === choiceId);
      if (!choice) return response(state, {text: 'That choice is no longer available. Please select one of the current choices or ask your question again.', question: state.pendingQuestion || null, choices: state.pendingChoices.map(({id, label}) => ({id, label})), status: 'clarify'});
      if (choice.kind === 'app' && this.apps.has(choice.appId)) {
        const original = state.pendingQuestion || input;
        state = {...state, appId: choice.appId, pendingChoices: [], pendingQuestion: null, flow: null};
        if (!original || ['help', 'help me', 'what can you do'].includes(normalise(original))) return this.appHelp(choice.appId, state);
        return this.respond({text: original, appId: choice.appId, context: state, history});
      }
      if (choice.kind === 'answer' && this.byId.has(choice.answerId)) return this.answer(this.byId.get(choice.answerId), state, state.pendingQuestion || input);
      if (choice.kind === 'flow' && this.flows.has(choice.flowId)) {
        const trail = [...(state.flow?.trail ?? []), state.flow?.nodeId].filter(Boolean);
        return this.flowNode(choice.flowId, choice.nodeId, state, trail);
      }
      return this.fallback({...state, pendingChoices: []}, 'I cannot use that choice. Please ask your question again.');
    }

    if (!value) return response(state, {text: 'Hello. I am Sprocket, Pupster Assistant. Which app or problem would you like help with?', status: 'clarify'});
    // A typed app/choice label has exactly the same validation as its button.
    const canonicalValue = this.canonicaliseAppNames(input);
    const typedChoice = state.pendingChoices.find(choice => normalise(choice.label) === value || (choice.kind === 'app' && [choice.appId, this.apps.get(choice.appId)?.name, ...(this.apps.get(choice.appId)?.aliases ?? [])].some(alias => normalise(alias) === canonicalValue)));
    if (typedChoice) return this.respond({text: input, appId, context: state, choiceId: typedChoice.id, history});

    const detected = this.detectApps(input);
    const strongest = detected.length ? detected.filter(app => app.strength === detected[0].strength) : [];
    const explicitApp = this.apps.has(appId) ? appId : null;
    const selected = explicitApp ?? (this.apps.has(state.appId) ? state.appId : null);
    let currentApp = explicitApp ?? (strongest.length === 1 ? strongest[0].id : selected);
    if (strongest.length > 1 && !explicitApp) currentApp = null;
    const beginnerText = detected.length > 1 ? detected.reduce((remaining, app) => this.stripApp(remaining, app.id), input) : input;
    const beginner = this.isBeginnerRequest(beginnerText, currentApp);
    const purpose = this.isPurposeRequest(beginnerText, currentApp);

    if (/^(?:hi|hello|hey|good morning|good afternoon|good evening|kia ora)(?: sprocket)?$/.test(value)) return response({...state, pendingChoices: [], pendingQuestion: null}, {text: 'Hello. I am Sprocket, Pupster Assistant. I can help with Pupster apps and phone, computer and household technology troubleshooting using local knowledge. What would you like help with?'});
    if (/^(?:thanks|thank you|cheers|thanks sprocket|thank you sprocket)$/.test(value)) return response(state, {text: 'You are welcome. Tell me if you need help with anything else.'});
    if (/^(?:who are you|what are you|what is your name|whats your name|what s your name|who is sprocket|what is sprocket|are you ai|are you an ai|are you a robot)\??$/.test(value)) return response({...state, pendingChoices: [], pendingQuestion: null}, {text: 'I am Sprocket, Pupster Assistant. I can generate replies with a small local AI model when it is installed, using Pupster knowledge and our current conversation. I also have stored guides and troubleshooting paths. Your conversations are saved on this computer so you can return to them.'});
    const chatInstructions = /\b(?:how|where)\b/.test(value) && /\b(?:find|search|open|reopen|rename|delete|export|save|copy|back up|backup)\b/.test(value) && /\b(?:chat|chats|conversation|conversations|history)\b/.test(value);
    const memoryRequest = /\b(?:what did we (?:discuss|talk|cover)|last time|remember (?:what we|our (?:(?:earlier|previous|past|saved) )?(?:chat|chats|conversation|conversations|discussion)|my (?:earlier|previous|last) (?:chat|chats|question|problem))|(?:do|can) you remember)\b/.test(value)
      || /^(?:my |our )?(?:previous|earlier|past|saved) (?:chat|chats|conversation|conversations)$/.test(value);
    if (!chatInstructions && memoryRequest) return this.history(input, state, history);
    if (!beginner && /\b(?:one (?:step|instruction) at a time|one by one|step by step please)\b/.test(value)) {
      const steps = Array.isArray(state.lastSteps) ? state.lastSteps.filter(step => typeof step === 'string') : [];
      if (!steps.length) {
        const prepared = this.ranked(input, this.apps.has(appId) ? appId : state.appId || null, state).find(match => match.exact);
        if (prepared) return this.answer(prepared.entry, state, input);
        return response(state, {text: 'That answer has no separate prepared steps. Tell me which instruction or term you want help with; I will use the information available in my answer library.'});
      }
      return response({...state, instructionMode: true, currentStep: 0, pendingChoices: [], pendingQuestion: null, flow: null}, {
        text: `Step 1 of ${steps.length}.`, steps: [steps[0]], question: 'Tell me “next step” when you are ready, or explain what happened if you are stuck.',
      });
    }
    if (state.instructionMode && /^(?:next|next step|continue|done|previous step|back|repeat that step)$/.test(value)) {
      const steps = Array.isArray(state.lastSteps) ? state.lastSteps.filter(step => typeof step === 'string') : [];
      let index = Number.isInteger(state.currentStep) ? state.currentStep : 0;
      if (['back', 'previous step'].includes(value)) index = Math.max(0, index - 1);
      else if (value !== 'repeat that step') index++;
      if (index >= steps.length) return response({...state, instructionMode: false, currentStep: null}, {text: 'That is the end of the prepared steps. Did they solve the problem? If they did not, tell me what happened so I can choose another prepared path.'});
      return response({...state, currentStep: index}, {text: `Step ${index + 1} of ${steps.length}.`, steps: [steps[index]], question: 'Tell me “next step” when you are ready, or explain what happened if you are stuck.'});
    }
    if (/^(?:that |it |this |those steps |the instructions )?(?:did not|does not|didnt|doesnt|has not|have not|still does not|still did not|still doesnt|still didnt) (?:work|help|fix it|solve it)(?:.*)?$/.test(value)
      || /^(?:still (?:not working|broken|failing|fails)|no luck|same (?:problem|error)|that failed|nothing changed|tried that already|i tried that|i already tried that)$/.test(value)) return this.failed(state);
    if (state.flow && /^(?:back|go back|previous step)$/.test(value)) {
      const trail = Array.isArray(state.flow.trail) ? [...state.flow.trail] : [];
      const nodeId = trail.pop();
      if (nodeId) return this.flowNode(state.flow.id, nodeId, state, trail);
    }
    if (/^(?:connect to|control|take control|unlock|grant (?:me |pupster )?access|authorise|authorize|charge (?:me|my)|pay |send (?:the |a )?(?:support )?request)/.test(value)) return response({...state, pendingChoices: [], pendingQuestion: null}, {
      text: 'I can explain the support process, but a chat message cannot grant remote access, send a request, approve work or start a charge. Company-wide Pupster support must be separately authorised by Senior Admin at NZ$200 per hour through the actual support process.', status: 'fallback',
    });

    // A fresh technical question leaves any old diagnostic branch behind.
    state = {...state, pendingChoices: [], pendingQuestion: null, flow: null, historyRequested: false, instructionMode: false};
    const unknownApp = this.unknownBrandedApp(input);
    if (unknownApp) {
      const clarification = this.clarifyApps('help', {...state, unrecognisedQuestion: input});
      return {...clarification, text: `I do not recognise “${unknownApp}” as an app in this Pupster suite. Please choose the app you mean, or check its name.`};
    }
    if (currentApp) state.appId = currentApp;

    if (purpose) {
      if (detected.length > 1 && !explicitApp) return this.clarifyApps(input, state, detected.map(app => app.id));
      return currentApp ? this.purposeHelp(currentApp, state, input) : this.clarifyApps(input, state);
    }

    const shortName = detected.length === 1 && [detected[0].id, detected[0].name, ...detected[0].aliases].some(alias => normalise(alias) === this.matchingQuestion(canonicalValue));
    const correction = detected.length === 1 && /^(?:actually )?(?:i meant|i mean|no i meant|switch to|change to)$/.test(this.stripApp(input, detected[0].id));
    if ((shortName && value !== this.matchingQuestion(value)) || correction) return this.purposeHelp(currentApp, state, input);
    if (/^(?:how|show me how|can you show me|how do i start|let s start|lets start)$/.test(value)) return currentApp ? this.beginnerHelp(currentApp, state, input) : this.clarifyApps(input, state);

    if (beginner) {
      if (detected.length > 1 && !explicitApp) return this.clarifyApps(input, state, detected.map(app => app.id));
      return currentApp ? this.beginnerHelp(currentApp, state, input) : this.clarifyApps(input, state);
    }

    if (['help', 'help me', 'what can you do', 'show help', 'start', 'getting started'].includes(value)) return currentApp ? this.appHelp(currentApp, state) : this.clarifyApps(input, state);
    if (strongest.length === 1 && [strongest[0].id, strongest[0].name, ...strongest[0].aliases].some(alias => normalise(alias) === value)) return this.appHelp(strongest[0].id, state);

    let matches = this.ranked(input, currentApp, state);
    // An exact question is retained even if it happens to name a different app
    // for comparison (for example Photo versus Light).
    if (!matches.some(match => match.exact)) {
      const globalExact = this.ranked(input, null, state).filter(match => match.exact);
      if (globalExact.length && (!currentApp || globalExact.some(match => match.entry.app_id === currentApp))) matches = globalExact;
    }

    const stripped = currentApp ? this.stripApp(input, currentApp) : input;
    const queryFeatures = features(this.matchingQuestion(stripped, currentApp));
    const compound = /\b(?:but|and|also)\b/.test(value) && Object.keys(queryFeatures.polarity).filter(word => ACTION_WORDS.has(word)).length > 1 && queryFeatures.problem;
    if (compound && !matches.some(match => match.exact)) return response(state, {
      text: 'You have described more than one symptom. I need to handle one at a time so I do not give you the wrong instructions.',
      question: 'Which part should we check first? Include the app name and that one symptom.', status: 'clarify',
    });

    const best = matches[0];
    const generic = !currentApp && queryFeatures.tokens.length <= 5 && queryFeatures.tokens.some(token => GENERIC_ACTIONS.has(token))
      && !queryFeatures.tokens.some(token => ['difference', 'between', 'versus', 'vs'].includes(token));
    if (generic && !queryFeatures.problem) {
      const likelyApps = [...new Set(matches.filter(match => match.score >= (best?.score ?? 1) - 0.15).map(match => match.entry.app_id))];
      return this.clarifyApps(input, state, likelyApps.length > 1 ? likelyApps : null);
    }
    // "Writer will not open" says nothing about encryption or a particular
    // file. Ask a diagnostic question before offering a more qualified fix.
    if (best && !best.exact && queryFeatures.problem && (queryFeatures.tokens.length <= 2 || best.precision < 0.60)) {
      const flowId = this.inferFlow(input, currentApp);
      const flow = flowId && this.startFlow(flowId, {...state, lastQuestion: input});
      if (flow) return flow;
    }
    if (!best) {
      const related = this.semanticSuggestions(input, currentApp, state);
      if (related.length) return this.clarifyAnswers(related, input, state);
      const flowId = this.inferFlow(input, currentApp);
      const flow = flowId && this.startFlow(flowId, {...state, lastQuestion: input});
      if (flow) return flow;
      if (!currentApp && queryFeatures.tokens.some(token => GENERIC_ACTIONS.has(token))) return this.clarifyApps(input, state);
      return this.fallback({...state, lastQuestion: input});
    }

    const near = matches.filter(match => match.score >= best.score - 0.045 && match.score >= 0.76);
    if (!currentApp && new Set(near.map(match => match.entry.app_id)).size > 1) return this.clarifyApps(input, state, near.map(match => match.entry.app_id));
    if (best.exact && near.filter(match => match.exact).length === 1) return this.answer(best.entry, state, input);
    if (near.length > 1) return this.clarifyAnswers(near, input, state);
    // Very short questions need an exact match or a clarification, and an
    // unmatched important word must not be silently discarded.
    if (best.score >= 0.84 && best.recall >= 0.84 && best.precision >= 0.60 && queryFeatures.tokens.length >= 2) return this.answer(best.entry, state, input);
    if (best.score >= 0.99 && best.precision === 1 && queryFeatures.tokens.length === 1) return this.answer(best.entry, state, input);
    return this.clarifyAnswers(matches, input, state);
  }

  appHelp(appId, context) {
    const entries = this.entries.filter(entry => entry.app_id === appId && !context.triedAnswerIds.includes(entry.id))
      .sort((left, right) => Number(right.id === `tutorial:${appId}:start`) - Number(left.id === `tutorial:${appId}:start`)).slice(0, 5);
    if (!entries.length) return this.fallback({...context, appId}, `I do not have enabled prepared answers for ${this.apps.get(appId)?.name ?? 'that app'} in this library.`);
    const pendingChoices = entries.map(entry => ({id: `answer:${entry.id}`, label: entry.question, kind: 'answer', answerId: entry.id}));
    return response({...context, appId, pendingChoices, pendingQuestion: null, flow: null}, {
      text: `What would you like to know about ${this.apps.get(appId).name}? You can choose a question or type your own.`,
      choices: pendingChoices.map(({id, label}) => ({id, label})), status: 'clarify',
    });
  }
}

export default SprocketEngine;
