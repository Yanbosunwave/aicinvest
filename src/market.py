"""Market evidence. Demo observations never enter the live book."""
import hashlib, json, os, statistics, math
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from concurrent.futures import ThreadPoolExecutor

ROOT = Path(__file__).resolve().parents[1]
HOME = Path(os.getenv("AIC_HOME", ROOT / ".state"))
HOME.mkdir(exist_ok=True, parents=True)
TZ = ZoneInfo("Asia/Shanghai")
SECTORS = "AI算力 半导体 存储 机器人 光通信 AI基础设施 AI软件 消费电子".split()
# Curated classification seeds. Inferred relations require primary evidence.
SEEDS = """A 300308 中际旭创 4
HK 00981 中芯国际 1
US NVDA 英伟达 0
A 688256 寒武纪 0
A 603986 兆易创新 2
A 300124 汇川技术 3
A 000977 浪潮信息 5
A 002230 科大讯飞 6
A 002475 立讯精密 7
A 688012 中微公司 1
HK 09880 优必选 3
HK 01810 小米集团 7
HK 00700 腾讯控股 6
HK 01347 华虹半导体 1
HK 00992 联想集团 5
US AMD 超微半导体 0
US MU 美光 2
US AMAT 应用材料 1
US COHR 相干公司 4
US VRT 维谛技术 5
US MSFT 微软 6
US AAPL 苹果 7
US ISRG 直觉外科 3
US STX 希捷 2"""
META = {t:(m,n,int(s)) for m,t,n,s in (l.split() for l in SEEDS.splitlines())}
FOCUS = list(META)[:3]
RULES = ['算力|GPU|人工智能芯片','半导体|芯片|集成电路|晶圆|semiconductor','存储|memory','机器人|robotic','光模块|光通信|光电|photonics','服务器|液冷|数据中心|data center','人工智能|智能软件|机器学习|artificial intelligence','消费电子|智能手机|智能眼镜']
PROVIDERS = dict(A="stock_zh_a_spot_em", HK="stock_hk_spot_em", US="stock_us_spot_em")

def now():
    return datetime.now(TZ)

def digest(x):
    return hashlib.sha256(json.dumps(x,ensure_ascii=False,sort_keys=True,allow_nan=False).encode()).hexdigest()

def freeze(obj):
    path = HOME / (digest(obj)+".json")
    if not path.exists():
        tmp = path.with_suffix(f".{os.getpid()}.tmp")
        tmp.write_text(json.dumps(obj,ensure_ascii=False),encoding="utf8")
        tmp.replace(path)
    return path.stem

def demo():
    moves=[4.26,-1.85,2.37,3.11,-2.16,.32,1.02,-.73,2.10,1.08,3.51,-2.28,1.17,.44,1.52,-.45,5.72,-.81,2.41,1.38,.17,-1.24,.72,1.26]
    return [dict(t=t,m=m,n=n,s=SECTORS[s],p=[120,48,154][i] if i<3 else 20+i*3,
                 ch=moves[i],vol=1.3+i%5,src="合成样本",tag="人工分类")
            for i,(t,(m,n,s)) in enumerate(META.items())]

def batch(m):
    import re
    try:
        from .feed import quotes
        table=quotes(m)
        result={}
        for row in table.to_dict('records'):
            code=str(row['代码']).split('.')[-1].strip()
            if m!='US': code=code.zfill(6 if m=='A' else 5)
            name=str(row['名称'])
            if code in META and META[code][0]==m:
                sector=META[code][2]
                tag="人工分类"
            else:
                if re.search(r'ETF|ETN|权证|牛证|熊证|杠杆|指数|基金|\bFund\b',name,re.I): continue
                sector=next((i for i,k in enumerate(RULES) if re.search(k,name,re.I)),None)
                if sector is None: continue
                tag="名称匹配待核实"
            try:
                price=float(row["最新价"])
                change=float(row["涨跌幅"])
                if price<=0 or not all(map(math.isfinite,[price,change])): continue
            except (ValueError,TypeError,KeyError): continue
            vol=row.get("量比")
            result[code]=dict(t=code,m=m,n=name,s=SECTORS[sector],p=price,ch=change,
                vol=float(vol) if isinstance(vol,(float,int)) and math.isfinite(vol) else None,
                src="东方财富 push2",tag=tag,epoch=row.get("epoch"))
        return list(result.values()),dict(m=m,total=table.attrs["total"],read=len(table),hits=len(result),error='' if result else '没有可核实行情')
    except Exception as exc:
        return [],dict(m=m,total=None,hits=0,error=type(exc).__name__)

