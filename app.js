/* ===== State ===== */
let allChannels = [];
let filteredChannels = [];
let currentCategory = 'all';
let renderLimit = 500;
let favorites = [];
let currentChannel = null;
let hls = null;
let browserOnly = false;
let channelMeta = {};
let currentCountry = 'all';
let libraryItems = [];
let libraryType = 'all';
let openSeries = null;
let libraryShowAdult = false;
let currentLibraryItem = null;
let ytPlayer = null;
let ytApiPromise = null;
let libraryProgressTimer = null;

/* ===== Constants ===== */
const PLAYLIST_LOCAL = 'playlists/merged.m3u';
const PLAYLIST_FALLBACK = 'https://iptv-org.github.io/iptv/languages/ara.m3u';
const FAV_KEY = 'iptv_favorites_v1';
const MERGED_PLAYLIST_URL = 'https://iptv.kharbashat.cv/playlists/merged.m3u';
const CHANNEL_META_URL = 'playlists/channel-meta.json';
const LIBRARY_URL = 'library.json';
const FILMS_URL = 'films.json';
const LIBRARY_PROGRESS_KEY = 'iptv_library_progress_v1';
const LIBRARY_AUTONEXT_KEY = 'iptv_library_autonext_v1';

/* ===== Categories ===== */
const CATEGORIES = [
  { id: 'all', label: 'الكل', keywords: [] },
  { id: 'arabic', label: 'عربي', keywords: [] },
  { id: 'sports', label: 'رياضة', keywords: ['sport', 'رياض', 'bein', 'ssc', 'mbc action', 'ad sports', 'dubai sports', 'abu dhabi sports', 'kooora', 'football', 'soccer', 'racing', 'golf', 'tennis', 'olympic'] },
  { id: 'news', label: 'أخبار', keywords: ['news', 'أخبار', 'اخبار', 'cnn', 'bbc', 'sky news', 'al arabiya', 'aljazeera', 'العربية', 'الجزيرة', 'سكاي', 'extra news', 'العالم', 'euronews', 'headlines'] },
  { id: 'movies', label: 'أفلام', keywords: ['movie', 'film', 'cinema', 'أفلام', 'افلام', 'mbc2', 'mbc max', 'fox movies', 'osn movies', 'rotana cinema', 'روتانا سينما', 'سينما'] },
  { id: 'kids', label: 'أطفال', keywords: ['kid', 'kids', 'cartoon', 'child', 'أطفال', 'اطفال', 'كرتون', 'mbc3', 'spacetoon', 'majid', 'براعم', 'طيور الجنة', 'junior'] },
  { id: 'music', label: 'موسيقى', keywords: ['music', 'موسيق', 'راديو', 'radio', 'mtv', 'rotana', 'روتانا', 'mazzika', 'مزيكا', 'اغاني', 'أغاني', 'vevo'] },
  { id: 'series', label: 'مسلسلات', keywords: ['series', 'مسلسل', 'drama', 'دراما', 'mbc drama', 'osn series', 'telenovela'] },
  { id: 'religious', label: 'ديني', keywords: ['quran', 'قرآن', 'قران', 'islam', 'إسلام', 'islamic', 'ديني', 'saudi quran', 'quran tv', 'إذاعة القرآن', 'sunna', 'سنة', 'church', 'gospel'] },
  { id: 'documentary', label: 'وثائقي', keywords: ['documentary', 'nat geo', 'national geographic', 'discovery', 'history', 'وثائقي', 'science', 'nature', 'wild', 'planet'] },
  { id: 'entertainment', label: 'ترفيه', keywords: ['entertainment', 'comedy', 'كوميد', 'family', 'lifestyle', 'travel', 'fashion'] },
  { id: 'culture', label: 'ثقافة', keywords: ['culture', 'ثقاف', 'arts', 'theatre', 'theater', 'opera', 'heritage', 'تراث'] },
  { id: 'business', label: 'أعمال', keywords: ['business', 'finance', 'economy', 'أعمال', 'اقتصاد'] },
  { id: 'education', label: 'تعليم', keywords: ['education', 'تعليم', 'school', 'learning', 'university', 'academy'] },
  { id: 'cooking', label: 'طبخ', keywords: ['cooking', 'kitchen', 'food', 'chef', 'طبخ', 'مطبخ'] },
  { id: 'general', label: 'عام', keywords: ['general', 'عام', 'mbc1', 'mbc4', 'mbc5', 'dubai', 'abu dhabi', 'saudi', 'sbc', 'الوطنية', 'dmc', 'cbc'] }
];

// تصنيفات iptv-org (channel-meta.json) تُترجم لتصنيفات اللوحة
const META_CATEGORY_MAP = {
  sports: 'sports', news: 'news', movies: 'movies', kids: 'kids',
  animation: 'kids', music: 'music', series: 'series',
  religious: 'religious', documentary: 'documentary', science: 'documentary',
  entertainment: 'entertainment', comedy: 'entertainment', family: 'entertainment',
  lifestyle: 'entertainment', travel: 'entertainment', outdoor: 'entertainment',
  auto: 'entertainment', interactive: 'entertainment',
  culture: 'culture', classic: 'culture',
  business: 'business', shop: 'business',
  education: 'education', cooking: 'cooking',
  legislative: 'news', weather: 'news', relax: 'music'
};

// group-title قيمها إما تصنيف أو اسم بلد؛ البلد لا يصنّف النوع
const GROUP_CATEGORY_MAP = {
  news: 'news', 'news (es)': 'news', 'news (ar)': 'news', weather: 'news',
  sports: 'sports', movies: 'movies', 'vod movies (en)': 'movies', classic: 'movies',
  series: 'series', kids: 'kids', animation: 'kids',
  music: 'music', 'music (en)': 'music', religious: 'religious',
  documentary: 'documentary', 'documentaries (en)': 'documentary',
  'documentaries (ar)': 'documentary', entertainment: 'entertainment',
  comedy: 'entertainment', family: 'entertainment', lifestyle: 'entertainment',
  culture: 'culture', business: 'business', education: 'education',
  cooking: 'cooking'
};

const ARAB_COUNTRIES = new Set(['ae','qa','sa','eg','iq','lb','sy','jo','kw','om','bh','ps','ye','ly','tn','dz','ma','sd','mr','dj','so','km']);


