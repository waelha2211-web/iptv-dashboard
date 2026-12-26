/* ===== State ===== */
let allChannels = [];
let filteredChannels = [];
let currentCategory = 'all';
let renderLimit = 500;
let favorites = [];
let currentChannel = null;
let hls = null;
let browserOnly = false;

/* ===== Constants ===== */
const PLAYLIST_LOCAL = 'playlists/merged.m3u';
const PLAYLIST_FALLBACK = 'https://iptv-org.github.io/iptv/languages/ara.m3u';
const FAV_KEY = 'iptv_favorites_v1';
const MERGED_PLAYLIST_URL = 'https://iptv.kharbashat.cv/playlists/merged.m3u';

/* ===== Categories ===== */
const CATEGORIES = [
  { id: 'all', label: 'الكل', keywords: [] },
  { id: 'sports', label: 'رياضة', keywords: ['sport', 'رياض', 'bein', 'ssc', 'mbc action', 'ad sports', 'dubai sports', 'abu dhabi sports', 'kooora'] },
  { id: 'news', label: 'أخبار', keywords: ['news', 'أخبار', 'اخبار', 'cnn', 'bbc', 'sky news', 'al arabiya', 'aljazeera', 'العربية', 'الجزيرة', 'سكاي', 'extra news', 'العالم'] },
  { id: 'movies', label: 'أفلام', keywords: ['movie', 'film', 'cinema', 'أفلام', 'افلام', 'mbc2', 'mbc max', 'fox movies', 'osn movies', 'rotana cinema', 'روتانا سينما'] },
  { id: 'kids', label: 'أطفال', keywords: ['kid', 'kids', 'cartoon', 'child', 'أطفال', 'اطفال', 'كرتون', 'mbc3', 'spacetoon', 'majid', 'براعم', 'طيور الجنة'] },
  { id: 'music', label: 'موسيقى', keywords: ['music', 'موسيق', 'راديو', 'radio', 'mtv', 'rotana', 'روتانا', 'mazzika', 'مزيكا', 'اغاني', 'أغاني'] },
  { id: 'series', label: 'مسلسلات', keywords: ['series', 'مسلسل', 'drama', 'دراما', 'mbc drama', 'osn series'] },
  { id: 'religious', label: 'ديني', keywords: ['quran', 'قرآن', 'قران', 'islam', 'إسلام', 'islamic', 'ديني', 'saudi quran', 'quran tv', 'إذاعة القرآن', 'sunna', 'سنة'] },
  { id: 'documentary', label: 'وثائقي', keywords: ['documentary', 'doc', 'nat geo', 'national geographic', 'discovery', 'history', 'وثائقي'] },
  { id: 'general', label: 'عام', keywords: ['general', 'عام', 'mbc1', 'mbc4', 'mbc5', 'dubai', 'abu dhabi', 'saudi', 'sbc', 'الوطنية', 'dmc', 'cbc'] }
];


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
  const haystack = normalizeText(`${channel.name || ''} ${channel.group || ''}`);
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
function detectCategory(channel) {
  const group = (channel.group || '').toLowerCase();
  const name = (channel.name || '').toLowerCase();
  const text = group + ' ' + name;

  if (group.includes('sport') || group.includes('رياض')) return 'sports';
  if (group.includes('news') || group.includes('أخبار') || group.includes('اخبار')) return 'news';
  if (group.includes('movie') || group.includes('film') || group.includes('أفلام') || group.includes('افلام')) return 'movies';
  if (group.includes('kid') || group.includes('child') || group.includes('أطفال') || group.includes('اطفال')) return 'kids';
  if (group.includes('music') || group.includes('موسيق')) return 'music';
  if (group.includes('relig') || group.includes('islam') || group.includes('quran') || group.includes('دين')) return 'religious';
  if (group.includes('document') || group.includes('وثائق')) return 'documentary';
  if (group.includes('series') || group.includes('drama') || group.includes('مسلسل') || group.includes('درام')) return 'series';

  for (const cat of CATEGORIES) {
    if (cat.id === 'all' || cat.id === 'general') continue;
    for (const kw of cat.keywords) {
      if (text.includes(kw)) return cat.id;
    }
  }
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
    li.innerHTML = `
      <span class="ch-logo" data-initial="${escapeAttr(initial)}">${ch.logo ? `<img src="${escapeAttr(ch.logo)}" alt="" loading="lazy" onerror="this.parentElement.textContent=this.parentElement.dataset.initial">` : escapeHtml(initial)}</span>
      <span class="ch-name">${escapeHtml(ch.name)}</span>
      ${isHttpChannel(ch) ? '<span class="http-badge" title="رابط غير مشفّر http — يحجب المتصفح تشغيله، شغّله من برنامج IPTV">http</span>' : ''}
    `;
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

function toggleFavorite() {
  if (!currentChannel) return;
  const idx = favorites.indexOf(currentChannel.url);
  if (idx >= 0) {
    favorites.splice(idx, 1);
  } else {
    favorites.push(currentChannel.url);
  }
  localStorage.setItem(FAV_KEY, JSON.stringify(favorites));
  updateFavBtn();
  renderFavorites();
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
    allChannels = cleanChannels(await loadPlaylist());
    allChannels.forEach(ch => ch.category = detectCategory(ch));

    renderStats();
    renderCategories();
    applyFilters();
    renderFavorites();
    updateFavBtn();
  } catch (err) {
    console.error(err);
    document.getElementById('channelList').innerHTML =
      `<li class="error">⚠️ فشل تحميل القائمة: ${escapeHtml(err.message)}</li>`;
  }
}

document.getElementById('search').addEventListener('input', applyFilters);
document.getElementById('favBtn').addEventListener('click', toggleFavorite);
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

init();
