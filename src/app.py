from .market import *
from .ledger import proposals,replay,attribution
from .agents import db,money,invoke,research,SKILLS,HOST,closing,configured
from .history import backtest
from fastapi import FastAPI,HTTPException,BackgroundTasks,Request
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware
from pydantic import BaseModel,Field
from typing import Literal
import secrets,time,threading,re
from . import paper,agents,events as ev,investment,credentials,model_settings,mandate
from .sessions import enrich

app=FastAPI(docs_url=None,redoc_url=None)
app.add_middleware(TrustedHostMiddleware,allowed_hosts=['localhost','127.0.0.1','testserver'])
nonce=secrets.token_urlsafe(32)
app.post('/api/models')(model_settings.settings)
app.post('/api/models/catalog/{name}')(model_settings.catalog)
@app.middleware('http')
async def guard(request:Request,call_next):
    if request.method!='GET' and (request.headers.get('x-desk')!=nonce or request.headers.get("sec-fetch-site","same-origin")!="same-origin"):
        return JSONResponse({"detail":"请刷新工作台"},403)
    response=await call_next(request)
    if request.url.path.startswith('/api/'):
        response.headers['Cache-Control']='no-store'
    response.headers['X-Frame-Options']='DENY'
    return response

def read(c,k,default=None):
    row=c.execute('select v from state where k=?',[k]).fetchone()
    return json.loads(row[0]) if row else default
def put(c,k,v):
    c.execute('insert or replace into state values(?,?)',(k,json.dumps(v,ensure_ascii=False,allow_nan=False)))
def log(c,a,d):
    c.execute('insert into events(stamp,action,detail) values(?,?,?)',(now().strftime('%m-%d %H:%M'),a,d))

def summarize(snap):
    rows=snap['rows']
    companies=research(snap)
    return dict(snap=snap,companies=companies,observation=mandate.coverage(snap,companies),backtest=backtest(rows),hash=freeze(snap))

def run(mode='live',slot='manual',trigger=None,refresh_only=False):
    assert mode=='live'
    key=now().date().isoformat()+slot
    owner=secrets.token_hex(8)
    with closing(db()) as c:
        ev.install(c)
        c.execute('BEGIN IMMEDIATE')
        if (slot not in ('manual','resume') and read(c,key)) or read(c,'lease',{}).get('until',0)>time.time():
            c.rollback()
            return
        put(c,'lease',dict(id=owner,until=time.time()+1200))
        log(c,'调度',key)
        c.commit()
        try:
            checkpoint=read(c,'checkpoint',{})
            revision=digest([p.read_text(encoding='utf8') for p in sorted((ROOT/'src').glob('*.py'))])
            if slot=='resume':
                last=read(c,'live')
                if not last or last['version']!=revision:raise ValueError('版本变化，请刷新行情')
                snap=last['snap']
                if digest(snap)!=last['hash'] or not 0<=(now()-datetime.fromisoformat(snap['at'])).total_seconds()<=1200:
                    raise ValueError('行情已过期，请刷新')
                log(c,'补审',last['hash'][:12])
            elif checkpoint.get('key')==key and checkpoint.get('rev')==revision and time.time()-checkpoint['time']<1200:
                snap=json.loads((HOME/(checkpoint['hash']+'.json')).read_text(encoding='utf8'))
                if digest(snap)!=checkpoint['hash']:raise ValueError('快照校验失败')
                log(c,'恢复','复用已核验行情')
            else:
                snap=scan(mode)
                if snap['mode']=='live' and snap['rows']:
                    enrich(snap)
                    from .quarter import context
                    quarter=context(datetime.fromisoformat(snap['at']))
                    if quarter:snap['quarter']=quarter
                    from .valuation import context as estimates
                    value=estimates(datetime.fromisoformat(snap['at']))
                    if value:snap['valuation']=value
                    investment.attach(c,snap,trigger)
                put(c,'checkpoint',dict(key=key,rev=revision,time=time.time(),hash=freeze(snap)))
            if not snap['rows']:
                put(c,'checkpoint',{})
                log(c,'失败','无行情，保留上次有效结果')
                return
            if snap.get('trigger') and (not trigger or trigger['expires']<=now().isoformat()):
                return dict(complete=False,note='事件已过期或缺独立授权')
            providers=[name for name in HOST if configured(name)]
            if not refresh_only and providers:
                out=summarize(snap)
                complete=bool(out['companies']) and all(len(co['voices'])==5 for co in out['companies'])
                state='complete' if complete else 'partial' if any(co['voices'] for co in out['companies']) else 'failed'
            else:
                out=dict(snap=snap,companies=[],observation=mandate.coverage(snap,[]),backtest=backtest(snap['rows']),hash=freeze(snap))
                state='quotes_only' if refresh_only else 'unconfigured'
            out.update(slot=slot,version=revision,research=dict(state=state,at=snap['at'],providers=providers))
            from .brief import write_brief
            c.execute('BEGIN IMMEDIATE')
            if read(c,'lease')['id']!=owner:
                c.rollback()
                return
            forward=read(c,'paper',paper.empty())
            result=investment.execute(c,forward,out,now(),slot=='resume')
            write_brief(out)
            freeze(out)
            if any(co['voices'] for co in out['companies']):
                put(c,'last_review',dict(at=snap['at'],hash=out['hash'],companies=out['companies'],observation=out['observation']))
            put(c,'live',out)
            put(c,key,out['hash'])
            put(c,'checkpoint',{})
            n=sum(len(co['voices']) for co in out['companies'])
            progress='仅行情更新' if state=='quotes_only' else '未配置模型，未发起审议' if state=='unconfigured' else f"模型回复 {n}/{len(out['companies'])*5}"
            log(c,'完成',f"{slot} · {len(snap['rows'])} 家 · {progress} · "+out['hash'][:12])
            c.commit()
            if slot=='20:30':
                from .bulletin import close_day
                close_day(c,now(),True)
            return result
        except Exception as e:
            c.rollback()
            log(c,'中断',type(e).__name__)
            raise
        finally:
            c.execute('BEGIN IMMEDIATE')
            if read(c,'lease')['id']==owner:put(c,'lease',{})
            c.commit()

