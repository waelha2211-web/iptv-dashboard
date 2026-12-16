/* ===== State ===== */
let allChannels = [];
let filteredChannels = [];
let currentCategory = 'all';
let renderLimit = 500;
let favorites = [];
let currentChannel = null;
let hls = null;

/* ===== Constants ===== */
const PLAYLIST_LOCAL = 'playlists/merged.m3u';
const PLAYLIST_FALLBACK = 'https://iptv-org.github.io/iptv/languages/ara.m3u';
const FAV_KEY = 'iptv_favorites_v1';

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
  const search = document.getElementById('search').value.toLowerCase().trim();
  renderLimit = 500;

  filteredChannels = allChannels.filter(ch => {
    if (currentCategory !== 'all' && ch.category !== currentCategory) return false;
    if (search && !ch.name.toLowerCase().includes(search)) return false;
    return true;
  });

  renderChannels();
}

function renderChannels() {
  const list = document.getElementById('channelList');
  document.getElementById('count').textContent = `(${filteredChannels.length})`;

  if (filteredChannels.length === 0) {
    list.innerHTML = '<li class="empty">لا توجد نتائج</li>';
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
    li.innerHTML = `
      <span class="ch-logo">${ch.logo ? `<img src="${escapeAttr(ch.logo)}" alt="" loading="lazy" onerror="this.parentElement.textContent='📺'">` : '📺'}</span>
      <span class="ch-name">${escapeHtml(ch.name)}</span>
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
function playChannel(channel) {
  const video = document.getElementById('video');
  const nowPlaying = document.getElementById('nowPlaying');

  currentChannel = channel;
  document.getElementById('channelName').textContent = channel.name;
  nowPlaying.style.display = 'none';

  if (hls) {
    hls.destroy();
    hls = null;
  }
  video.pause();
  video.removeAttribute('src');
  video.load();

  const isHls = channel.url.toLowerCase().includes('.m3u8');

  if (isHls && window.Hls && Hls.isSupported()) {
    hls = new Hls({ enableWorker: true, lowLatencyMode: false });
    hls.loadSource(channel.url);
    hls.attachMedia(video);
    hls.on(Hls.Events.ERROR, (e, data) => {
      if (data.fatal) {
        console.error('HLS error:', data);
        nowPlaying.textContent = '⚠️ تعذر تشغيل هذه القناة';
        nowPlaying.style.display = 'block';
      }
    });
  } else {
    video.src = channel.url;
  }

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
    allChannels = await loadPlaylist();
    allChannels.forEach(ch => ch.category = detectCategory(ch));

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

init();
