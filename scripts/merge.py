#!/usr/bin/env python3
"""دمج عدة قوائم M3U مع إزالة التكرار حسب الرابط.

روابط playlists/excluded-dead.txt (مؤكد موتها بفحوصات متكررة) تُستبعد
بالرابط الدقيق، وplaylists/arabic-extra.m3u إضافات عربية مُتحقق منها يدوياً
لا يمسّها التحديث اليومي (يحدّث خمسة ملفات مصدر فقط).

قاعدتان إضافيتان لقنوات http (المتصفح يحجبها من صفحة https):
1) إذا وُجدت القناة نفسها بنسخة https (نفس tvg-id أو نفس الاسم المطبّع
   مطابقة مؤكدة) تُحذف نسخة http المكررة ويُحتفظ بـhttps فقط.
2) لقنوات http الباقية يُجرَّب نفس الرابط بمخطط https بطلب خفيف؛ إن ردّ
   بقائمة تشغيل صالحة يُبدَّل الرابط إلى https، وعند أي فشل أو شك يبقى
   http كما هو. حدود الفحص موثقة عند probe_https_upgrade أدناه.
"""
import ipaddress
import json
import os
import re
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from urllib.parse import urlsplit

# حدود فحص تبديل المخطط: لا يكسر التحديث اليومي ولا يطيله بلا حد.
PROBE_TIMEOUT_SECONDS = 4        # مهلة كل طلب على حدة
PROBE_WORKERS = 16               # توازٍ محدود
PROBE_DEADLINE_SECONDS = 120     # سقف زمني كلي للفحص كله
PROBE_READ_BYTES = 64 * 1024     # نقرأ بداية قائمة التشغيل فقط، لا بثاً
# يمكن إيقاف الفحص كلياً بمتغير بيئة IPTV_PROBE_HTTPS=0 (للاختبار مثلاً).


def is_broken_entry(meta):
    """صفوف تسرّبت إليها بقايا ترويسات HTTP أو تحليل مكسور، لا قنوات حقيقية."""
    for line in meta:
        if not line.startswith('#EXTINF'):
            continue
        # الاسم هو ما بعد أول فاصلة؛ أي بقايا ترويسات بعده تعني صفاً مكسوراً
        name = line.split(',', 1)[-1].strip() if ',' in line else ''
        if not name or len(name) > 140:
            return True
        if re.search(r'group-title=|like gecko|chrome/\d|mozilla/|user-agent', name, re.I):
            return True
        if '",' in name:
            return True
    return False


def parse_m3u(path):
    entries = []
    try:
        with open(path, 'r', encoding='utf-8', errors='ignore') as f:
            lines = [l.rstrip('\n') for l in f]
    except Exception as e:
        print(f"خطأ في قراءة {path}: {e}", file=sys.stderr)
        return entries

    i = 0
    while i < len(lines):
        line = lines[i]
        if line.startswith('#EXTINF'):
            meta = [line]
            j = i + 1
            url = None
            while j < len(lines):
                lj = lines[j].strip()
                if not lj:
                    j += 1
                    continue
                if lj.startswith('#'):
                    meta.append(lj)
                    j += 1
                else:
                    url = lj
                    break
            if url:
                entries.append((meta, url))
            i = j + 1
        else:
            i += 1
    return entries


def extinf_parts(meta):
    """يستخرج (tvg-id, الاسم) من سطر #EXTINF، باحترام علامات الاقتباس."""
    for line in meta:
        if not line.startswith('#EXTINF'):
            continue
        m = re.search(r'tvg-id="([^"]*)"', line, re.I)
        # ما بعد @ صيغة البث (مثل @sd/@hd) لا قناة مختلفة، فالمطابقة على الأساس
        tvg_id = m.group(1).strip().lower().split('@')[0] if m else ''
        # الاسم بعد أول فاصلة خارج علامات الاقتباس
        in_quotes = False
        name = ''
        for idx, ch in enumerate(line):
            if ch == '"':
                in_quotes = not in_quotes
            elif ch == ',' and not in_quotes:
                name = line[idx + 1:].strip()
                break
        return tvg_id, name
    return '', ''


_QUALITY_PAREN = re.compile(
    r'\(\s*(?:\d{3,4}p|4k|uhd|fhd|hd|sd)\s*\)', re.I)


def normalize_name(name):
    """اسم مطبّع للمطابقة المؤكدة: حالة أحرف، جودة بين قوسين، ترقيم، مسافات."""
    text = _QUALITY_PAREN.sub(' ', name or '')
    text = text.lower()
    text = re.sub(r'[^\w]+', ' ', text, flags=re.UNICODE)
    return re.sub(r'\s+', ' ', text).strip()