/* ===== Arabic-aware search ===== */
// أسماء عربية بديلة لقنوات معروفة أسماؤها في القائمة بالإنجليزية
const SEARCH_ALIASES = [
  [['الجزيره', 'جزيره'], ['al jazeera', 'aljazeera']],
  [['العربيه'], ['al arabiya', 'alarabiya']],
  [['الحدث'], ['al hadath']],
  [['سكاي نيوز'], ['sky news arabia', 'sky news']],
  [['الميادين'], ['al mayadeen']],
  [['المنار'], ['al manar']],
  [['الجديد'], ['al jadeed']],
  [['ام بي سي'], ['mbc']],
  [['روتانا'], ['rotana']],
  [['بي ان', 'بين سبورت'], ['bein', 'be in']],
  [['او اس ان'], ['osn']],
  [['الشارقه'], ['sharjah']],
  [['دبي'], ['dubai']],
  [['ابوظبي', 'ابو ظبي'], ['abu dhabi']],
  [['السعوديه'], ['saudi']],
  [['الاخباريه'], ['al ekhbariya', 'ekhbariya', 'al ikhbariya']],
  [['القران'], ['quran']],
  [['ناشيونال جيوغرافيك', 'ناشيونال'], ['national geographic', 'nat geo']],
  [['سبيستون'], ['spacetoon']],
  [['طيور الجنه'], ['toyor']],
  [['كراميش'], ['karameesh']],
  [['وناسه'], ['wanasah', 'wanasa']],
  [['المجد'], ['almajd', 'al majd']],
  [['الرساله'], ['al resalah', 'alresalah']],
  [['اقرا'], ['iqra']],
  [['الجزيره الانجليزيه', 'جزيره انجليزيه'], ['al jazeera english', 'aljazeeraenglish']],
  [['الكويت', 'تلفزيون الكويت'], ['ktv', 'kuwait']],
  [['روداو'], ['rudaw']],
  [['السومريه'], ['alsumaria', 'al sumaria']],
  [['رؤيا', 'رويا'], ['roya']],
  [['نسمة', 'نسمه'], ['nessma']],
  [['الاولى المغربيه'], ['al aoula']],
  [['صدى البلد'], ['sada el balad']],
  [['الحياه'], ['al hayah']],
  [['الاقصى'], ['al aqsa', 'alaqsa']],
  [['ان بي ان'], ['nbn']],
  [['ال بي سي اي', 'ال بي سي'], ['lbc international', 'lbci']]
];

function normalizeText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[ً-ٰٟ]/g, '')      // التشكيل
    .replace(/ـ/g, '')                     // التطويل
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function channelMatches(channel, rawQuery) {
  const query = normalizeText(rawQuery);
  if (!query) return true;
  const haystack = normalizeText(`${channel.name || ''} ${channel.group || ''} ${countryLabel(channelCountry(channel))}`);
  if (haystack.includes(query)) return true;
  for (const [aliases, targets] of SEARCH_ALIASES) {
    const hit = aliases.some(alias => {
      const a = normalizeText(alias);
      return query.includes(a) || (query.length >= 3 && a.includes(query));
    });
    if (hit && targets.some(t => haystack.includes(normalizeText(t)))) return true;
  }
  return false;
}

/* ===== Stream helpers ===== */
// بروكسي MBC التجريبي على Cloudflare Workers: قنوات http محددة برابطها
// الأصلي الدقيق تُشغَّل داخل اللوحة عبر رابط https من البروكسي المقيد
// بقائمة سماح. MBC 2 وMBC Action غير مربوطتين لأن خادمهما يرد 403
// لطلبات Cloudflare، فتبقيان http كما هما.
const PROXY_STREAMS = {
  'http://edge01.cdn.omxx.net/live/ar/sa/mbc/mbc_power/index.m3u8':
    'https://iptv-mbc-proxy.waelha2211.workers.dev/mbc-power/index.m3u8',
  'http://edge01.cdn.omxx.net/live/ar/sa/mbc/mbc_3/index.m3u8':
    'https://iptv-mbc-proxy.waelha2211.workers.dev/mbc3/index.m3u8',
  'http://edge01.cdn.omxx.net/live/ar/sa/mbc/mbc_max/index.m3u8':
    'https://iptv-mbc-proxy.waelha2211.workers.dev/mbc-max/index.m3u8',
  'http://edge01.cdn.omxx.net/live/ar/sa/mbc/mbc_variety/index.m3u8':
    'https://iptv-mbc-proxy.waelha2211.workers.dev/mbc-variety/index.m3u8',
};

// رابط التشغيل داخل اللوحة: البروكسي للقنوات المربوطة، والأصلي لغيرها.
// النسخ والتصدير والمفضلة تبقى على الرابط الأصلي كما هي.
function playbackUrl(channel) {
  return PROXY_STREAMS[channel.url] || channel.url;
}

function isHttpChannel(channel) {
  return /^http:\/\//i.test(channel.url || '') && !PROXY_STREAMS[channel.url];
}

// القنوات https والمربوطة بالبروكسي قابلة للتشغيل داخل المتصفح؛
// بقية http يحجبها المتصفح
function isBrowserPlayable(channel) {
  return /^https:\/\//i.test(channel.url || '') || Boolean(PROXY_STREAMS[channel.url]);
}

function isBrokenChannel(channel) {
  const name = (channel.name || '').trim();
  if (!name || !channel.url) return true;
  if (/group-title=|like gecko|chrome\/\d|mozilla\/|user-agent/i.test(name)) return true;
  if (name.includes('",') || name.length > 140) return true;
  return false;
}

function cleanChannels(channels) {
  const seen = new Set();
  return channels.filter(ch => {
    if (isBrokenChannel(ch)) return false;
    if (seen.has(ch.url)) return false;
    seen.add(ch.url);
    return true;
  });
}

function logoInitial(name) {
  const clean = String(name || '').replace(/^[^\p{L}\p{N}]+/u, '');
  return clean ? clean[0].toUpperCase() : '📺';
}

/* ===== Clipboard / toast / export ===== */
function showToast(message) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => { toast.hidden = true; }, 2600);
}

async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // بديل عند رفض إذن الحافظة
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    if (!ok) {
      showToast('تعذّر النسخ تلقائياً — انسخ الرابط يدوياً: ' + text);
      return false;
    }
  }
  showToast(successMessage || 'تم النسخ ✅');
  return true;
}

function buildM3U(channels) {
  const lines = ['#EXTM3U'];
  channels.forEach(ch => {
    const cat = CATEGORIES.find(c => c.id === ch.category);
    const group = (ch.group || (cat ? cat.label : 'عام')).replace(/"/g, "'");
    const name = String(ch.name || 'قناة').replace(/[\r\n,]+/g, ' ').replace(/\s+/g, ' ').trim();
    const logo = ch.logo ? ` tvg-logo="${String(ch.logo).replace(/"/g, '%22')}"` : '';
    lines.push(`#EXTINF:-1${logo} group-title="${group}",${name}`);
    lines.push(ch.url);
  });
  return lines.join('\n') + '\n';
}

function downloadM3U(channels, filename) {
  if (!channels.length) {
    showToast('لا توجد قنوات للتصدير');
    return;
  }
  const blob = new Blob([buildM3U(channels)], { type: 'audio/x-mpegurl;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`تم تصدير ${channels.length} قناة ✅`);
}

function favoriteChannels() {
  return allChannels.filter(ch => favorites.includes(ch.url));
}

/* ===== M3U Parser ===== */
function parseM3U(text) {
  const lines = text.split(/\r?\n/);
  const channels = [];
  let current = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF')) {
      const match = line.match(/#EXTINF:-?\d+(?:\s+([^,]*))?,(.*)/);
      if (match) {
        const attrs = {};
        const attrStr = match[1] || '';
        const attrRegex = /([\w-]+)="([^"]*)"/g;
        let m;
        while ((m = attrRegex.exec(attrStr)) !== null) {
          attrs[m[1]] = m[2];
        }
        current = {
          name: match[2].trim(),
          group: attrs['group-title'] || '',
          logo: attrs['tvg-logo'] || '',
          tvgId: attrs['tvg-id'] || ''
        };
      }
    } else if (current && !line.startsWith('#')) {
      current.url = line;
      channels.push(current);
      current = null;
    }
  }
  return channels;
}

