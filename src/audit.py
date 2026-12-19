"""Call journal. Inserted in the same IMMEDIATE transaction as spend."""
import json, os, math
from contextvars import ContextVar
from .market import now, digest

scope=ContextVar('scope',default={})
department={'行业研究员':'02','公司分析师':'03','反方审查员':'05','投资委员会':'05','独立风险审查':'07'}
ACTIONS={'BUY','ADD','REDUCE','SELL','HOLD','WATCH','AVOID','DEFER'}


def install(c):
    c.execute("""CREATE TABLE IF NOT EXISTS calls(uid INTEGER PRIMARY KEY, stamp, department,
        model, event, level, identity, attempt, evidence, result)""")
    c.execute('CREATE INDEX IF NOT EXISTS by_request ON calls(identity)')


def limit(name,default):
    try:
        v=float(os.getenv('AIC_'+name,default))
        return v if math.isfinite(v) and v>=0 else 0
    except ValueError:return 0


def reserve(c,role,provider,model,ceiling,data,month):
    ctx=scope.get()
    stamp=now().isoformat()
    event=ctx.get('event','')
    level=ctx.get('level',0)
    identity=ctx.get('identity','')
    if identity:
        last=c.execute('select status,attempt from calls join spend on uid=spend.rowid where identity=? order by uid desc limit 1',[identity]).fetchone()
        if last and (last[0] not in ('连接超时','截断','HTTP 429','无完整正文','响应格式异常') or last[1]>=2):return
    def used(test,arg):
        return c.execute('select coalesce(sum(estimate),0) from calls join spend on uid=spend.rowid where '+test,[arg]).fetchone()[0]
    daily=limit('DAY_CNY',25)
    if level<4:daily-=limit('RESERVE_CNY',5)
    if used('substr(stamp,1,10)=?',stamp[:10])+ceiling>daily:return
    if event:
        if used('event=?',event)+ceiling>limit('EVENT_CNY',4):return
        if used("event!='' and substr(stamp,1,10)=?",stamp[:10])+ceiling>limit('EVENT_DAY_CNY',10):return
    uid=c.execute('insert into spend values(?,?,?,?,?,?)',(month,role,provider,ceiling,0,'reserved')).lastrowid
    c.execute('insert into calls values(?,?,?,?,?,?,?,?,?,?)',(uid,stamp,department.get(role,'COO'),model,event,level,
        identity,1+last[1] if identity and last else 1,digest(data),None))
    return uid


def valid(skill,output,data):
    if skill not in ('risk-control','investment-debate'):
        return skill not in ('industry-research','company-research','value-investing') or (
            len(output.strip())>=35 and data['stock']['t'] in output and data['asOf'][:10] in output)
    v=json.loads(output)
    if not isinstance(v,dict) or v.get('ticker')!=data['stock'] or not isinstance(v.get('reason'),str) or not v['reason'].strip():return False
    if skill=='risk-control':return type(v.get('approved')) is bool
    if data.get('scope')=='observation' and (v.get('action') not in ('WATCH','AVOID','DEFER') or v.get('lots')!=0):return False
    return (v.get('action') in ACTIONS and type(v.get('lots')) is int and v.get('sleeve') in ('核心','卫星')
            and all(isinstance(v.get(k),str) and v[k].strip() for k in ('horizon','risk','invalidate','watch')))
