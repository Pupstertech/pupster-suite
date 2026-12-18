// Updating software is a task. A reported update error is a different task.
// Procedures and menu paths come from the bundled manufacturer guides.
const clean = text => String(text || '').toLowerCase().replace(/[’‘]/g, "'");
const routine = new Set(['update-install', 'update-apps']);
const updateTopics = new Set([...routine, 'update', 'update-apps-error']);
const missingMenu = /\b(?:can't|cannot|unable to|don't|do not|doesn't|does not) (?:find|see)\b|\b(?:don't|do not|doesn't|does not) have (?:the |an? )?(?:software update|system update|(?:update )?(?:menu|option))\b|\b(?:where (?:is|are)|no such|missing menu)\b|\b(?:it|that|the (?:menu|option)) (?:isn't|is not) there\b/;
export const isUpdateTopic = topic => updateTopics.has(topic);
export const isRoutineUpdate = topic => routine.has(topic);

export function updateTopic(text) {
  const s = clean(text);
  if (!/\b(?:updat(?:e|es|ing)|upgrad(?:e|es|ing)|latest (?:android|ios|ipados|macos|windows)(?: version)?)\b/.test(s)) return null;
  if (/\b(?:after|since) (?:an? |the |my |it )?(?:software )?updat|\bupdated\b.*\bnow\b/.test(s)) return null;
  if (/\b(?:battery|screen|ram|ssd|hard drive|charging port)\b/.test(s) && /\b(?:replace|upgrade|remove|install)\b/.test(s)) return null;
  if (/\b(?:phone|computer|laptop|device)\b.{0,30}\b(?:won't|will not|doesn't|does not) (?:turn on|boot)\b/.test(s)) return null;
  const apps = /\b(?:apps?|play store|app store)\b/.test(s);
  const task = apps ? 'update-apps' : 'update-install';
  if (missingMenu.test(s)) return task;
  if (/\b(?:problems?|trouble|issues?) (?:with )?(?:(?:the|a|an) )?(?:software )?updat/.test(s)) return apps ? 'update-apps-error' : 'update';
  if (/\b(?:fail(?:ed|ing|s|ure)?|errors?|stuck|frozen|won't|will not|can't|cannot|unable|not (?:working|installing|downloading)|takes? too long)\b/.test(s)) return apps ? 'update-apps-error' : 'update';
  return task;
}