/* ===== Category Detection ===== */
function channelMetaEntry(channel) {
  const id = String(channel.tvgId || '').toLowerCase().split('@')[0];
  return id ? channelMeta[id] : null;
}

function channelCountry(channel) {
  const meta = channelMetaEntry(channel);
  if (meta && meta[0]) return String(meta[0]).toLowerCase();
  const m = String(channel.tvgId || '').toLowerCase().match(/\.([a-z]{2})(?:@|$)/);
  return m ? m[1] : '';
}

const countryNamesAr = (() => {
  try { return new Intl.DisplayNames(['ar'], { type: 'region' }); }
  catch { return null; }
})();

function countryLabel(code) {
  if (!code) return '';
  let name = code.toUpperCase();
  try { name = countryNamesAr ? countryNamesAr.of(code.toUpperCase()) : name; } catch { /* رمز غير معروف */ }
  const flag = code.length === 2
    ? String.fromCodePoint(...[...code.toUpperCase()].map(c => 0x1F1E6 + c.charCodeAt(0) - 65))
    : '';
  return `${flag} ${name}`.trim();
}

function channelQuality(channel) {
  const name = String(channel.name || '');
  const m = name.match(/\b(2160p|1080p|720p|576p|540p|480p|360p|4k|uhd|fhd|hd|sd)\b/i);
  if (m) return m[1].toUpperCase().replace('P', 'p');
  const suffix = String(channel.tvgId || '').split('@')[1];
  if (suffix && /^(sd|hd|fhd|uhd|4k)$/i.test(suffix.trim())) return suffix.trim().toUpperCase();
  return '';
}

function detectCategory(channel) {
  // 1) تصنيف iptv-org الرسمي للقناة إن وُجد وغير «عام»
  const meta = channelMetaEntry(channel);
  if (meta && Array.isArray(meta[1])) {
    for (const cat of meta[1]) {
      if (META_CATEGORY_MAP[cat]) return META_CATEGORY_MAP[cat];
    }
  }
  // 2) group-title إن كان تصنيفاً لا اسم بلد
  const group = (channel.group || '').toLowerCase();
  for (const part of group.split(';').map(x => x.trim())) {
    if (GROUP_CATEGORY_MAP[part]) return GROUP_CATEGORY_MAP[part];
  }
  // 3) كلمات الاسم
  const name = (channel.name || '').toLowerCase();
  const text = group + ' ' + name;
  for (const cat of CATEGORIES) {
    if (['all', 'arabic', 'general'].includes(cat.id)) continue;
    for (const kw of cat.keywords) {
      if (text.includes(kw)) return cat.id;
    }
  }
  // 4) قناة عربية البلد بلا نوع معروف تدخل «عربي» لا «عام»
  if (ARAB_COUNTRIES.has(channelCountry(channel))) return 'arabic';
  if (group.startsWith('vod')) return 'entertainment';
  return 'general';
}

/* ===== Helpers ===== */
function escapeHtml(s) {
  const div = document.createElement('div');
  div.textContent = s;
  return div.innerHTML;
}

function escapeAttr(s) {
  return String(s).replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
}

function loadFavorites() {
  try {
    return JSON.parse(localStorage.getItem(FAV_KEY) || '[]');
  } catch {
    return [];
  }
}

/* ===== Rendering ===== */
function renderCategories() {
  const container = document.getElementById('categories');
  container.innerHTML = '';

  const counts = { all: allChannels.length };
  allChannels.forEach(ch => {
    if (ch.category && ch.category !== 'all') {
      counts[ch.category] = (counts[ch.category] || 0) + 1;
    }
  });

  CATEGORIES.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'cat-btn' + (currentCategory === cat.id ? ' active' : '');
    btn.textContent = `${cat.label} (${counts[cat.id] || 0})`;
    btn.onclick = () => {
      currentCategory = cat.id;
      renderCategories();
      applyFilters();
    };
    container.appendChild(btn);
  });
}

function applyFilters() {
  const search = document.getElementById('search').value.trim();
  renderLimit = 500;

  filteredChannels = allChannels.filter(ch => {
    if (currentCategory !== 'all' && ch.category !== currentCategory) return false;
    if (browserOnly && !isBrowserPlayable(ch)) return false;
    if (currentCountry !== 'all' && channelCountry(ch) !== currentCountry) return false;
    if (search && !channelMatches(ch, search)) return false;
    return true;
  });

  renderChannels();
}

function renderStats() {
  const el = document.getElementById('stats');
  if (!el) return;
  const playable = allChannels.filter(isBrowserPlayable).length;
  el.textContent = allChannels.length
    ? `${allChannels.length} قناة · ${playable} تشتغل داخل المتصفح`
    : '';
}

function renderChannels() {
  const list = document.getElementById('channelList');
  document.getElementById('count').textContent = `(${filteredChannels.length})`;

  if (filteredChannels.length === 0) {
    list.innerHTML = '<li class="empty">لا توجد نتائج مطابقة.<br>جرّب الاسم بالإنجليزية (مثل Al Jazeera) أو كلمة أقصر، أو أوقف فلتر «تشتغل داخل المتصفح فقط».</li>';
    return;
  }

  list.innerHTML = '';
  const frag = document.createDocumentFragment();
  const toShow = filteredChannels.slice(0, renderLimit);

  toShow.forEach(ch => {
    const li = document.createElement('li');
    li.className = 'channel-item';
    if (currentChannel && currentChannel.url === ch.url) {
      li.classList.add('playing');
    }
    const initial = logoInitial(ch.name);
    const isFav = favorites.includes(ch.url);
    const country = channelCountry(ch);
    const quality = channelQuality(ch);
    li.innerHTML = `
      <button class="fav-star${isFav ? ' active' : ''}" type="button" title="${isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}" aria-label="${isFav ? 'إزالة من المفضلة' : 'إضافة للمفضلة'}">${isFav ? '⭐' : '☆'}</button>
      <span class="ch-logo" data-initial="${escapeAttr(initial)}">${ch.logo ? `<img src="${escapeAttr(ch.logo)}" alt="" loading="lazy" onerror="this.parentElement.textContent=this.parentElement.dataset.initial">` : escapeHtml(initial)}</span>
      <span class="ch-main">
        <span class="ch-name">${escapeHtml(ch.name)}</span>
        ${(country || quality) ? `<span class="ch-meta">${country ? `<span class="meta-chip">${escapeHtml(countryLabel(country))}</span>` : ''}${quality ? `<span class="meta-chip quality">${escapeHtml(quality)}</span>` : ''}</span>` : ''}
      </span>
      ${isHttpChannel(ch) ? '<span class="http-badge" title="رابط غير مشفّر http — يحجب المتصفح تشغيله، شغّله من برنامج IPTV">http</span>' : ''}
    `;
    li.querySelector('.fav-star').onclick = (e) => {
      e.stopPropagation();
      toggleFavoriteChannel(ch);
    };
    li.onclick = () => playChannel(ch);
    frag.appendChild(li);
  });

  list.appendChild(frag);

  if (filteredChannels.length > renderLimit) {
    const more = document.createElement('li');
    more.className = 'show-more';
    more.textContent = `عرض المزيد (${filteredChannels.length - renderLimit} متبقي)`;
    more.onclick = () => {
      renderLimit += 500;
      renderChannels();
    };
    list.appendChild(more);
  }
}

