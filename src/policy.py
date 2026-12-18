"""Verify BIS original text and derive scoped hypotheses without sending source prose."""
import re,hashlib
import requests


def verify(item):
    number=item.get('document','')
    if item.get('source')!='BIS' or not re.fullmatch(r'\d{4}-\d{4,6}',number):return None
    day=item['stamp'][:10]
    if not re.fullmatch(r'\d{4}-\d\d-\d\d',day):return None
    url=f'https://www.govinfo.gov/content/pkg/FR-{day}/html/{number}.htm'
    with requests.get(url,timeout=(4,12),allow_redirects=False,stream=True) as r:
        if r.status_code!=200:return dict(url=url,verified=False)
        raw=r.raw.read(3000001,decode_content=True)
    text=' '.join(re.sub(r'<[^>]+>',' ',raw.decode('utf8','replace')).lower().split())
    verified=len(raw)<=3000000 and number in text and 'bureau of industry and security' in text
    tags=[k for k,p in [('出口许可','license requirement'),('实体清单','entity list'),
           ('半导体','semiconductor'),('先进计算','advanced computing'),('豁免','exception')] if p in text]
    return dict(url=url,verified=verified,sha256=hashlib.sha256(raw).hexdigest(),subjects=tags,
                note='只确认文件编号和发布机构。适用产品、范围和生效日期须另核。')
