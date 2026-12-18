// Device support is a conversation, not an app-name guess. Checked procedures
// supply each action; the local model can explain the current action in words.
import {HOME_PLATFORMS, SCOPE_TOPICS, householdDevice, householdTopic, networkScope} from './home.mjs';
import {isUpdateTopic, updateTopic, updateFollowup, recoverUpdateRequest, updateReply} from './updates.mjs';
const categories = new Set(['phone-help', 'computer-help', 'household-help']);
const tidy = value => String(value || '').slice(0, 8000).toLowerCase().replace(/[’‘]/g, "'").replace(/wi[ -]?fi/g, 'wifi');
const phoneWords = /\b(?:iphone|android|samsung (?:galaxy|phone|[aszmf]\d+)|galaxy|pixel|cell ?phone|mobile phone|phone|ipad)\b/;
const computerWords = /\b(?:computer|laptop|desktop|windows|macbook|imac|mac mini|macos|mac|linux|chromebook|pc)\b/;
const historyOrSupport = /\b(?:previous chats?|earlier chats?|last time|what did we|paid support|remote access|authoris[ez]|authoriz[ez]|support request|hourly rate|how much|prices?|payment)\b/;
const resultFailed = /^(?:no|no luck|not yet|next(?: step)?|continue|done|still not working|same problem|that failed|nothing changed|(?:that|it|this) (?:didn't|did not|doesn't|does not|still doesn't) (?:work|help)|i (?:already )?(?:tried|did) that)[.! ]*$/;
const resultFixed = /^(?:yes|fixed|solved|it works(?: now)?|that worked|it's working(?: now)?|problem solved|working now)[.! ]*$/;
const explainWords = /\b(?:explain|simpler|easy words|easy language|what does .+ mean|why (?:that|this|do|should)|what is|how does)\b/;
const confusedWords = /^(?:what|huh|sorry|what do you mean|i (?:don't|do not|dont) understand|i (?:am |'m )?confused|that makes no sense)[?!. ]*$/;
function withoutNegatedHazards(text) {
  return tidy(text).replace(/\b(?:not|no|isn't|is not|aren't|are not|without)\s+(?:any\s+)?(?:swollen|swelling|bulging|smoke|smoking|sparks|sparking|burning|wet|liquid damage|water damage)\b/g, '');
}

function device(text) {
  const s = tidy(text);
  const hasPhone = phoneWords.test(s), hasComputer = computerWords.test(s);
  const household = householdDevice(text, {hasPhone, hasComputer});
  if (household) return household;
  if (hasPhone && hasComputer && /\b(?:and|also|both|versus|vs)\b/.test(s)) return {ambiguous: true};
  let platform = /\biphone\b/.test(s) ? 'ios' : /\bipad\b/.test(s) ? 'ipados' : /\bandroid\b|\bgalaxy\b|\bpixel\b|\bsamsung (?:phone|[aszmf]\d+)\b/.test(s) ? 'android' : /\bwindows\b/.test(s) ? 'windows' : /\bmacbook\b|\bimac\b|\bmac(?:os| mini)?\b/.test(s) ? 'mac' : /\blinux\b/.test(s) ? 'linux' : /\bchromebook\b/.test(s) ? 'chromeos' : null;
  const kind = ['ios', 'ipados', 'android'].includes(platform) ? 'phone' : platform ? 'computer' : hasPhone ? 'phone' : hasComputer ? 'computer' : null;
  const model = text.match(/\b(?:iPhone\s*(?:\d{1,2}(?:\s*(?:Pro|Max|Plus|Mini))*|SE(?:\s*(?:[123](?:st|nd|rd)?(?:\s*gen(?:eration)?)?))?)|(?:Samsung\s+)?Galaxy\s+[A-Z]?\d{1,3}(?:\s*(?:Ultra|Plus|FE|5G|\+))*|Samsung\s+[ASZMF]\d{1,3}(?:\s*(?:Ultra|Plus|FE|5G|\+))*|(?:Google\s+)?Pixel\s+\d{1,2}a?(?:\s*(?:Pro|XL|Fold))*|(?:MacBook(?:\s+Pro|\s+Air)?|iMac|Mac mini)[^,.?!\n]{0,35}\b(?:20\d{2}|M[1-9])|(?:Dell|HP|Lenovo|Acer|Asus|Surface)\s+(?:(?:Latitude|Inspiron|Pavilion|ThinkPad|Aspire|ProBook|EliteBook|Pro)\s+)?[A-Z0-9-]*\d[A-Z0-9-]*)/i)?.[0]?.trim().slice(0, 100) || null;
  return {kind, platform, model};
}

function topic(text) {
  const s = withoutNegatedHazards(text);
  const update = updateTopic(text);
  const rules = [
    ['account', /\b(?:activation lock|icloud lock|frp|bitlocker|forgot(?:ten)? (?:my |the )?(?:password|passcode)|bypass.*(?:lock|password)|unlock.*(?:phone|computer))\b/],
    ['reset', /\b(?:factory reset|wipe|erase|format|reinstall)\b/],
    ['hardware', /\b(?:replace|replacement|upgrade|install|remove)\b.*\b(?:battery|screen|display|ssd|ram|memory|hard drive|charging port)\b|\b(?:solder|motherboard|logic board|power supply|psu|capacitor)\b/],
    ['broken-screen', /\b(?:crack(?:ed)?|shatter(?:ed)?|smashed|broken glass|green lines|screen lifting)\b/],
    ['liquid', /\b(?:liquid|wet|water damage|waterdrop|water drop|moisture|spilled|fell (?:in|into).*(?:water|toilet|pool))\b/],
    ['overheat', /\b(?:overheat(?:ing)?|too hot|very hot|temperature warning|thermal shutdown|burning hot)\b/],
    ['no-power', /\b(?:won't|will not|doesn't|does not|cannot|can't|not) (?:turn on|power on|boot|start)|\b(?:dead|no power|not booting)\b/],
    ['battery', /\b(?:battery drain|battery life|battery health|battery runs|battery dies|losing charge|flat battery)\b/],
    ['charge', /\bcharg(?:e|es|ed|ing|er)\b|\bplugged in\b.*\bbattery\b/],
    ['no-service', /\b(?:no service|not registered|no sim|invalid sim|sos only|emergency calls only|no signal|cannot (?:make|receive) calls|can't (?:make|receive) calls|calls? fail)\b/],
    ['mobile-data', /\b(?:mobile data|cellular data|4g|5g)\b/],
    ['wifi', /\b(?:wifi|internet|ethernet|network connection)\b/],
    ['bluetooth', /\b(?:bluetooth|pairing|won't pair|cannot pair|can't pair)\b/],
    ['grayscale', /\b(?:grey|gray|greyscale|grayscale|black and white|no colours|no colors)\b/],
    ['black-screen', /\b(?:black screen|blank screen|screen (?:is |stays? |went )?(?:black|blank)|rings? but|rings?.*screen|no display)\b/],
    ['touch', /\b(?:touchscreen|touch screen|touch (?:doesn't|does not|not)|ghost touch|screen (?:doesn't|does not|not) respond)\b/],
    ['microphone', /\b(?:microphone|mic|people (?:can't|cannot) hear|can't hear me|cannot hear me|voice (?:is )?missing)\b/],
    ['sound', /\b(?:sound|speaker|audio|headphone|earpiece|cannot hear|can't hear|silent)\b/],
    ['camera', /\b(?:camera|webcam)\b/],
    ['storage', /\b(?:storage|disk full|drive full|space|memory full)\b/],
    ['printer', /\b(?:printer|printing|print queue)\b/],
    ['keyboard', /\b(?:keyboard|trackpad|touchpad|mouse|keys not|can't type|cannot type)\b/],
    ['drive', /\b(?:external drive|usb drive|hard drive|ssd|flash drive|drive missing|clicking drive)\b/],
    ['usb', /\b(?:usb|dock|hub|accessory|accessories)\b/],
    ['crash', /\b(?:blue screen|stop code|crash|crashing|restarting|reboots|boot loop)\b/],
    ['slow', /\b(?:slow|lag|laggy|sluggish|freez(?:e|es|ing)|frozen|unresponsive|stuck)\b/],
    ['app', /\b(?:app|application|program)\b/],
  ];
  return rules.slice(0,6).find(([, pattern]) => pattern.test(s))?.[0] || update || rules.slice(6).find(([, pattern]) => pattern.test(s))?.[0] || null;
}

function hazard(text) {
  // A negated symptom must not become a positive danger report.
  const s = withoutNegatedHazards(text);
  if (/\b(?:swollen|swelling|bulging|battery puffed|battery expanding|screen (?:is )?(?:lifting|pushing out)|trackpad (?:is )?(?:lifting|raised))\b/.test(s)) return 'swollen';
  if (/\b(?:smoke|smoking|sparks|sparking|burning smell|hissing battery|on fire|flames)\b/.test(s)) return 'electrical';
  if (/\b(?:wet|liquid|moisture|water damage|spilled|waterdrop|water drop|fell (?:in|into).*(?:water|toilet|pool))\b/.test(s)) return 'liquid';
  return null;
}

function wasTried(step, text) {
  const s = tidy(text);
  if (!/\b(?:already|tried|tested|restarted|rebooted|checked|changed|swapped|didn't help|did not help)\b/.test(s)) return false;
  return (step.tried || []).some(word => new RegExp(word, 'i').test(s));
}

function restartInstruction(model) {
  const s = tidy(model);
  const number = Number(s.match(/iphone\s*(\d+)/)?.[1] || 0);
  if (number >= 8 || /iphone se\s*(?:2|3)/.test(s)) return 'For this iPhone, quickly press and release Volume Up, then Volume Down. Hold the Side button until the Apple logo appears; this can take over 10 seconds. A force restart is different from erasing the phone.';
  if (number === 7) return 'For iPhone 7 or 7 Plus, hold the Side and Volume Down buttons together until the Apple logo appears. This can take over 10 seconds.';
  if ((number && number <= 6) || /iphone se\s*1/.test(s)) return 'For this older iPhone, hold the Home and Side (or Top) buttons together until the Apple logo appears, around 10 seconds.';
  if (/galaxy|samsung\s+[aszmf]\d/.test(s)) return 'For a Samsung Galaxy, hold the Side/Power and Volume Down buttons together for at least 7 seconds. Release when the Samsung logo appears and the phone vibrates.';
  return 'The force-restart button sequence depends on the exact model. Tell me the full model before trying a button combination; do not choose a recovery-menu erase option.';
}

export class RepairAssistant {
  constructor({engine}) {
    this.engine = engine;
    this.guides = (engine.entries || []).filter(entry => categories.has(entry.app_id) && entry.repair).map(entry => ({...entry, repair: {...entry.repair, checks: entry.repair.checks.map((check, index) => ({...check, text: entry.steps[index]}))}}));
  }
  guide(state) {
    if(state.platform==='router'&&state.networkScope==='one'&&SCOPE_TOPICS.has(state.topic))return this.guides.find(g=>g.repair.platform==='router'&&g.repair.topic==='one-device');
    return this.guides.find(g => g.repair.topic === state.topic && (g.repair.platform === state.platform || state.platform === 'ipados' && g.repair.platform === 'ios'))
      || this.guides.find(g => g.repair.topic === state.topic && g.repair.platform === state.kind);
  }
  reply(state, prepared, {text, question = null, steps = [], actions = [], source = null, explain = false} = {}) {
    const choices = actions.map(([action, label]) => ({id: 'repair:' + action, label, kind: 'repair'}));
    return {text, question, steps, choices: choices.map(({id, label}) => ({id, label})), answerId: null, status: 'repair', mode: 'repair-guide', references: [], sources: source ? [{id: source.id, title: source.question, url: source.evidence?.find(s => s.startsWith('https://')) || null, updated_at: source.verified_at}] : [], context: {...prepared.context, appId: state.kind === 'home' ? 'household-help' : state.kind === 'phone' ? 'phone-help' : 'computer-help', repair: state, pendingChoices: choices, pendingQuestion: null, flow: null, instructionMode: false, historyRequested: false, lastSteps: steps}, ...(explain ? {repairExplanation: true, repairFacts: source?.answer + '\n' + (source?.steps || []).join('\n')} : {})};
  }
  identify(state, prepared) {
    if(state.kind==='home'){
      if(!state.platform||state.platform==='household')return this.reply(state,prepared,{text:'I can help with common household technology. Let us check one problem at a time.',question:'Which part of your home setup needs help?',actions:[['platform:router','Router, Wi-Fi or internet'],['platform:tv','TV or streaming'],['platform:printer','Printer'],['platform:smart-home','Smart-home device'],['platform:console','Games console']]});
      if(state.topic==='reset-question')return this.reply(state,prepared,{text:'A normal restart keeps settings. A factory reset can erase the configuration and disconnect devices.',question:'Which do you mean?',actions:[['topic:restart','Normal restart'],['topic:factory-reset','Factory reset / erase settings']]});
      if(!state.topic)return this.reply({...state,awaiting:'symptom'},prepared,{text:state.platform==='router'?'I can help with your router or modem. Tell me what is happening so we can choose the right checks.':'Describe what stopped working and anything that changed just before it happened.',question:'What is the main problem?',actions:state.platform==='router'?[['topic:no-internet','No internet'],['topic:dropouts','It keeps disconnecting'],['topic:slow-network','Slow internet'],['topic:weak-signal','Weak Wi-Fi in some rooms'],['topic:wifi-password','Wi-Fi password problem'],['topic:router-power','It will not power on']]:[['topic:'+householdTopic('',state.platform),'Connection problem']]});
      if(state.platform==='router'&&state.networkScope==='unknown'&&SCOPE_TOPICS.has(state.topic))return this.reply({...state,awaiting:'network-scope'},prepared,{text:'Try the same familiar web page on another phone or computer connected to this Wi-Fi. Use Wi-Fi rather than mobile data for that comparison.',question:'Does that second device have internet?',actions:[['scope:one','Yes, only the first device fails'],['scope:all','No, both devices fail']]});
      if(state.platform==='router'&&SCOPE_TOPICS.has(state.topic)&&!state.networkScope)return this.reply({...state,awaiting:'network-scope'},prepared,{text:'First we will check whether this is one device or a shared connection problem.',question:'Does it affect one device or several devices at home?',actions:[['scope:one','Only one device'],['scope:all','Several or all devices'],['scope:unknown','I am not sure']]});
      if(!state.model)return this.reply({...state,awaiting:'model'},prepared,{text:'The make and model help me avoid guessing buttons, menu names or light meanings. We can also start with general checks.',question:'What make and model is it? For router help, include your broadband provider if you know it. Do not send passwords or account numbers.',actions:[['general','I do not know the model']]});
      return this.step({...state,awaiting:'result'},prepared);
    }
    if (!state.kind) return this.reply(state, prepared, {text: 'I can help with phones and computers. Let us check one device at a time.', question: 'Is this a phone or a computer?', actions: [['kind:phone', 'Phone or tablet'], ['kind:computer', 'Computer']]});
    if (!state.platform) return this.reply(state, prepared, {text: 'I will use instructions for your type of device.', question: state.kind === 'phone' ? 'Is it an iPhone/iPad or an Android phone?' : 'Is it a Windows computer, a Mac, or another system?', actions: state.kind === 'phone' ? [['platform:ios', 'iPhone'], ['platform:ipados', 'iPad'], ['platform:android', 'Android']] : [['platform:windows', 'Windows'], ['platform:mac', 'Mac'], ['platform:linux', 'Linux'], ['platform:chromeos', 'Chromebook']]});
    if (isUpdateTopic(state.topic)) return updateReply(this, state, prepared);
    if (!state.model) return this.reply({...state, awaiting: 'model'}, prepared, {text: 'Before we check the fault, I need to identify the device.', question: 'What make and model is it? For example, iPhone 13, Samsung Galaxy S20, or Dell Latitude 5420. No serial number, password or IMEI is needed.', actions: [['general', 'I do not know the model']]});
    if (!state.topic) return this.reply({...state, awaiting: 'symptom'}, prepared, {text: 'Tell me what is happening and what you have already tried. Menu names can vary by software version.', question: 'What is the main problem with the device?', actions: [['topic:charge', 'Not charging'], ['topic:no-power', 'Will not start'], ['topic:wifi', 'Wi-Fi or internet'], ['topic:slow', 'Slow or freezing'], ['topic:sound', 'Sound problem']]});
    return this.step({...state, awaiting: 'result'}, prepared);
  }
  step(state, prepared, backwards = false) {
    const guide = this.guide(state);
    if (!guide) return this.reply({...state, awaiting: 'symptom'}, prepared, {text: 'I do not yet have a checked procedure for that combination of device and problem. I can still help you describe the fault for a technician.', question: state.kind==='home'?'What exact error or light pattern do you see, and what is the device model?':'What exact message or behaviour do you see, and which operating-system version is installed?'});
    const checks = guide.repair.checks;
    let index = Math.max(0, state.index || 0);
    while (!backwards && index < checks.length && (state.tried.includes(guide.id + ':' + checks[index].id) || wasTried(checks[index], state.notes))) index++;
    if (index >= checks.length) return this.reply({...state, index, awaiting: 'finished'}, prepared, {text: guide.repair.handoff || 'Those basic checks have not identified a safe fix. A technician can inspect the device and test the relevant parts.', question: state.kind==='home'?'What exact error remains, and which checks changed it?':'What happened after the last check? Keep important data backed up if the device is usable.', source: guide});
    const check = checks[index];
    const instruction = check.id === 'force-restart' ? restartInstruction(state.model) : check.text;
    return this.reply({...state, index, guideId: guide.id, awaiting: 'result'}, prepared, {text: guide.answer + '\n\nCheck ' + (index + 1) + ' of ' + checks.length + '.', steps: [instruction], question: check.question || 'Did that solve it, or what changed?', actions: [['fixed', 'It is working now'], ['next', 'It did not help'], ['details', 'I see something different']], source: guide});
  }
  respond({text, chat, prepared, choiceId}) {
    const value = tidy(text).trim();
    const prior = chat.context?.repair;
    const detected = device(text);
    const namedApp = this.engine.detectApps(text).some(app => !categories.has(app.id) && !(app.id==='mesh'&&detected.kind==='home'&&!/\bpupster\s+mesh\b/i.test(text)));
    const selected = categories.has(chat.app_id) ? chat.app_id : null;
    const danger = hazard(text);
    if(!choiceId){const typed=chat.context?.pendingChoices?.find(c=>c.kind==='repair'&&tidy(c.label).trim()===value);if(typed)choiceId=typed.id;}
    if (historyOrSupport.test(value) || prepared.context?.historyRequested || /\b(?:find|search|rename|delete|export|reopen)\b.*\b(?:chats?|conversations?|history)\b/.test(value)) return null;
    if (choiceId && !choiceId.startsWith('repair:')) return null;
    if (!danger && namedApp) return null;
    if (!prior && !selected && !detected.kind && !detected.ambiguous && !(danger && /\b(?:battery|charger|screen|device)\b/.test(value))) return null;
    const active = prior && typeof prior === 'object' ? prior : {};
    let state = {kind: active.kind || (selected === 'household-help'?'home':selected === 'phone-help' ? 'phone' : selected ? 'computer' : null), platform: active.platform || null, model: active.model || null, topic: active.topic || null, symptom: active.symptom || '', index: Number.isInteger(active.index) ? active.index : 0, tried: Array.isArray(active.tried) ? active.tried.filter(x => typeof x === 'string').slice(-80) : [], notes: String(active.notes || '').slice(-1800), awaiting: active.awaiting || null,networkScope:active.networkScope||null,updateFlowVersion:active.updateFlowVersion||null,updateBrand:active.updateBrand||null,updateIssue:active.updateIssue||null};
    const recoveredUpdate = recoverUpdateRequest(state, chat);
    if (recoveredUpdate) state = recoveredUpdate;
    if (detected.ambiguous) return this.identify({kind: null, platform: null, model: null, topic: null, index: 0, tried: [], notes: ''}, prepared);
    if (choiceId) {
      if (!chat.context?.pendingChoices?.some(c => c.id === choiceId && c.kind === 'repair')) return this.reply(state, prepared, {text: 'That repair choice is no longer current. Tell me what you see now.'});
      const action = choiceId.slice(7);
      if (recoveredUpdate) return updateReply(this, state, prepared, {recovered:true});
      if (action.startsWith('update:') && isUpdateTopic(state.topic)) return updateReply(this, state, prepared, {text, action:action.slice(7)});
      if (action.startsWith('kind:')) state.kind = action.slice(5);
      if (action.startsWith('platform:')) {state.platform = action.slice(9); state.kind = HOME_PLATFORMS.has(state.platform)?'home':['ios', 'ipados', 'android'].includes(state.platform) ? 'phone' : 'computer';}
      if(action.startsWith('scope:'))state.networkScope=action.slice(6);
      if (action === 'general') state.model = 'Model not known';
      if (action.startsWith('topic:')) {state.topic = action.slice(6); state.index = 0;}
      if (action === 'fixed') return this.reply({...state, awaiting: 'closed'}, prepared, {text: state.kind==='home'?'Good, that check helped. Keep a note of what changed, and tell me if the problem returns.':'Good, that check helped. Keep a backup of important information when the device is usable. If the fault returns, tell me what changed.'});
      if (action === 'details') return this.reply(state, prepared, {text: 'Tell me what happened after that check.', question: 'What exactly do you see or hear now? Do not include passwords or recovery keys.'});
      if (action === 'next') {const guide = this.guide(state); const check = guide?.repair.checks[state.index]; if (check) state.tried.push(guide.id + ':' + check.id); state.index++;}
      return this.identify(state, prepared);
    }
    if (detected.kind && (detected.kind !== state.kind || (detected.platform && state.platform && detected.platform !== state.platform) || (detected.model && state.model && tidy(detected.model) !== tidy(state.model)))) state = {kind: detected.kind, platform: detected.platform, model: detected.model, topic: active.kind==='home'&&(active.networkScope==='one'||networkScope(text)==='one')&&['phone','computer'].includes(detected.kind)?'wifi':null, symptom: '', index: 0, tried: [], notes: '',networkScope:null};
    state.kind = detected.kind || state.kind;
    state.platform = detected.platform || state.platform;
    state.model = detected.model || state.model;
    if (danger) {
      const guide = this.guides.find(g => g.repair.topic === danger && g.repair.platform === (state.kind || 'computer'));
      const message = danger === 'swollen' ? 'Stop using and charging the device. A swollen battery needs professional handling. Do not press it flat, puncture it or try to pry it out.' : danger === 'electrical' ? 'Stop using the device. For smoke, fumes or flames, leave immediately for a safe place and call 111 in New Zealand. Do not pick up a smoking battery. Disconnect external power only if safe; do not open a charger or power supply.' : 'Disconnect the charger and stop charging. If liquid entered the device, switch it off if safe and arrange an inspection. Do not keep powering it on. Do not use rice, heat or insert objects into the connector.';
      return this.reply({...state, topic: danger, awaiting: 'hazard', index: 0}, prepared, {text: message, question: 'What device is it, and is there any heat, smoke or swelling?', source: guide});
    }
    if (state.awaiting === 'hazard') return this.reply(state, prepared, {text: 'Keep the device out of use until the reported liquid or battery damage has been checked. I will not suggest charging or a power-on test while that remains unresolved.', question: 'Has a repair professional inspected that damage yet?'});
    if (recoveredUpdate) return updateReply(this, state, prepared, {recovered:true});
    if (/^(?:hi|hello|hey|thanks|thank you|cheers)[.! ]*$/.test(value) || state.awaiting === 'closed' && !detected.kind && !topic(value)) return null;
    const confused = confusedWords.test(value);
    if(confused && state.awaiting==='model')return this.reply(state,prepared,{text:'The model is the product name or number on the device label. It helps me give the right instructions. You can choose the button below if you do not know it.',question:'What make and model is your device?',actions:[['general','I do not know the model']]});
    if(confused && state.awaiting==='network-scope')return this.reply(state,prepared,{text:'We are checking whether just one device has the problem or whether other people at home have it too.',question:'Can another phone or computer use your Wi-Fi right now?',actions:[['scope:one','Yes, only the first device fails'],['scope:all','No, both devices fail'],['scope:unknown','I am not sure']]});
    if (state.awaiting === 'model' && !state.model && !resultFailed.test(value) && !isUpdateTopic(state.topic)) {state.model = /\b(?:don't know|do not know|not sure|unknown)\b/.test(value) ? 'Model not known' : text.trim().slice(0, 100);}
    const explaining=state.awaiting==='result'&&(confused||explainWords.test(value)||/one (?:step|instruction) at a time/.test(value));
    const foundTopic = explaining||state.awaiting==='model'&&state.topic||isUpdateTopic(state.topic)&&updateFollowup(text)&&!updateTopic(text)?null:state.kind==='home'?householdTopic(text,state.platform):topic(text);
    if(state.kind==='home'&&state.platform==='router')state.networkScope=networkScope(text)||state.networkScope;
    if (foundTopic && foundTopic !== state.topic) {state.topic = foundTopic; state.index = 0; state.symptom = text.slice(0, 500);}
    if (state.topic === 'black-screen' && /\b(?:it |phone )?(?:rings|vibrates)\b/.test(value) && !/\b(?:not|never|doesn't|does not)\b/.test(value)) state.index = Math.max(1, state.index);
    state.notes = (state.notes + ' ' + text).slice(-1800);
    if (state.platform && isUpdateTopic(state.topic)) return updateReply(this, state, prepared, {text});
    if (state.awaiting === 'result' && resultFixed.test(value)) return this.reply({...state, awaiting: 'closed'}, prepared, {text: 'Good, that check helped. If the same fault returns, tell me what changed. Keep important data backed up.'});
    if (state.awaiting === 'result' && /^(?:back|previous step|repeat that step)[.! ]*$/.test(value)) return this.step({...state, index: value.startsWith('repeat') ? state.index : Math.max(0, state.index - 1)}, prepared, true);
    if (explaining) {
      const guide = this.guide(state);
      const current = guide?.repair.checks[state.index];
      if (guide && current) return this.reply(state, prepared, {text: guide.answer + '\n\n' + (current.id === 'force-restart' ? restartInstruction(state.model) : current.text), question: current.question || 'What happened when you tried that?', source: guide, explain: true});
    }
    if (state.awaiting === 'result' && resultFailed.test(value)) {const guide = this.guide(state); const check = guide?.repair.checks[state.index]; if (check) state.tried.push(guide.id + ':' + check.id); state.index++;}
    return this.identify(state, prepared);
  }
}