export function updateFollowup(text) {
  const s = clean(text).trim();
  return /^(?:no|next(?: step)?|continue|done|it did not help|that did not work|that didn't work|it didn't help|i do not know the model|i don't know the model)[.! ]*$/.test(s)
    || missingMenu.test(s) || /\b(?:up.to.date|no (?:updates?|new software)|error|failed|failing|not enough|storage|space|download|install|progress|still updating|software update|system update|app updates?)\b/.test(s);
}

export function recoverUpdateRequest(state, chat) {
  if (state.topic !== 'update' || state.updateFlowVersion) return null;
  const questions = (chat.messages || []).filter(m => m.role === 'user').slice(-40).map(m => m.text);
  if (questions.some(text => ['update', 'update-apps-error'].includes(updateTopic(text)))) return null;
  const request = [...questions].reverse().find(text => isRoutineUpdate(updateTopic(text)));
  return request ? {...state, topic:updateTopic(request), index:0, tried:[], awaiting:null, updateFlowVersion:1} : null;
}

export function updateReply(host, initial, prepared, {text = '', action = null, recovered = false} = {}) {
  const state = {...initial, updateFlowVersion:1};
  const s = clean(text).trim();
  if (/samsung|galaxy/i.test(state.model || '') || /\b(?:samsung|galaxy)\b/.test(s)) state.updateBrand = 'samsung';
  if (/pixel/i.test(state.model || '') || /\bpixel\b/.test(s)) state.updateBrand = 'pixel';
  if (action?.startsWith('brand:')) state.updateBrand = action.slice(6);
  const taskTopic = state.topic === 'update-apps-error' ? 'update-apps' : state.topic === 'update' ? 'update-install' : state.topic;
  const guide = host.guide({...state, topic:taskTopic});
  const menu = guide?.repair.menu_paths?.[state.updateBrand];
  const steps = [...(guide?.steps || [])];
  if (menu && steps.length > 1) steps[1] = menu;
  const reply = (details, patch = {}) => host.reply({...state, ...patch}, prepared, {...details, source:guide});
  const options = [['update:menu','I cannot find that menu'], ['update:current','It says up to date'], ['update:error','There is an error']];
  const unclear = /^(?:no|no luck|next(?: step)?|continue|it did not help|that did not work|that didn't work|it didn't help)[.! ]*$/.test(s);
  const unknownModel = /^(?:i )?(?:do not|don't) know(?: the model)?[.! ]*$/.test(s);

  if (!guide) return reply({text:'I can help find the correct update instructions. The steps depend on the operating system.',question:'Which operating system and version is this? For Linux, include the distribution. No password or serial number is needed.'},{awaiting:'update-system'});
  if (recovered) return reply({text:'You asked how to update the software. Here are the update instructions.',steps,question:'What do you see on the update screen?',actions:options},{awaiting:'update-result'});
  if (action === 'done' || /^(?:done|updated|it updated|update complete|update completed|finished updating|it is updated)[.! ]*$/.test(s)) return reply({text:'Good. The update is complete. You can return to normal use.'},{awaiting:'closed'});
  if (action === 'current' || /\b(?:up.to.date|no (?:updates? (?:are )?available|new updates?|updates? offered))\b/.test(s)) return reply({text:'That screen is reporting that no update is being offered now. Available versions depend on the model and its update support; an older device may not receive the newest system version.',question:state.kind==='phone'?'Were you trying to update the phone software or an app?':'Which software or version were you expecting to update?',actions:state.kind==='phone'?[['topic:update-install','System software'],['topic:update-apps','Apps']]:[]},{awaiting:'update-current'});
  if (action === 'menu' || action?.startsWith('brand:') || missingMenu.test(s)) {
    if (state.platform === 'android' && !state.updateBrand && taskTopic === 'update-install') return reply({text:'Android menu names vary. On Samsung, look for Software update. On many other Android phones, look under System. If Settings has a search box, search for software update.',question:'Which brand is your phone? The exact model is optional for these first steps.',actions:[['update:brand:samsung','Samsung Galaxy'],['update:brand:pixel','Google Pixel'],['update:brand:other','Another brand / not sure']]},{awaiting:'update-menu'});
    return reply({text:menu || steps[1] || steps[0],question:'Which options can you see on that screen? You can type the menu names.',actions:options},{awaiting:'update-menu'});
  }
  if (state.awaiting === 'update-menu' && unknownModel) return reply({text:steps[1] || steps[0],question:'Which options can you see in Settings?',actions:options},{awaiting:'update-menu'});
  if (action === 'space' || /\b(?:not enough|insufficient|free up|storage full|space full|(?:don't|do not) have enough)\b/.test(s)) return reply({text:'The update needs more free storage. Check the available storage and the amount requested by the update. Back up files before removing anything; do not delete personal files just to test a guess.',question:'How much free space is shown, and how much does the update say it needs?',actions:[['update:error','A different error']]},{awaiting:'update-error',updateIssue:'space'});
  if (action === 'connection' || /\b(?:unable|cannot|can't|failed|could not)\b.*\b(?:connect|server|download)\b|\b(?:no internet|network error|connection error)\b/.test(s)) return reply({text:'Check that a familiar web page opens over the same Wi-Fi connection. Keep the device powered while updating. If the connection works, the exact update message will help identify the next check.',question:'What exact message appears, and does it happen while checking, downloading or installing?',actions:[['update:menu','I cannot find that menu']]},{awaiting:'update-error',updateIssue:'connection'});
  if (action === 'progress' || /\b(?:stuck|frozen|progress|still updating|still installing|taking too long)\b/.test(s)) return reply({text:'Keep the device connected to power. Do not force it off while installation is progressing. An update can restart the device and take time.',question:'How long has the screen stayed the same, and is the progress indicator still moving?'},{awaiting:'update-error',updateIssue:'progress'});
  if (unclear && isRoutineUpdate(state.topic)) return reply({text:'Which part did not work? A missing menu, no offered update and an installation error need different next steps.',question:'What do you see on the screen?',actions:options},{awaiting:'update-clarify'});
  if (action === 'error' || !isRoutineUpdate(state.topic) || /\b(?:error|failed|failing|failure|will not install|won't install)\b/.test(s)) return reply({text:'Tell me what the update screen says so I can choose the right check. A software-update problem by itself does not show that the phone needs a physical repair.',question:'What exact error appears, and is it checking, downloading or installing?',actions:[['update:space','Not enough storage'],['update:connection','Connection or download error'],['update:progress','Installation appears stuck']]},{awaiting:'update-error'});
  if (state.awaiting === 'update-clarify' || state.awaiting === 'update-error') return reply({text:'I need the screen message or the point where you got stuck to choose a useful next step.',question:'Is the menu missing, is no update offered, or is there an error?',actions:options},{awaiting:'update-clarify'});
  return reply({text:guide.answer,steps,question:'What do you see on the update screen?',actions:[['update:done','The update is complete'],...options]},{awaiting:'update-result'});
}