/* ===== Player ===== */
function showPlayerMsg(message) {
  const box = document.getElementById('playerMsg');
  document.getElementById('playerMsgText').textContent = message;
  box.hidden = false;
}

function hidePlayerMsg() {
  document.getElementById('playerMsg').hidden = true;
}

function playChannel(channel) {
  stopLibraryFrame();
  const video = document.getElementById('video');
  const nowPlaying = document.getElementById('nowPlaying');

  currentChannel = channel;
  document.getElementById('channelName').textContent = channel.name;
  hidePlayerMsg();

  if (isHttpChannel(channel)) {
    // المتصفح يحجب البث غير المشفّر من صفحة آمنة، فنشرح بدل محاولة فاشلة صامتة
    if (hls) { hls.destroy(); hls = null; }
    video.pause();
    video.removeAttribute('src');
    video.load();
    nowPlaying.textContent = '🔒 هذه القناة لا تشتغل داخل المتصفح';
    nowPlaying.style.display = 'block';
    showPlayerMsg('رابط هذه القناة غير مشفّر (http)، والمتصفح يحجب تشغيله من صفحة آمنة. انسخ رابط البث وشغّله في برنامج IPTV مثل TiviMate أو VLC، أو فعّل فلتر «تشتغل داخل المتصفح فقط».');
    updateFavBtn();
    renderChannels();
    return;
  }

  nowPlaying.style.display = 'none';

  if (hls) {
    hls.destroy();
    hls = null;
  }
  video.pause();
  video.removeAttribute('src');
  video.load();

  const streamUrl = playbackUrl(channel);
  const isHls = streamUrl.toLowerCase().includes('.m3u8');

  if (isHls && window.Hls && Hls.isSupported()) {
    hls = new Hls({ enableWorker: true, lowLatencyMode: false });
    hls.loadSource(streamUrl);
    hls.attachMedia(video);
    hls.on(Hls.Events.ERROR, (e, data) => {
      if (data.fatal) {
        console.error('HLS error:', data);
        nowPlaying.textContent = '⚠️ تعذر تشغيل هذه القناة';
        nowPlaying.style.display = 'block';
        showPlayerMsg('تعذّر تشغيل هذه القناة داخل المتصفح (قد يكون المصدر متوقفاً أو يرفض التشغيل هنا). انسخ رابط البث وجرّبه في برنامج IPTV، أو اختر قناة أخرى.');
      }
    });
  } else {
    video.src = streamUrl;
  }

  video.onerror = () => {
    if (!currentChannel || currentChannel.url !== channel.url) return;
    nowPlaying.textContent = '⚠️ تعذر تشغيل هذه القناة';
    nowPlaying.style.display = 'block';
    showPlayerMsg('تعذّر تشغيل هذه القناة داخل المتصفح (قد يكون المصدر متوقفاً أو يرفض التشغيل هنا). انسخ رابط البث وجرّبه في برنامج IPTV، أو اختر قناة أخرى.');
  };

  video.play().catch(() => {
    console.log('Autoplay blocked - user must press play');
  });

  updateFavBtn();
  renderChannels();
}

function updateFavBtn() {
  const btn = document.getElementById('favBtn');
  if (!currentChannel) {
    btn.disabled = true;
    btn.textContent = '☆ أضف للمفضلة';
    btn.classList.remove('active');
    return;
  }
  btn.disabled = false;
  const isFav = favorites.includes(currentChannel.url);
  btn.textContent = isFav ? '⭐ في المفضلة' : '☆ أضف للمفضلة';
  btn.classList.toggle('active', isFav);
}

function toggleFavoriteChannel(channel) {
  if (!channel) return;
  const idx = favorites.indexOf(channel.url);
  if (idx >= 0) {
    favorites.splice(idx, 1);
    showToast('أُزيلت من المفضلة');
  } else {
    favorites.push(channel.url);
    showToast('⭐ أُضيفت للمفضلة');
  }
  localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
  updateFavBtn();
  renderFavorites();
  renderChannels();
}

function toggleFavorite() {
  toggleFavoriteChannel(currentChannel);
}

function renderFavorites() {
  const list = document.getElementById('favList');
  list.innerHTML = '';
  const favChannels = allChannels.filter(ch => favorites.includes(ch.url));

  if (favChannels.length === 0) {
    list.innerHTML = '<li class="empty">لا يوجد مفضلات بعد</li>';
    return;
  }

  favChannels.forEach(ch => {
    const li = document.createElement('li');
    li.className = 'channel-item';
    li.textContent = ch.name;
    li.onclick = () => playChannel(ch);
    list.appendChild(li);
  });
}


/* ===== Country filter ===== */
function renderCountryFilter() {
  const select = document.getElementById('countryFilter');
  if (!select) return;
  const counts = {};
  allChannels.forEach(ch => {
    const code = channelCountry(ch);
    if (code) counts[code] = (counts[code] || 0) + 1;
  });
  const codes = Object.keys(counts).sort((a, b) =>
    countryLabel(a).localeCompare(countryLabel(b), 'ar'));
  select.innerHTML = `<option value="all">🌍 كل البلدان (${allChannels.length})</option>` +
    codes.map(code =>
      `<option value="${code}"${code === currentCountry ? ' selected' : ''}>${escapeHtml(countryLabel(code))} (${counts[code]})</option>`
    ).join('');
}

/* ===== Library (movies & series, legal sources only) ===== */
// الكتالوج في library.json: كل عنوان بمصدره وترخيصه. التشغيل تضمين
// رسمي (يوتيوب) أو ملف مباشر من Internet Archive، بلا قوائم مقرصنة.
const LIBRARY_TYPES = [
  { id: 'all', label: 'الكل' },
  { id: 'film', label: 'أفلام' },
  { id: 'series', label: 'مسلسلات' },
  { id: 'documentary', label: 'وثائقي' }
];

function libraryTypeLabel(type) {
  const found = LIBRARY_TYPES.find(t => t.id === type);
  return found ? found.label : type;
}

async function loadLibraryFile(url) {
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : (data.items || []);
  } catch {
    return [];
  }
}

