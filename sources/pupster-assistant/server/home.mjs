// Household routing uses the described device and fault. It never scans a
// network, changes router settings or assumes what a coloured light means.
export const HOME_PLATFORMS = new Set(['router', 'tv', 'casting', 'printer', 'smart-home', 'console', 'household']);
export const SCOPE_TOPICS = new Set(['no-internet', 'dropouts', 'slow-network', 'wifi-missing', 'weak-signal', 'after-power-cut']);
const clean = text => String(text || '').toLowerCase().replace(/[’‘]/g, "'").replace(/wi[ -]?fi/g, 'wifi');

export function networkScope(text) {
  const s = clean(text);
  if (/\b(?:(?:only|just) (?:(?:my|the) )?(?:one|device|phone|iphone|laptop|computer|tablet|tv|printer|console)|one device|other devices (?:still )?(?:work|connect|are online))\b/.test(s)) return 'one';
  if(/\bnot (?:all|every)\b/.test(s))return null;
  if (/\b(?:all (?:our |my |the )?(?:devices|phones|computers)|every (?:device|phone|computer)|whole (?:house|household|home)|nothing (?:can )?connects?|no devices?|none of (?:our |my |the )?devices|everyone (?:is )?offline)\b/.test(s)) return 'all';
  if(/\bboth\b.*\b(?:devices|phones|computers|phone.*(?:laptop|computer)|(?:laptop|computer).*phone)\b/.test(s))return 'all';
  return null;
}

export function householdDevice(text, {hasPhone = false, hasComputer = false} = {}) {
  const s = clean(text);
  const network = /\b(?:wifi|internet|broadband|router|modem|ont|fibre|fiber|online|connection|connect)\b/.test(s);
  const whole = network && networkScope(text) === 'all';
  let platform = whole ? 'router'
    : /\b(?:casting|cast|airplay|chromecast|screen mirroring)\b/.test(s) ? 'casting'
    : /\b(?:smart ?tv|television|tv|google tv|apple tv|fire ?tv|streaming stick|roku)\b/.test(s) ? 'tv'
    : /\b(?:xbox|playstation|ps[45]|games? console|nintendo switch)\b/.test(s) ? 'console'
    : /\b(?:smart (?:speaker|plug|bulb|light|device|home)|doorbell|security camera|ip camera|alexa|google home|nest speaker|ring camera)\b/.test(s) ? 'smart-home'
    : /\b(?:printer|print queue)\b/.test(s) && !hasPhone && !hasComputer ? 'printer'
    : /\b(?:router|modem|ont|fibre box|fiber box|broadband|mesh wifi|wifi mesh|wifi extender|home network|deco|eero|nest wifi|fritz!?box|tp[- ]?link|netgear)\b/.test(s) && (!hasPhone&&!hasComputer||/^(?:my |our |the )?(?:router|modem|home network)\b/.test(s)) ? 'router'
    : network && !hasPhone && !hasComputer ? 'router'
    : /\b(?:household tech|household help|home technology|home tech|home devices)\b/.test(s) ? 'household' : null;
  // A named computer's printer fault remains in its Windows/Mac guide.
  if (!platform) return null;
  const model = text.match(/\b(?:TP[- ]?Link\s+(?:(?:Archer|Deco)\s+)?[A-Z0-9-]*\d[A-Z0-9-]*|FRITZ!?Box\s*\d+|Spark\s+Smart\s+Modem(?:\s+\d+)?|Nest\s+Wifi(?:\s+Pro)?|Eero(?:\s+Pro)?|Netgear\s+\w*\d\w*|ASUS\s+[A-Z]+-[A-Z0-9-]+)/i)?.[0] || null;
  return {kind:'home', platform, model};
}

