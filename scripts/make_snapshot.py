"""Build the dev-only catalogue snapshot from the live public catalogue.

Rows come from the same Supabase project the live site reads, with the public
key, so the fixture is real catalogue data. Dev-only: the file it writes is read
only by src/lib/dev/catalogFixture.ts behind a dev flag.
"""
import json
import re
import subprocess
import sys
import urllib.parse

ENV = open('/downloads/reconstruct/.env', encoding='utf-8').read()
KEY = re.search(r'^VITE_SUPABASE_PUBLISHABLE_KEY=(.*)$', ENV, re.M).group(1).strip()
URL = 'https://biffkfwbnhlmwziasypq.supabase.co'

SELECT = ('id,title,category,type,description_ar,description_en,preview_path,created_at,'
          'owner_id,resource_files(id,name,storage_path,size_bytes,mime)')


def get(path):
    out = subprocess.run(['curl', '-s', '-m', '40', URL + path,
                          '-H', 'apikey: ' + KEY, '-H', 'Authorization: Bearer ' + KEY],
                         capture_output=True, text=True)
    return json.loads(out.stdout or '[]')


def main():
    rows = []
    seen = set()
    for cat in ['Fonts', 'Mockups', 'Prompts', 'png', 'Templates', 'Icons', 'Vectors', 'Textures']:
        page = get('/rest/v1/resources?select=' + urllib.parse.quote(SELECT, safe=',()*') +
                   '&status=eq.published&category=eq.' + urllib.parse.quote(cat) +
                   '&order=created_at.desc&limit=120')
        if not isinstance(page, list):
            continue
        for r in page:
            if r['id'] not in seen:
                seen.add(r['id'])
                rows.append(r)

    counts = get('/rest/v1/rpc/resource_interaction_counts')
    if not isinstance(counts, list):
        counts = []

    resources = []
    for r in rows:
        files = [
            {'id': f.get('id'), 'name': f.get('name'), 'storage_path': f.get('storage_path'),
             'size_bytes': f.get('size_bytes'), 'mime': f.get('mime')}
            for f in (r.get('resource_files') or [])
        ]
        resources.append({
            'id': r['id'],
            'title': r.get('title') or '',
            'category': r.get('category') or '',
            'type': r.get('type') or '',
            'descAr': r.get('description_ar'),
            'descEn': r.get('description_en'),
            'previewImage': None,
            'assetCount': len(files),
            'downloadUrl': None,
            'previewUrl': None,
            'featured': False,
            'createdAt': r.get('created_at') or '',
            'tags': [],
            'ownerId': r.get('owner_id') or '',
            'ownerName': None,
            'ownerProfession': '',
            'ownerAvatar': None,
            'ownerVerified': False,
            'files': files,
        })

    cmap = {}
    for c in counts:
        cmap[c['resource_id']] = {
            'likes': int(c.get('likes') or 0),
            'saves': int(c.get('saves') or 0),
            'downloads': int(c.get('downloads') or 0),
        }

    snapshot = {'resources': resources, 'counts': cmap}
    out = '/downloads/reconstruct/src/lib/dev/catalog-snapshot.json'
    with open(out, 'w', encoding='utf-8') as fh:
        json.dump(snapshot, fh, ensure_ascii=False)
    cats = {}
    for r in resources:
        cats[r['category']] = cats.get(r['category'], 0) + 1
    print('rows', len(resources), 'counts', len(cmap), 'categories', cats)


if __name__ == '__main__':
    main()