// المكتبة ملفان: library.json للحلقات المضمّنة، وfilms.json للأفلام:
// منها ما يشتغل داخل المنصة بتضمين يوتيوب رسمي، ومنها بطاقات
// «افتح على المنصة». فشل أحدهما لا يُسقط الثاني.
async function loadLibrary() {
  const [episodes, films] = await Promise.all([
    loadLibraryFile(LIBRARY_URL),
    loadLibraryFile(FILMS_URL)
  ]);
  // أفلام films.json بطاقات «افتح على المنصة» بلا تضمين: نعلّمها
  // externalOnly هنا حتى لا يحاول المشغّل تشغيل صفحة المنصة كفيديو
  // لو نسيت العلامة بالبيانات.
  films.forEach(f => { if (!f.embed) f.externalOnly = true; });
  return [...episodes, ...films];
}

// أفلام 18+ مخفية بالفلتر الافتراضي حتى لا تطلع للعيلة،
// وتظهر فقط إذا فعّل المشاهد مفتاح «إظهار أفلام 18+».
function libraryItemVisible(item) {
  return libraryShowAdult || item.rating !== '18+';
}


/* ===== تابع المشاهدة: تقدم محلي بالمتصفح فقط ===== */
// نحفظ لكل حلقة: آخر مكان توقف (ثوانٍ من مشغّل يوتيوب الرسمي)،
// و«شاهدتها» عند بلوغ 95% أو انتهاء الحلقة، ووقت آخر فتح.
// كل ذلك في localStorage على جهاز المشاهد وحده، بلا خادم ولا حساب.
function libraryItemKey(item) {
  return item.url || `${item.series || ''}|${item.episode || ''}|${item.title || ''}`;
}

function loadLibraryProgress() {
  try {
    const raw = localStorage.getItem(LIBRARY_PROGRESS_KEY);
    const data = raw ? JSON.parse(raw) : {};
    return data && typeof data === 'object' ? data : {};
  } catch { return {}; }
}

let libraryProgress = loadLibraryProgress();

function saveLibraryProgress() {
  try { localStorage.setItem(LIBRARY_PROGRESS_KEY, JSON.stringify(libraryProgress)); } catch {}
}

function libraryProgressOf(item) {
  return libraryProgress[libraryItemKey(item)] || null;
}

function touchLibraryProgress(item, patch) {
  const key = libraryItemKey(item);
  libraryProgress[key] = {
    ...(libraryProgress[key] || {}),
    series: item.series || '', episode: item.episode || null,
    title: item.title || '', poster: item.poster || '',
    updatedAt: Date.now(), ...patch
  };
  saveLibraryProgress();
  return libraryProgress[key];
}

function formatLibraryTime(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return `${h ? h + ':' : ''}${mm}:${String(sec).padStart(2, '0')}`;
}

function nextLibraryEpisode(item) {
  if (!item || !item.series || !item.episode) return null;
  return libraryItems.find(i => i.series === item.series && i.episode === item.episode + 1) || null;
}

function libraryAutoNextEnabled() {
  const box = document.getElementById('libraryAutoNext');
  return !!(box && box.checked);
}

// صف «تابع المشاهدة» بأعلى المكتبة: آخر الحلقات المفتوحة غير
// المنتهية أولاً، وزر استئناف يرجع لمكان التوقف، و✕ للإزالة.
function renderLibraryContinue() {
  const wrap = document.getElementById('libraryContinue');
  if (!wrap) return;
  const query = normalizeText((document.getElementById('librarySearch') || {}).value || '');
  const entries = Object.entries(libraryProgress)
    .map(([key, entry]) => ({ key, ...entry }))
    .filter(e => !e.watched)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    .slice(0, 6);
  if (query || openSeries || !entries.length) { wrap.hidden = true; wrap.innerHTML = ''; return; }
  wrap.hidden = false;
  wrap.innerHTML = '<h3 class="library-continue-head">⏯️ تابع المشاهدة</h3>';
  const row = document.createElement('div');
  row.className = 'library-continue-row';
  entries.forEach(entry => {
    const item = libraryItems.find(i => libraryItemKey(i) === entry.key);
    if (!item || item.type === 'film') return;
    const card = document.createElement('article');
    card.className = 'library-card library-continue-card';
    card.innerHTML = `
      ${item.poster ? `<img class="library-poster" src="${escapeAttr(item.poster)}" alt="" loading="lazy" onerror="this.remove()">` : '<div class="library-poster placeholder">🎬</div>'}
      <div class="library-body">
        <h4>${escapeHtml(item.title || '')}</h4>
        <p class="library-meta">${entry.position > 10 ? `⏸️ توقفت عند ${formatLibraryTime(entry.position)}` : 'آخر حلقة فتحتها'}</p>
        <div class="library-card-actions">
          ${item.externalOnly
            ? `<a class="tool-btn library-play" href="${escapeAttr(item.url || '#')}" target="_blank" rel="noopener noreferrer">▶️ افتح على يوتيوب</a>`
            : '<button class="tool-btn library-play" type="button">⏯️ استئناف</button>'}
          <button class="tool-btn library-remove" type="button" title="إزالة من تابع المشاهدة">✕</button>
        </div>
      </div>`;
    const playBtn = card.querySelector('.library-play');
    if (item.externalOnly) {
      playBtn.addEventListener('click', () => { touchLibraryProgress(item, {}); renderLibrary(); });
    } else {
      playBtn.onclick = () => playLibraryItem(item);
    }
    card.querySelector('.library-remove').onclick = () => {
      delete libraryProgress[entry.key];
      saveLibraryProgress();
      renderLibrary();
    };
    row.appendChild(card);
  });
  if (!row.children.length) { wrap.hidden = true; wrap.innerHTML = ''; return; }
  wrap.appendChild(row);
}

function updateLibraryNextButton() {
  const btn = document.getElementById('libraryNextBtn');
  const wrap = document.getElementById('libraryAutoNextWrap');
  if (!btn) return;
  const next = nextLibraryEpisode(currentLibraryItem);
  btn.hidden = !next;
  if (wrap) wrap.hidden = !next;
  if (next) {
    btn.textContent = next.externalOnly
      ? `⏭️ الحلقة ${next.episode} على يوتيوب`
      : `⏭️ الحلقة التالية (${next.episode})`;
    btn.onclick = () => {
      if (next.externalOnly) {
        touchLibraryProgress(next, {});
        window.open(next.url, '_blank', 'noopener');
        renderLibrary();
      } else {
        playLibraryItem(next);
      }
    };
  }
}

// مشغّل يوتيوب الرسمي عبر IFrame API لقراءة مكان التوقف وحفظه،
// ولاستئناف الحلقة من حيث وقفت. إن تعذّر تحميله يبقى التشغيل
// بالتضمين العادي ويُحفظ آخر فتح فقط.
function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise(resolve => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { if (previous) previous(); resolve(window.YT); };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
    setTimeout(() => resolve(window.YT || null), 8000);
  });
  return ytApiPromise;
}

function youtubeVideoId(item) {
  const match = String(item.embed || item.url || '').match(/(?:embed\/|v=)([\w-]{6,})/);
  return match ? match[1] : null;
}