def load_view(c,mode):
    if mode=='live':return read(c,'live')
    if not read(c,'demo'):
        put(c,'demo',summarize(scan('demo')))
    return read(c,'demo')

@app.get('/profiles.json')
def public_profiles():
    from .profiles import read_files
    return JSONResponse(read_files(),headers={'Cache-Control':'no-store'})

@app.get('/resources.json')
def research_resources():
    from .resources import latest
    return JSONResponse(latest(),headers={'Cache-Control':'no-store'})

@app.get('/valuation.json')
def valuation_view():
    from .valuation import latest
    return JSONResponse(latest(),headers={'Cache-Control':'no-store'})

@app.get('/quarter.json')
def quarter_view():
    from .quarter import latest
    return JSONResponse(latest(),headers={'Cache-Control':'no-store'})

@app.get('/api/desk')
def desk(mode:Literal['demo','live']='live'):
    with closing(db()) as c:
        data=load_view(c,mode)
        previous=read(c,'last_review') if mode=='live' else None
        if data and previous and data.get('research',{}).get('state') in ('quotes_only','unconfigured'):
            observation=previous.get('observation') or mandate.coverage(data['snap'],previous['companies'])
            data=dict(data,companies=previous['companies'],observation=observation,research=dict(data['research'],
                previousAt=previous['at'],previousHash=previous['hash']))
        forward=paper.public(read(c,'paper',paper.empty()),now())
        decisions=read(c,'decisions',{})
        events=[dict(r) for r in c.execute('select * from events order by id desc limit 16')]
        busy=read(c,'lease',{}).get('until',0)>time.time()
    from .research import CASES
    if data:
        for comp in data["companies"]:comp.setdefault("filing",CASES.get(comp["t"]))
    books=replay(decisions)
    for b in books.values():b.update(attribution(b))
    return dict(nonce=nonce,modelSettings=credentials.status(),data=data,canResume=True,previous=previous,paper=forward,health=agents.health(),events=events,busy=busy,topics=links(),sectors=SECTORS,
                names={t:r['n'] for t,r in ev.CAT.items()},spend=money(),skills=list(SKILLS),
                models=[k for k in HOST if os.getenv(k+'_API_KEY') and os.getenv('AIC_'+k+'_MODEL') and os.getenv('AIC_'+k+'_MAX_CNY_PER_M')],
                proposals=proposals(),decisions=decisions,books=books)

@app.post('/api/run')
def refresh(background_tasks:BackgroundTasks):
    background_tasks.add_task(run)
    return {'scheduled':True}

@app.post('/api/resume')
def resume(background_tasks:BackgroundTasks):
    with closing(db()) as c:
        last=read(c,'live')
        if last and last['snap'].get('trigger'):raise HTTPException(409,'事件研究需要独立授权，请勿手动重放')
        if not last or (now()-datetime.fromisoformat(last['snap']['at'])).total_seconds()>1200:
            raise HTTPException(409,'快照已超过 20 分钟，请先刷新行情')
        if last['version']!=digest([p.read_text(encoding='utf8') for p in sorted((ROOT/'src').glob('*.py'))]):
            raise HTTPException(409,'研究程序已更新，请先刷新行情')
        if read(c,'lease',{}).get('until',0)>time.time():raise HTTPException(409,'正在研究，请稍后再试')
    background_tasks.add_task(run,'live','resume')
    return {'scheduled':True}

class Approval(BaseModel):
    t:str
    status:Literal['批准','拒绝','修改','未回复']
    qty:int=Field(ge=0,le=10000000)
