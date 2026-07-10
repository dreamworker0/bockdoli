import re
with open('src/data/patterns.js', 'r', encoding='utf-8') as f:
    content = f.read()
ids = re.findall(r"id: '([^']+)'", content)
print(f'Total: {len(ids)} patterns')
dupes = [x for x in set(ids) if ids.count(x) > 1]
if dupes:
    print(f'Dupes: {dupes}')
else:
    print('No duplicates')
cats = re.findall(r"category: '([^']+)'", content)
for cat in sorted(set(cats)):
    print(f'  {cat}: {cats.count(cat)}')