function saveCurrentLibraryPosition() {
  if (!currentLibraryItem || !ytPlayer || typeof ytPlayer.getCurrentTime !== 'function') return;
  try {
    const position = ytPlayer.getCurrentTime() || 0;
    const duration = typeof ytPlayer.getDuration === 'function' ? ytPlayer.getDuration() : 0;
    if (position <= 0) return;
    const watched = duration > 0 && position / duration >= 0.95;
    touchLibraryProgress(currentLibraryItem, {
      position: watched ? 0 : position,
      ...(watched ? { watched: true } : {})
    });
  } catch {}
}

function startLibraryProgressTracking() {
  stopLibraryProgressTracking();
  libraryProgressTimer = setInterval(saveCurrentLibraryPosition, 5000);
}

function stopLibraryProgressTracking() {
  if (libraryProgressTimer) { clearInterval(libraryProgressTimer); libraryProgressTimer = null; }
}

function onLibraryPlayerStateChange(event) {
  // 0 = انتهت الحلقة: نعلّمها مشاهدة، ونشغّل التالية إن فعّلها المشاهد
  if (event.data !== 0 || !currentLibraryItem) return;
  touchLibraryProgress(currentLibraryItem, { position: 0, watched: true });
  renderLibrary();
  const next = nextLibraryEpisode(currentLibraryItem);
  if (next && !next.externalOnly && libraryAutoNextEnabled()) playLibraryItem(next);
}

