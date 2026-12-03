# Bundles headshots + team logos as small WebP data URIs for the offline preview (the preview page blocks remote images).
import json, base64, io, sys, urllib.request, concurrent.futures as cf
from PIL import Image
snap = json.load(open('snap.json'))
pids = sorted({k[4:] for k in snap if k.startswith('ath:')})
abbrs = sorted({t['abbr'].lower() for t in snap['teams']})
def get(url, size, q):
    try:
        raw = urllib.request.urlopen(url, timeout=20).read()
        im = Image.open(io.BytesIO(raw)).convert('RGBA'); im.thumbnail(size)
        b = io.BytesIO(); im.save(b, 'WEBP', quality=q, method=6)
        return 'data:image/webp;base64,' + base64.b64encode(b.getvalue()).decode()
    except Exception as e:
        return None
out = {'p': {}, 't': {}}
with cf.ThreadPoolExecutor(12) as ex:
    for pid, uri in zip(pids, ex.map(lambda i: get(f'https://a.espncdn.com/i/headshots/nfl/players/full/{i}.png', (360, 262), 72), pids)):
        if uri: out['p'][pid] = uri
    for a, uri in zip(abbrs, ex.map(lambda a: get(f'https://a.espncdn.com/i/teamlogos/nfl/500/{a}.png', (120, 120), 85), abbrs)):
        if uri: out['t'][a] = uri
json.dump(out, open('imgs.json', 'w'))
print(len(out['p']), 'of', len(pids), 'headshots;', len(out['t']), 'logos;', round(len(json.dumps(out)) / 1e6, 2), 'MB')