@app.post('/api/demo/approve')
def approve(d:Approval):
    with closing(db()) as c:
        c.execute("BEGIN IMMEDIATE")
        ds=read(c,'decisions',{})
        o=next((x for x in proposals() if x['t']==d.t),None)
        if not o or d.t in ds:raise HTTPException(409,'提案已结束或不存在')
        if d.status=='批准':d.qty=o['qty']
        if d.status in ('未回复','拒绝'):d.qty=0
        elif d.qty==0:raise HTTPException(422,'数量必须为正')
        ds[d.t]=d.model_dump()
        try:replay(ds)
        except ValueError as e:raise HTTPException(422,str(e))
        put(c,'decisions',ds)
        log(c,'合成演练',d.t+' '+d.status)
        c.commit()
    return ds

class PaperApproval(BaseModel):
    id:str=Field(min_length=64,max_length=64)
    action:Literal['批准','拒绝','修改']
    qty:int=Field(strict=True,ge=-10000000,le=10000000)

@app.post('/api/paper/approve')
def approve_paper(d:PaperApproval):
    with closing(db()) as c:
        c.execute('BEGIN IMMEDIATE')
        state=read(c,'paper',paper.empty())
        try:paper.decide(state,d.id,d.action,d.qty,now())
        except ValueError as exc:raise HTTPException(409,str(exc))
        put(c,'paper',state)
        log(c,'模拟审批',d.id[:12]+' '+d.action)
        c.commit()
    return {'ok':True}

@app.post('/api/check/{provider}')
def check_model(provider:Literal['OPENAI','MOONSHOT','DEEPSEEK']):
    return {'status':agents.probe_one(provider)}

class Question(BaseModel):
    mode:Literal['demo','live']
    q:str=Field(min_length=1,max_length=500)
@app.post('/api/ask')
def ask(question:Question):
    q=question.q
    if question.mode=='live' and any(word in q for word in ('三个月','3个月','三月表现','自由现金流')):
        from .quarter import answer,latest
        return dict(text=answer(q,latest()))
    with closing(db()) as c:
        data=load_view(c,question.mode)
        books=replay(read(c,'decisions',{}))
    if not data:return dict(text='没有可引用的实测快照。请先刷新行情。')
    snap=data['snap']
    ref=snap['at']+' · '+data['hash'][:10]
    rows=snap['rows']
    selected=[r for r in rows if (r['n']!=r['t'] and r['n'] in q) or r['s'] in q or
              re.search(r'(?<![A-Z0-9])'+re.escape(r['t'])+r'(?![A-Z0-9])',q.upper())]
    if question.mode=='demo' and any(w in q for w in ['压力','下跌','风险','账户','回撤']):
        return dict(text='合成演练，所有持仓同步下跌 20% 的损益假设（元）\n'+'\n'.join(f"{k}  {attribution(b)['stress']:,.2f}" for k,b in books.items()))
    evidence={'question':q,'at':ref,'quotes':[{k:r[k] for k in ('t','n','ch','s','p')} for r in (selected or rows)[:10]],
              'limits':'仅有行情，不含可确认的财务数据。'}
    if question.mode=='live':
        targets={r['t'] for r in selected}
        evidence['research']=[dict(ticker=c['t'],period=c['filing']['period'],filing=c['filing']['facts'],
            source=c['filing']['url'],current=c['filing'].get('current',False),result=c['decision'],
            open_question=c['check'],invalidate=c['stop'],
            reviews=[{'role':v['role'],'opinion':v['text'][:800]} for v in c['voices']])
            for c in data['companies'] if not targets or c['t'] in targets]
        evidence['limits']='仅限本轮证据。注明披露期，可能只提供部分意见。未签核不得视作交易建议。'
        if any(w in q for w in ['审议','决议','签核','为什么没','为何没']):
            roles=['行业研究员','公司分析师','反方审查员','投资委员会','独立风险审查']
            lines=[]
            for item in evidence['research']:
                missing=[x for x in roles if not any(v['role']==x for v in item['reviews'])]
                note='缺少'+'、'.join(missing)+'的有效意见' if missing else item['result']
                lines.append(item['ticker']+'　'+note+'。'+item['open_question'])
            return dict(text=ref+'\n'+('\n'.join(lines) or '这家公司本轮没有进入深研。'))
        result=invoke('OPENAI','daily-briefing',evidence,'CIO 研究助理')
        if result:return dict(text=result['text']+'\n'+ref)
    return dict(text='本地检索 · '+ref+'\n'+('匹配标的' if selected else '未匹配，列出雷达前五项')+'\n'+'\n'.join(f"{r['n']}  {r['t']}   {r['ch']:+.2f}%" for r in (selected or rows)[:5]))
@app.get('/api/operations')
def operations(day:str='',event:str='',ticker:str=''):
    from .organization import view
    with closing(db()) as c:
        ev.install(c)
        return view(c,now(),day,event,ticker)

@app.post('/api/authority/{mode}')
def authority(mode:Literal['enabled','paused','closed']):
    with closing(db()) as c:
        ev.install(c)
        return investment.switch(c,mode,now())

if (ROOT/'dist').exists():app.mount('/',StaticFiles(directory=ROOT/'dist',html=True))