function renderLibrary() {
  const grid = document.getElementById('libraryGrid');
  const filters = document.getElementById('libraryFilters');
  if (!grid || !filters) return;

  filters.innerHTML = '';
  LIBRARY_TYPES.forEach(t => {
    const visible = libraryItems.filter(libraryItemVisible);
    const count = t.id === 'all'
      ? visible.length
      : visible.filter(i => i.type === t.id).length;
    if (t.id !== 'all' && count === 0) return;
    const btn = document.createElement('button');
    btn.className = 'cat-btn' + (libraryType === t.id ? ' active' : '');
    btn.textContent = `${t.label} (${count})`;
    btn.onclick = () => { libraryType = t.id; openSeries = null; renderLibrary(); };
    filters.appendChild(btn);
  });

  renderLibraryContinue();
  const query = normalizeText((document.getElementById('librarySearch') || {}).value || '');
  const items = libraryItems.filter(i =>
    libraryItemVisible(i) &&
    (libraryType === 'all' || i.type === libraryType) &&
    (!query || normalizeText(`${i.series || ''} ${i.title || ''} ${i.year || ''} ${i.genre || ''} ${i.platform || ''}`).includes(query)));

  if (!items.length) {
    grid.innerHTML = '<p class="empty">لا عناوين مطابقة بعد — المكتبة تُبنى من مصادر قانونية فقط (يوتيوب الرسمي وInternet Archive) وتُضاف عناوينها بعد فحص كل رابط.</p>';
    return;
  }

  // المكتبة مجموعات: بطاقة لكل مسلسل، وبضغطها تنفتح حلقاته جواها
  // مرتبة برقم الحلقة مع رجوع واضح، بدل كل الحلقات ورا بعض.
  // البحث يفتح المجموعات المطابقة لحاله حتى تظهر الحلقات المطلوبة.
  const groups = [];
  const bySeries = new Map();
  const standalone = [];
  items.forEach(item => {
    const series = item.series || '';
    if (!series) { standalone.push(item); return; }
    if (!bySeries.has(series)) {
      const group = { series, episodes: [] };
      bySeries.set(series, group);
      groups.push(group);
    }
    bySeries.get(series).episodes.push(item);
  });
  groups.forEach(g => g.episodes.sort((a, b) => (a.episode || 0) - (b.episode || 0)));

  grid.innerHTML = '';
  const openGroup = !query && openSeries ? bySeries.get(openSeries) : null;

  if (openGroup) {
    const back = document.createElement('button');
    back.className = 'tool-btn library-back';
    back.type = 'button';
    back.textContent = '↩️ رجوع لكل المسلسلات';
    back.onclick = () => { openSeries = null; renderLibrary(); };
    grid.appendChild(back);
    const head = document.createElement('h3');
    head.className = 'library-series-head';
    const year = openGroup.episodes[0] && openGroup.episodes[0].year;
    head.innerHTML = `${escapeHtml(openGroup.series)} <span>(${openGroup.episodes.length} ${openGroup.episodes.length === 1 ? 'حلقة' : 'حلقات'}${year ? ` · ${escapeHtml(String(year))}` : ''})</span>`;
    grid.appendChild(head);
    openGroup.episodes.forEach(item => grid.appendChild(libraryEpisodeCard(item)));
    return;
  }

  if (query) {
    groups.forEach(group => {
      const head = document.createElement('h3');
      head.className = 'library-series-head';
      const year = group.episodes[0] && group.episodes[0].year;
      head.innerHTML = `${escapeHtml(group.series)} <span>(${group.episodes.length} ${group.episodes.length === 1 ? 'حلقة' : 'حلقات'}${year ? ` · ${escapeHtml(String(year))}` : ''})</span>`;
      grid.appendChild(head);
      group.episodes.forEach(item => grid.appendChild(libraryEpisodeCard(item)));
    });
    standalone.forEach(item => grid.appendChild(libraryEpisodeCard(item)));
    return;
  }

  groups.forEach(group => {
    const first = group.episodes[0] || {};
    const card = document.createElement('article');
    card.className = 'library-card library-series-card';
    card.innerHTML = `
      ${first.poster ? `<img class="library-poster" src="${escapeAttr(first.poster)}" alt="" loading="lazy" onerror="this.remove()">` : '<div class="library-poster placeholder">🎬</div>'}
      <div class="library-body">
        <h4>${escapeHtml(group.series)}${first.year ? ` <span class="library-year">(${escapeHtml(String(first.year))})</span>` : ''}</h4>
        <p class="library-meta">${group.episodes.length} ${group.episodes.length === 1 ? 'حلقة' : 'حلقات'}${(() => { const seen = group.episodes.filter(ep => (libraryProgressOf(ep) || {}).watched).length; return seen ? ` · ✅ شاهدت ${seen} منها` : ''; })()}</p>
        <button class="tool-btn library-play" type="button">📂 عرض الحلقات</button>
      </div>`;
    card.onclick = () => {
      openSeries = group.series;
      renderLibrary();
      syncStickyHeights();
      document.getElementById('libraryGrid').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    grid.appendChild(card);
  });
  // الأفلام قسمان واضحان: ما يشتغل داخل المنصة أولاً، ثم ما يفتح
  // على منصته الخارجية، حتى يعرف المشاهد قبل الضغط أين سيشاهد.
  const internalFilms = standalone.filter(item => !item.externalOnly);
  const externalFilms = standalone.filter(item => item.externalOnly);
  const filmSection = (label, films) => {
    if (!films.length) return;
    const head = document.createElement('h3');
    head.className = 'library-series-head';
    head.innerHTML = `${label} <span>(${films.length} ${films.length === 1 ? 'فيلم' : 'أفلام'})</span>`;
    grid.appendChild(head);
    films.forEach(item => grid.appendChild(libraryEpisodeCard(item)));
  };
  filmSection('▶️ أفلام تشتغل داخل المنصة', internalFilms);
  filmSection('🌍 على المنصة — تفتح خارجياً', externalFilms);
}

function libraryEpisodeCard(item) {
  const card = document.createElement('article');
  card.className = 'library-card';
  const progress = libraryProgressOf(item);
  const resumeAt = progress && !progress.watched && progress.position > 10 ? progress.position : 0;
  card.innerHTML = `
    ${item.poster ? `<img class="library-poster" src="${escapeAttr(item.poster)}" alt="" loading="lazy" onerror="this.remove()">` : '<div class="library-poster placeholder">🎬</div>'}
    <div class="library-body">
      <h4>${escapeHtml(item.title || '')}${item.year ? ` <span class="library-year">(${escapeHtml(String(item.year))})</span>` : ''}</h4>
      <p class="library-meta">${escapeHtml(libraryTypeLabel(item.type))}${item.genre ? ` · ${escapeHtml(item.genre)}` : ''}${item.duration ? ` · ⏱ ${escapeHtml(item.duration)}` : ''}${item.rating ? ` · ${escapeHtml(item.rating)}` : ''} · ${escapeHtml(item.source || '')}${item.license ? ` · ${escapeHtml(item.license)}` : ''}</p>
      ${item.type === 'film' ? (item.externalOnly
        ? '<p class="library-badge library-badge-external">🌍 خارجي — يفتح على منصته، وقد لا يتاح في سوريا</p>'
        : '<p class="library-badge library-badge-internal">▶️ يشتغل داخل المنصة</p>') : ''}
      ${progress && progress.watched ? '<p class="library-progress">✅ شاهدتها</p>' : ''}
      ${resumeAt ? `<p class="library-progress">⏸️ توقفت عند ${formatLibraryTime(resumeAt)}</p>` : ''}
      ${item.description ? `<p class="library-desc">${escapeHtml(item.description)}</p>` : ''}
      <div class="library-card-actions">
        ${item.externalOnly
          ? `<a class="tool-btn library-play" href="${escapeAttr(item.url || '#')}" target="_blank" rel="noopener noreferrer">${item.type === 'film' ? `▶️ افتح على ${escapeHtml(item.platform || 'المنصة')}` : '▶️ افتح على يوتيوب'}</a>`
          : `<button class="tool-btn library-play" type="button">${resumeAt ? '⏯️ استئناف' : '▶️ تشغيل'}</button>`}
        <button class="tool-btn library-watched" type="button">${progress && progress.watched ? '↩️ إلغاء المشاهدة' : '✅ شاهدتها'}</button>
      </div>
    </div>`;
  const playBtn = card.querySelector('.library-play');
  if (item.externalOnly) {
    // الفيلم يفتح على منصته: لا نضيفه لـ«تابع المشاهدة» لأن مكان
    // التوقف عند المنصة لا عندنا. الحلقة الخارجية تُحفظ كآخر فتح.
    if (item.type !== 'film') {
      playBtn.addEventListener('click', () => { touchLibraryProgress(item, {}); renderLibrary(); });
    }
  } else {
    playBtn.onclick = () => playLibraryItem(item);
  }
  card.querySelector('.library-watched').onclick = () => {
    const nowWatched = !(libraryProgressOf(item) || {}).watched;
    touchLibraryProgress(item, { watched: nowWatched, ...(nowWatched ? { position: 0 } : {}) });
    renderLibrary();
  };
  return card;
}

// المشغّل يعيش أصلاً داخل قسم القنوات. عند تشغيل حلقة ننقله لأعلى
// قسم المكتبة حتى تبقى قائمة المكتبة تحته بدل الرجوع لقائمة القنوات،
// ونعيده لمكانه عند العودة للقنوات. النقل قبل ضبط src حتى لا يُعاد
// تحميل إطار يوتيوب.
function movePlayerToLibrary() {
  const player = document.querySelector('.player-area');
  const library = document.getElementById('library');
  if (player && library && player.parentElement !== library) {
    library.insertBefore(player, library.firstChild);
  }
  syncStickyHeights();
}

function restorePlayerToChannels() {
  const player = document.querySelector('.player-area');
  const main = document.getElementById('channelsMain');
  if (player && main && player.parentElement !== main) {
    main.appendChild(player);
  }
  syncStickyHeights();
}

function playLibraryItem(item) {
  if (item.externalOnly) return;
  saveCurrentLibraryPosition();
  currentLibraryItem = item;
  const saved = libraryProgressOf(item);
  const resumeAt = saved && !saved.watched && saved.position > 10 ? Math.floor(saved.position) : 0;
  touchLibraryProgress(item, saved && saved.watched ? { watched: false } : {});
  movePlayerToLibrary();
  const video = document.getElementById('video');
  const frame = document.getElementById('libraryFrame');
  const nowPlaying = document.getElementById('nowPlaying');
  document.getElementById('channelName').textContent = item.title || '';
  hidePlayerMsg();
  nowPlaying.style.display = 'none';
  if (hls) { hls.destroy(); hls = null; }
  currentChannel = null;
  updateFavBtn();

  if (item.embed) {
    // تضمين رسمي (يوتيوب): المشغّل الرسمي داخل إطار، مع استئناف
    // من مكان التوقف المحفوظ وتتبّع التقدم عبر IFrame API
    video.pause();
    video.removeAttribute('src');
    video.load();
    video.hidden = true;
    frame.hidden = false;
    const videoId = youtubeVideoId(item);
    if (ytPlayer && typeof ytPlayer.loadVideoById === 'function' && videoId) {
      ytPlayer.loadVideoById({ videoId, startSeconds: resumeAt });
      startLibraryProgressTracking();
    } else {
      const sep = item.embed.includes('?') ? '&' : '?';
      frame.src = `${item.embed}${sep}enablejsapi=1&autoplay=1${resumeAt ? `&start=${resumeAt}` : ''}`;
      loadYouTubeApi().then(YT => {
        if (!YT || currentLibraryItem !== item || ytPlayer) return;
        try {
          ytPlayer = new YT.Player('libraryFrame', {
            events: { onStateChange: onLibraryPlayerStateChange }
          });
          startLibraryProgressTracking();
        } catch {}
      });
    }
  } else if (item.url) {
    frame.hidden = true;
    frame.removeAttribute('src');
    video.hidden = false;
    video.src = item.url;
    video.play().catch(() => {});
  }
  updateLibraryNextButton();
  renderLibrary();
  showView('library');
  syncStickyHeights();
  // نمرّر الشبكة لا المشغّل: المشغّل ملتصق فيبقى ظاهراً، وهامش
  // تمرير الشبكة يهبط بزر «رجوع لكل المسلسلات» تحته لا خلفه.
  // التمرير للمشغّل نفسه كان يدفن الزر تحت المشغّل الملتصق.
  document.getElementById('libraryGrid').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function stopLibraryFrame() {
  saveCurrentLibraryPosition();
  stopLibraryProgressTracking();
  const frame = document.getElementById('libraryFrame');
  const video = document.getElementById('video');
  if (frame && !frame.hidden) {
    if (ytPlayer && typeof ytPlayer.stopVideo === 'function') {
      try { ytPlayer.stopVideo(); } catch {}
    } else {
      frame.removeAttribute('src');
    }
    frame.hidden = true;
    video.hidden = false;
  }
  currentLibraryItem = null;
  updateLibraryNextButton();
}

/* ===== Init ===== */
async function loadPlaylist() {
  const sources = [PLAYLIST_LOCAL, PLAYLIST_FALLBACK];
  for (const src of sources) {
    try {
      const res = await fetch(src, { cache: 'no-store' });
      if (!res.ok) continue;
      const text = await res.text();
      const channels = parseM3U(text);
      if (channels.length > 0) return channels;
    } catch (e) {
      console.warn(`فشل تحميل ${src}:`, e);
    }
  }
  throw new Error('لم يتم تحميل أي مصدر');
}

async function init() {
  favorites = loadFavorites();

  try {
    try {
      const metaRes = await fetch(CHANNEL_META_URL, { cache: 'no-store' });
      if (metaRes.ok) channelMeta = await metaRes.json();
    } catch { channelMeta = {}; }
    allChannels = cleanChannels(await loadPlaylist());
    allChannels.forEach(ch => ch.category = detectCategory(ch));

    renderStats();
    renderCategories();
    renderCountryFilter();
    applyFilters();
    renderFavorites();
    updateFavBtn();
    libraryItems = await loadLibrary();
    renderLibrary();
  } catch (err) {
    console.error(err);
    document.getElementById('channelList').innerHTML =
      `<li class="error">⚠️ فشل تحميل القائمة: ${escapeHtml(err.message)}</li>`;
  }
}

document.getElementById('search').addEventListener('input', applyFilters);
document.getElementById('favBtn').addEventListener('click', toggleFavorite);
const countryFilterEl = document.getElementById('countryFilter');
if (countryFilterEl) countryFilterEl.addEventListener('change', (e) => {
  currentCountry = e.target.value;
  applyFilters();
});
function showView(view) {
  const isLibrary = view === 'library';
  if (!isLibrary) restorePlayerToChannels();
  document.getElementById('channelsMain').hidden = isLibrary;
  document.getElementById('library').hidden = !isLibrary;
  document.getElementById('viewChannelsBtn').classList.toggle('active', !isLibrary);
  document.getElementById('viewLibraryBtn').classList.toggle('active', isLibrary);
}
// الشريط العلوي يبقى ظاهراً دائماً (sticky)، والمشغّل الملتصق يقف
// تحته لا فوقه حتى يبقى الرجوع للرئيسية ممكناً أثناء التشغيل
// والتمرير. ارتفاعا الشريط والمشغّل يختلفان بين الهاتف وسطح
// المكتب، فنقيسهما: هامش تمرير شبكة المكتبة (scroll-margin-top)
// يحتاج ارتفاع المشغّل وهو داخل المكتبة حتى لا يندفن زر
// «رجوع لكل المسلسلات» تحت الشريط أو المشغّل عند فتح مسلسل.
function syncStickyHeights() {
  const header = document.querySelector('header');
  if (header) {
    document.documentElement.style.setProperty(
      '--header-height', `${header.offsetHeight}px`);
  }
  const player = document.querySelector('.player-area');
  const library = document.getElementById('library');
  const inLibrary = player && library && player.parentElement === library;
  document.documentElement.style.setProperty(
    '--library-player-height', inLibrary ? `${player.offsetHeight}px` : '0px');
}
syncStickyHeights();
window.addEventListener('resize', syncStickyHeights);
window.addEventListener('load', syncStickyHeights);
if (window.ResizeObserver) {
  const stickyObserver = new ResizeObserver(syncStickyHeights);
  const headerEl = document.querySelector('header');
  const playerEl = document.querySelector('.player-area');
  if (headerEl) stickyObserver.observe(headerEl);
  if (playerEl) stickyObserver.observe(playerEl);
}

// كلمة «لوحة IPTV» بالهيدر ترجع للصفحة الرئيسية من أي مكان:
// عرض القنوات، بلا بحث، والمكتبة على مجموعاتها من أولها.
document.getElementById('homeLink').addEventListener('click', (e) => {
  e.preventDefault();
  stopLibraryFrame();
  openSeries = null;
  const librarySearch = document.getElementById('librarySearch');
  if (librarySearch) librarySearch.value = '';
  renderLibrary();
  const search = document.getElementById('search');
  if (search && search.value) { search.value = ''; applyFilters(); }
  showView('channels');
  window.scrollTo({ top: 0, behavior: 'smooth' });
});
document.getElementById('viewChannelsBtn').addEventListener('click', () => showView('channels'));
document.getElementById('viewLibraryBtn').addEventListener('click', () => showView('library'));
const librarySearchEl = document.getElementById('librarySearch');
if (librarySearchEl) librarySearchEl.addEventListener('input', renderLibrary);
const libraryShowAdultEl = document.getElementById('libraryShowAdult');
if (libraryShowAdultEl) libraryShowAdultEl.addEventListener('change', () => {
  libraryShowAdult = libraryShowAdultEl.checked;
  renderLibrary();
});
document.getElementById('browserOnly').addEventListener('change', (e) => {
  browserOnly = e.target.checked;
  applyFilters();
});
document.getElementById('exportCurrentBtn').addEventListener('click', () =>
  downloadM3U(filteredChannels, 'iptv-المعروض.m3u'));
document.getElementById('exportFavBtn').addEventListener('click', () =>
  downloadM3U(favoriteChannels(), 'iptv-المفضلة.m3u'));
document.getElementById('copyStreamBtn').addEventListener('click', () => {
  if (currentChannel) copyText(currentChannel.url, 'تم نسخ رابط البث ✅ الصقه في برنامج IPTV');
});
document.getElementById('copyMergedBtn').addEventListener('click', () =>
  copyText(MERGED_PLAYLIST_URL, 'تم نسخ رابط القائمة المدمجة ✅'));
document.getElementById('guideBtn').addEventListener('click', (e) => {
  const guide = document.getElementById('guide');
  guide.hidden = !guide.hidden;
  e.currentTarget.setAttribute('aria-expanded', String(!guide.hidden));
});

// تفضيل «تشغيل التالية تلقائياً» محفوظ على الجهاز، وحفظ مكان
// التوقف عند إغلاق الصفحة أو إخفائها حتى لا يضيع آخر تقدم.
const libraryAutoNextEl = document.getElementById('libraryAutoNext');
if (libraryAutoNextEl) {
  try { libraryAutoNextEl.checked = localStorage.getItem(LIBRARY_AUTONEXT_KEY) === '1'; } catch {}
  libraryAutoNextEl.addEventListener('change', () => {
    try { localStorage.setItem(LIBRARY_AUTONEXT_KEY, libraryAutoNextEl.checked ? '1' : '0'); } catch {}
  });
}
window.addEventListener('beforeunload', saveCurrentLibraryPosition);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveCurrentLibraryPosition();
});

init();