def combine(history,quotes):
    # Keep the most recent price. Older bars are historical evidence only.
    instruments={(r['m'],r['t']):r for r in history}
    for r in quotes:
        key=r['m'],r['t']
        prev=instruments.get(key)
        if prev and prev.get('epoch',0)>=r.get('epoch',0):continue
        item=r.copy()
        if prev and prev.get('series'):
            item.update(series=prev['series'],seriesSource=prev['src'])
        instruments[key]=item
    return list(instruments.values())

def current_rows(rows,coverage,at):
    from .sessions import fresh,session_date
    ids=dict(zip(PROVIDERS,FOCUS))
    accepted=[]
    for r in rows:
        if r['t']=='301398':continue  # Company filing contradicts storage tag
        ticker=ids[r['m']]
        try:
            if fresh(ticker,r['epoch'],at):
                r['session']=session_date(ticker,r['epoch'])
                accepted.append(r)
        except (KeyError,ValueError,TypeError,OverflowError,IndexError,OSError):
            continue
    for c in coverage:
        valid=sum(r['m']==c['m'] for r in accepted)
        c.update(excluded=c['hits']-valid,hits=valid)
    return accepted

def scan(mode):
    if mode=="demo":
        rows=demo()
        coverage=[dict(m=m,total=None,hits=sum(r["m"]==m for r in rows),error="合成测试") for m in PROVIDERS]
    else:
        with ThreadPoolExecutor(3) as pool: results=list(pool.map(batch,PROVIDERS))
        rows=[r for rs,_ in results for r in rs]
        coverage=[c for _,c in results]
        from .universe import supplementary
        extras,_=supplementary()
        rows=combine(rows,extras)
        if any(c["hits"]==0 for c in coverage):
            from .history import sample
            backup=sample()
            for c in coverage:
                if not c["hits"]:
                    found=[r for r in backup if r["m"]==c["m"]]
                    rows=combine(rows,found)
                    c["error"]+=' · 备用名单'
        for c in coverage:c['hits']=sum(r['m']==c['m'] for r in rows)
    if mode=='live':
        rows=current_rows(rows,coverage,now())
    medians={m:statistics.median(a['ch'] for a in rows if a['m']==m) for m in {r['m'] for r in rows}}
    for r in rows:
        median=medians[r['m']]
        r["relative"]=round(r["ch"]-median,2)
        r["attention"]=round(abs(r["relative"])+min(5,r["vol"] or 0),2)
    rows.sort(key=lambda r:-r["attention"])
    for i,r in enumerate(rows):
        r["pool"]="授权" if r["t"] in FOCUS else "观察"
    return {"rows":rows,"coverage":coverage,"mode":mode,"at":now().isoformat(timespec="seconds")}

def links():
    import networkx as nx
    g=nx.DiGraph()
    for topic,idx in [('云厂商资本开支',[0,2,4,5]),('先进制程',[0,1,7]),('端侧推理',[0,3,6,7])]:
        for i in idx:g.add_edge(topic,SECTORS[i])
    for t,(_,_,i) in META.items():g.add_edge(SECTORS[i],t)
    return {a:sorted(set(nx.descendants(g,a))&set(META)) for a in g if g.in_degree(a)==0}