export function householdTopic(text, platform) {
  const s = clean(text);
  if (/\b(?:factory reset|reset button|paper ?clip|pinhole|wipe|erase|reset to defaults)\b/.test(s)) return 'factory-reset';
  if(/\breset\b/.test(s))return 'reset-question';
  if (/\b(?:smok|sparking|burning smell)/.test(s)) return null; // Physical danger is handled before a normal guide.
  if (/\b(?:firmware|software update|update (?:my |the )?router)\b/.test(s)) return 'firmware';
  if (/\b(?:password|passphrase|security key|wpa password|wpa2 password)\b/.test(s)) return /\b(?:admin|login|log in|management)\b/.test(s) ? 'admin-login' : 'wifi-password';
  if (/\b(?:los|pon|optical|alarm light|red (?:fibre|fiber|ont) light)\b|(?:fibre|fiber) cable.*(?:broken|damaged|cut)/.test(s)) return 'optical-signal';
  if (/\b(?:power cut|power outage|power came back|electricity.*back)\b/.test(s)) return 'after-power-cut';
  if (/\b(?:restart|reboot|power cycle)\b/.test(s) && !/\b(?:already|tried|restarted|rebooted)\b/.test(s)) return 'restart';
  if(/\bwireless broadband\b|\b[45]g\b.*\b(?:modem|broadband)\b/.test(s))return 'wireless-broadband';
  if (/\b(?:2[.,]4\s*(?:ghz|g)|5\s*ghz|dual.band|wifi bands?|different bands)\b/.test(s)) return 'wifi-bands';
  if (/\b(?:guest network|guest wifi|guests?|visitors?)\b/.test(s)) return 'guest-network';
  if (/\b(?:ethernet|network cable|lan port|wired (?:network|connection))\b/.test(s)) return 'ethernet';
  if (/\b(?:outage|isp|internet provider|broadband provider)\b/.test(s) && !/\b(?:cannot|can't|not working|no internet|down)\b/.test(s)) return 'provider-outage';
  if (/\b(?:mesh|extender|repeater|deco|nest wifi|eero)\b/.test(s)) return 'mesh';
  if (/\b(?:new router|changed (?:my |the )?router|new modem|changed (?:my |the )?wifi|new wifi)\b/.test(s)) return platform === 'printer' ? 'reconnect-printer' : 'changed-router';
  if (/\b(?:weak|range|coverage|dead spot|dead zone|bedroom|upstairs|far away|end of (?:the )?house|poor signal)\b/.test(s)) return 'weak-signal';
  if (/\b(?:dropouts?|dropping|disconnects?|disconnecting|cuts? out|intermittent|keeps losing)\b/.test(s)) return 'dropouts';
  if (/\b(?:slow|speed|lag|latency|buffer(?:s|ing)?|stutter(?:s|ing)?)\b/.test(s)) return platform === 'tv' ? 'streaming' : platform === 'console' ? 'gaming-network' : 'slow-network';
  if (/\b(?:wifi|network name|ssid)\b.*\b(?:missing|disappear|not (?:showing|visible)|cannot find|can't find)|\b(?:cannot find|can't find|no)\b.*\b(?:wifi|network name|ssid)\b/.test(s)) return 'wifi-missing';
  if (platform === 'casting') return 'casting';
  if (platform === 'printer') return 'printer-offline';
  if (platform === 'smart-home') return /\b(?:microphone|mic|hear|listen)\b/.test(s) ? 'speaker-microphone' : 'smart-connect';
  if (platform === 'console') return 'gaming-network';
  if (platform === 'tv') {
    if (/\b(?:sound|audio|speaker)\b/.test(s)) return 'tv-sound';
    if (/\b(?:remote|controller)\b/.test(s)) return 'remote';
    if (/\b(?:hdmi|no signal|black screen|blank screen|picture)\b/.test(s)) return 'hdmi';
    if (/\b(?:app|netflix|youtube|streaming|buffering)\b/.test(s)) return 'streaming';
    return 'tv-network';
  }
  if (/\b(?:safe|secure|security|unknown device|stranger|hacked)\b/.test(s)) return 'wifi-security';
  if (platform === 'router' && /\b(?:not (?:turning on|on)|(?:won't|will not|doesn't|does not) (?:turn|power) on|no power|dead)\b/.test(s)) return 'router-power';
  // Naming the router or modem does not tell us what has gone wrong.
  if (/\b(?:wifi|internet|broadband|offline|online|connect|connection)\b/.test(s)) return 'no-internet';
  return null;
}
