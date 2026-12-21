#!/usr/bin/env python3
"""دمج عدة قوائم M3U مع إزالة التكرار حسب الرابط."""
import os
import re
import sys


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


def main():
    playlist_dir = sys.argv[1] if len(sys.argv) > 1 else 'playlists'
    out_path = sys.argv[2] if len(sys.argv) > 2 else os.path.join(playlist_dir, 'merged.m3u')

    seen_urls = set()
    merged = []
    total = 0

    for fname in sorted(os.listdir(playlist_dir)):
        if fname == 'merged.m3u':
            continue
        if not (fname.endswith('.m3u') or fname.endswith('.m3u8')):
            continue

        path = os.path.join(playlist_dir, fname)
        entries = parse_m3u(path)
        for meta, url in entries:
            if url in seen_urls or is_broken_entry(meta):
                continue
            seen_urls.add(url)
            merged.extend(meta)
            merged.append(url)
            total += 1

    with open(out_path, 'w', encoding='utf-8') as f:
        f.write('#EXTM3U\n')
        f.write('\n'.join(merged))
        f.write('\n')

    print(f"✅ تم دمج {total} قناة فريدة في {out_path}")


if __name__ == '__main__':
    main()