def drop_http_duplicates(entries):
    """يحذف نسخة http إذا وُجدت القناة نفسها بـhttps مطابقة مؤكدة.

    المطابقة: نفس tvg-id (غير فارغ)، أو نفس الاسم المطبّع بشرط ألا يكون
    للطرفين tvg-id مختلفان (عندها قد تكونا قناتين مختلفتين بنفس الاسم).
    المطابقات المحتملة/الفضفاضة لا تُحذف. قنوات https فيما بينها لا تُمسّ.
    """
    https_ids = set()
    https_name_ids = {}  # الاسم المطبّع -> مجموعة tvg-id لنسخ https (قد تضم '')
    for meta, url in entries:
        if not url.lower().startswith('https://'):
            continue
        tvg_id, name = extinf_parts(meta)
        if tvg_id:
            https_ids.add(tvg_id)
        norm = normalize_name(name)
        if norm:
            https_name_ids.setdefault(norm, set()).add(tvg_id)

    kept = []
    dropped = 0
    for meta, url in entries:
        if url.lower().startswith('http://'):
            tvg_id, name = extinf_parts(meta)
            norm = normalize_name(name)
            duplicate = False
            if tvg_id and tvg_id in https_ids:
                duplicate = True
            elif norm and norm in https_name_ids:
                ids = https_name_ids[norm]
                # مؤكدة إن لم يتعارض tvg-id الطرفين
                if not tvg_id or '' in ids or tvg_id in ids:
                    duplicate = True
            if duplicate:
                dropped += 1
                continue
        kept.append((meta, url))
    return kept, dropped


def probe_eligible(url):
    """هل يصلح الرابط لفحص تبديل المخطط؟ نتخطى ما لا أمل فيه بأمان.

    - عناوين IP: شهادة TLS صالحة عليها نادرة جداً، والمتصفح سيرفضها غالباً.
    - منفذ صريح غير 80 (مثل 8080/8000): خدمة https على المنفذ نفسه نادرة.
    - مسار لا ينتهي بـ.m3u8: لا نستطيع التحقق أنه قائمة تشغيل بطلب خفيف.
    """
    try:
        parts = urlsplit(url)
    except ValueError:
        return False
    if parts.scheme.lower() != 'http' or not parts.hostname:
        return False
    try:
        ipaddress.ip_address(parts.hostname)
        return False  # عنوان IP حرفي
    except ValueError:
        pass
    try:
        if parts.port not in (None, 80):
            return False
    except ValueError:
        return False
    return parts.path.lower().endswith('.m3u8')


def probe_https_upgrade(url):
    """يجرّب نفس الرابط بـhttps؛ يعيد True فقط عند نجاح مؤكد.

    النجاح المؤكد: رد 200 بعد تحويلات تنتهي بـhttps (لا رجوع إلى http)،
    ومحتوى يبدأ بـ#EXTM3U، ولا روابط http:// صريحة في الجزء المقروء
    (مقاطع http داخل قائمة https يحجبها المتصفح أيضاً).
    حدّ معروف: نقرأ بداية القائمة فقط، فمقطع http متأخر جداً في قائمة
    طويلة قد لا يُرى؛ عندها يفشل التشغيل بالمتصفح كحاله اليوم، لا أسوأ.
    أي خطأ أو شك يعيد False ويبقى رابط http كما هو.
    """
    https_url = 'https://' + url[len('http://'):]
    request = urllib.request.Request(https_url, headers={
        'User-Agent': 'Mozilla/5.0 (compatible; iptv-dashboard-merge/1.0)',
        'Accept': 'application/vnd.apple.mpegurl, application/x-mpegURL, */*',
    })
    try:
        with urllib.request.urlopen(request, timeout=PROBE_TIMEOUT_SECONDS) as resp:
            if resp.status != 200:
                return False
            if not resp.geturl().lower().startswith('https://'):
                return False  # تحويل راجع إلى http
            body = resp.read(PROBE_READ_BYTES)
    except Exception:
        return False
    text = body.decode('utf-8', errors='ignore').lstrip('\ufeff \t\r\n')
    if not text.startswith('#EXTM3U'):
        return False
    for line in text.splitlines():
        stripped = line.strip()
        if stripped and not stripped.startswith('#') \
                and stripped.lower().startswith('http://'):
            return False
    return True


