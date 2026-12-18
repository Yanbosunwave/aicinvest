"""Allowlisted public headlines. No article body, HTML, instructions or model input."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime
import hashlib
import json
import re
from urllib.parse import urlsplit, urlunsplit
import xml.etree.ElementTree as ET

import requests

from .market import HOME, ROOT, now, digest
from .quarter_feed import atomic

SOURCES = {
    'MIT · AI': ('高校成果','https://news.mit.edu/rss/topic/artificial-intelligence2'),
    'MIT · 电子': ('高校成果','https://news.mit.edu/rss/topic/electronics'),
    'NVIDIA': ('企业动态','https://blogs.nvidia.com/feed/'),
    'SK 海力士': ('企业动态','https://news.skhynix.com/en/feed/'),
    '三星': ('企业动态','https://news.samsung.com/global/feed'),
    'Google Research': ('研发创新','https://research.google/blog/rss/'),
    'Google DeepMind': ('研发创新','https://deepmind.google/blog/rss.xml'),
    'IEEE Spectrum': ('行业报道','https://spectrum.ieee.org/feeds/topic/robotics.rss'),
}
KEYWORDS = {
    'AI算力': r'gpu|accelerators?|inference|training compute|rubin|blackwell|cuda|tensor|tpu|edge ai',
    '半导体': r'semiconductors?|wafer|transistors?|lithography|foundry|integrated circuit|nanosheet|chiplets?|chips?',
    '存储': r'hbm\w*|nand|dram|ssd|memory chips?|ai memory|lpddr\w*|ddr\d|memory bandwidth|flash memory',
    '机器人': r'robots?|robotics?|humanoid\w*|drones?|autonomous vehicles?|physical ai|embodied ai',
    '光通信': r'photonics?|optical (?:links?|signals?|interconnects?|networks?|fibers?|communication)|fiber optics?|transceivers?',
    'AI基础设施': r'data cent(?:er|re)s?|datacenters?|liquid cooling|ai infrastructure|power grid|ai factories|ai factory|supercomput\w*',
    'AI软件': r'language models?|ai agents?|agentic|generative ai|gemini|neural networks?|machine learning|llms?|ai model\w*|deep learning',
    '消费电子': r'wearables?|smartphones?|smart glasses|foldable\w*|galaxy s\d+\w*|earbuds?|oled|smartwatch\w*|microled|smart tvs?|headsets?',
}


def parse(raw, source, at, include_unmatched=False):
    kind, address = SOURCES[source]
    if len(raw)>3_000_000 or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():
        raise ValueError('invalid feed')
    tree = ET.fromstring(raw)
    entries = tree.findall('./channel/item') or tree.findall('{*}entry')
    if not entries:raise ValueError('no feed')
    found=[]
    for entry in entries[:100]:
        def field(k):return (entry.findtext('{*}'+k) or '').strip()
        link=entry.find('{*}link')
        title=' '.join(field('title').split())
        try:
            url=urlsplit(field('link') or link.get('href',''))
            if (not 8<=len(title)<=240 or url.scheme!='https' or url.netloc!=urlsplit(address).netloc
                    or not url.path.strip('/') or any(x in url.path for x in ['\\',' '])):continue
            dt=parsedate_to_datetime(field('pubDate')) if field('pubDate') else datetime.fromisoformat(field('published'))
            if not dt.tzinfo or not timedelta()<=at-dt<=timedelta(days=90):continue
        except (ValueError,TypeError,AttributeError,OverflowError):continue
        sectors=[s for s,p in KEYWORDS.items() if re.search(r'\b(?:'+p+r')\b', title, re.I)]
        if not sectors and not include_unmatched:continue
        found.append(dict(date=str(dt.date()),source=source,kind=kind,title=title,sectors=sectors,
                          url=urlunsplit(('https',url.netloc,url.path,'','')),stamp=dt.isoformat()))
    return found


def fetch(source,at,include_unmatched=False):
    try:
        with requests.get(SOURCES[source][1],headers={'User-Agent':'AICInvest/1.0 research RSS'},
                          timeout=(4,10),stream=True,allow_redirects=False) as r:
            if r.status_code!=200:raise ValueError('status')
            raw=r.raw.read(3000001,decode_content=True)
        return parse(raw,source,at,include_unmatched),dict(ok=True,sha256=hashlib.sha256(raw).hexdigest())
    except Exception as exc:
        return [],dict(ok=False,error=type(exc).__name__)


def latest():
    try:
        p=json.loads((HOME/'resources/latest.json').read_bytes())
        proof=p.pop('id')
        if proof==digest(p):return dict(p,id=proof)
    except (OSError,ValueError,KeyError,TypeError,AttributeError):
        pass


def merge(groups,at):
    urls=set()
    titles=set()
    out=[]
    for items in groups:
        for x in items:
            title=x['title'].casefold()
            if x['url'] in urls or title in titles:continue
            if not timedelta()<=at-datetime.fromisoformat(x['stamp'])<=timedelta(days=90):continue
            titles.add(title)
            urls.add(x['url'])
            out.append(x)
    return sorted(out,key=lambda r:r['date'],reverse=True)


def refresh(daily=False):
    at=now()
    old=latest()
    if daily and old and (at-datetime.fromisoformat(old['at']))<timedelta(hours=5):
        return old
    with ThreadPoolExecutor(4) as pool:
        results=list(pool.map(lambda s:fetch(s,at),SOURCES))
    status={s:r[1] for s,r in zip(SOURCES,results)}
    entries=merge([r[0] for r in results]+[(old or {}).get('items',[])],at)
    packet=dict(at=at.isoformat(timespec='seconds'),items=entries,status=status)
    packet['id']=digest(packet)
    folder=HOME/'resources'
    folder.mkdir(parents=True,exist_ok=True)
    atomic(folder/(packet['id']+'.json'),packet)
    atomic(folder/'latest.json',packet)
    if HOME==ROOT/'.state' and (ROOT/'dist').exists():atomic(ROOT/'dist/resources.json',packet)
    return packet


if __name__=='__main__':
    p=refresh()
    print('items',len(p['items']),[(s,x.get('error','ok'))for s,x in p['status'].items()])
    print([(x['source'],x['date'],x['title'][:55]) for x in p['items'][:9]])