def upgrade_http_schemes(entries):
    """يفحص قنوات http الباقية ويبدّل مخطط ما نجح فحصه إلى https.

    يعيد (entries, عدد المفحوصة, عدد المبدّلة, زمن الفحص بالثواني).
    الفحص كله محصور بسقف زمني؛ ما لم يُفحص ضمنه يبقى http كما هو،
    وأي استثناء لا يكسر الدمج.
    """
    if os.environ.get('IPTV_PROBE_HTTPS', '1') == '0':
        return entries, 0, 0, 0.0

    candidates = [i for i, (_, url) in enumerate(entries) if probe_eligible(url)]
    if not candidates:
        return entries, 0, 0, 0.0

    start = time.monotonic()
    upgraded_idx = set()
    probed = 0
    try:
        with ThreadPoolExecutor(max_workers=PROBE_WORKERS) as pool:
            futures = {pool.submit(probe_https_upgrade, entries[i][1]): i
                       for i in candidates}
            try:
                for future in as_completed(futures, timeout=PROBE_DEADLINE_SECONDS):
                    probed += 1
                    try:
                        if future.result():
                            upgraded_idx.add(futures[future])
                    except Exception:
                        pass
            except TimeoutError:
                pass  # بلغنا السقف الزمني؛ الباقي يبقى http
    except Exception as e:
        print(f"تحذير: فشل فحص تبديل المخطط ({e})، تبقى الروابط كما هي",
              file=sys.stderr)
        return entries, probed, 0, time.monotonic() - start

    if upgraded_idx:
        entries = [
            (meta, 'https://' + url[len('http://'):]) if i in upgraded_idx
            else (meta, url)
            for i, (meta, url) in enumerate(entries)
        ]
    return entries, probed, len(upgraded_idx), time.monotonic() - start


def load_excluded_urls(playlist_dir):
    """روابط مؤكد موتها (excluded-dead.txt) تُستبعد من الدمج.

    سطر لكل رابط، وأسطر # تعليقات. الملف اختياري: غيابه يعني لا استبعاد.
    الاستبعاد بالرابط الدقيق فقط، فنسخة أخرى شغالة من القناة نفسها تبقى.
    """
    path = os.path.join(playlist_dir, 'excluded-dead.txt')
    excluded = set()
    try:
        with open(path, 'r', encoding='utf-8', errors='ignore') as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#'):
                    excluded.add(line)
    except FileNotFoundError:
        pass
    return excluded


CHANNELS_API_URL = 'https://iptv-org.github.io/api/channels.json'


def write_channel_meta(entries, playlist_dir):
    """يكتب channel-meta.json مضغوطاً: tvg-id -> [بلد, تصنيفات iptv-org].

    اللوحة تستخدمه لتصنيف القنوات وإظهار البلد بدل «عام» لكل شيء.
    عند فشل الجلب يبقى الملف القديم كما هو ولا يكسر الدمج.
    """
    ids = set()
    for meta, _url in entries:
        tvg_id, _name = extinf_parts(meta)
        if tvg_id:
            ids.add(tvg_id)
    if not ids:
        return 0
    try:
        req = urllib.request.Request(CHANNELS_API_URL, headers={
            'User-Agent': 'Mozilla/5.0 (compatible; iptv-dashboard-merge/1.0)',
            'Accept': 'application/json',
        })
        with urllib.request.urlopen(req, timeout=30) as resp:
            channels = json.loads(resp.read().decode('utf-8'))
    except Exception as e:
        print(f"تحذير: فشل جلب بيانات iptv-org ({e})، يبقى channel-meta.json القديم",
              file=sys.stderr)
        return 0
    out = {}
    for ch in channels:
        cid = str(ch.get('id') or '').lower()
        if cid in ids:
            out[cid] = [str(ch.get('country') or '').lower(),
                        ch.get('categories') or []]
    if not out:
        return 0
    path = os.path.join(playlist_dir, 'channel-meta.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    return len(out)


def main():
    playlist_dir = sys.argv[1] if len(sys.argv) > 1 else 'playlists'
    out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(playlist_dir, 'merged.m3u')

    excluded_urls = load_excluded_urls(playlist_dir)
    excluded_count = 0
    seen_urls = set()
    entries = []

    for fname in sorted(os.listdir(playlist_dir)):
        if fname == 'merged.m3u':
            continue
        if not (fname.endswith('.m3u') or fname.endswith('.m3u8')):
            continue

        path = os.path.join(playlist_dir, fname)
        for meta, url in parse_m3u(path):
            if url in excluded_urls:
                excluded_count += 1
                continue
            if url in seen_urls or is_broken_entry(meta):
                continue
            seen_urls.add(url)
            entries.append((meta, url))

    entries, dropped = drop_http_duplicates(entries)
    entries, probed, upgraded, probe_seconds = upgrade_http_schemes(entries)

    merged = []
    for meta, url in entries:
        merged.extend(meta)
        merged.append(url)

    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('#EXTM3U\n')
        f.write('\n'.join(merged))
        f.write('\n')

    print(f"✅ تم دمج {len(entries)} قناة فريدة في {out_path}")
    print(f"🚫 استُبعد {excluded_count} رابط مؤكد موته من excluded-dead.txt")
    print(f"🧹 حُذف {dropped} مكرر http له بديل https مؤكد")
    print(f"🔒 فُحص {probed} رابط http لتبديل المخطط، بُدّل {upgraded} إلى https "
          f"(زمن الفحص {probe_seconds:.1f} ثانية)")
    meta_count = write_channel_meta(entries, playlist_dir)
    if meta_count:
        print(f"🏷️ كُتبت بيانات {meta_count} قناة في channel-meta.json")


if __name__ == '__main__':
    main()
