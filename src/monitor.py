"""Public monitor. No API credentials required. Persistent per-source leases."""
import os,time,json,secrets
from contextlib import closing
from datetime import timedelta,datetime
from concurrent.futures import ThreadPoolExecutor,as_completed
from . import events as ev, adapters,workflow,paper
from .market import now,TZ
from .agents import db
from .sessions import calendar

FREQUENCY=dict(market=180,portfolio=180,announcement=600,news=900,overseas=900,policy=2700,closed=3600)


def interval(kind,name,at):
    if kind=='market':
        cal=calendar(name)
        local=at.astimezone(cal.tz)
        if not cal.is_open_on_minute(local.replace(second=0,microsecond=0)):kind='closed'
    try:return max(60,int(os.getenv('AIC_POLL_'+kind.upper(),FREQUENCY[kind])))
    except ValueError:return FREQUENCY[kind]


def acquire(c,at):
    c.execute('BEGIN IMMEDIATE')
    owner=secrets.token_hex(10)
    due=[]
    for name,kind in adapters.FEEDS.items():
        row=c.execute('select due from sources where name=?',[name]).fetchone()
        if row and row[0]>at.timestamp():continue
        try:freq=interval(kind,name,at)
        except Exception:freq=FREQUENCY['closed']
        c.execute('insert or ignore into sources values(?,?,NULL,NULL,0,0,0,NULL,NULL,NULL)',(name,kind))
        c.execute('update sources set due=?,frequency=?,owner=?,checked=? where name=?',
                  (at.timestamp()+300,freq,owner,at.isoformat(),name))
        due.append(name)
    ev.put(c,'heartbeat',at.isoformat())
    c.commit()
    return owner,due


def complete(c,name,owner,items,error,at):
    stamp=at.isoformat()
    c.execute('BEGIN IMMEDIATE')
    row=c.execute('select * from sources where name=? and owner=?',[name,owner]).fetchone()
    if not row:
        c.rollback()
        return
    freq=row['frequency']
    if error:
        failures=row['failures']+1
        delay=min(3600,max(freq,300)*2) if failures>=3 else 60*failures
        c.execute("update sources set error=?,failures=?,due=?,owner=NULL where name=?",
                  (error,failures,at.timestamp()+delay,name))
        ev.pulse(c,at,'failure',dict(source=name,error=error))
    else:
        if name=='双账本':
            risk=workflow.metrics(c,at)
            items=[]
            for k,v in risk['books'].items():
                if v['issues']:
                    items.append(dict(kind='risk',source=name,stamp=stamp,title=k+' '+'、'.join(v['issues']),
                        tickers=list(ev.read(c,'paper',paper.empty())['books'][k]['positions']),url='',risk=v))
            ev.pulse(c,at,'risk',dict(issues={k:v['issues'] for k,v in risk['books'].items()}))
        if name in adapters.INDEX:
            data=ev.read(c,'paper',paper.empty())
            held=set().union(*(b['positions'] for b in data['books'].values()))
            for event in adapters.alerts(c,items,held):ev.ingest(c,event,at)
            ev.pulse(c,at,'quotes',dict(m=name,t=[x['t'] for x in items if x['t'] in ev.CAT],
                     sessions=sorted({x['session'] for x in items}),latest=max(x['stamp'] for x in items)))
            if freq!=interval('market',name,at):freq=interval('market',name,at)
            # Avoid missing the opening when the previous poll was off-hours.
            try:
                cal=calendar(name)
                opening=cal.next_open(at.replace(second=0,microsecond=0))
                freq=min(freq,max(60,int((opening-at).total_seconds())+15))
            except (ValueError,TypeError):pass
        else:
            for event in items:ev.ingest(c,event,at)
        c.execute("""update sources set success=?,failures=0,error=NULL,count=?,due=?,owner=NULL
            where name=?""",(stamp,len(items),at.timestamp()+freq,name))
        ev.put(c,'last_success',stamp)
    c.commit()


def cycle(c):
    at=now()
    owner,due=acquire(c,at)
    with ThreadPoolExecutor(5) as pool:
        requests={pool.submit(adapters.fetch,name,at):name for name in due if name!='双账本'}
        for future in as_completed(requests):
            name=requests[future]
            try:complete(c,name,owner,future.result(),None,now())
            except Exception as exc:
                c.rollback()
                status=getattr(getattr(exc,'response',None),'status_code',None)
                complete(c,name,owner,[],type(exc).__name__+(' '+str(status) if status else ''),now())
    if '双账本' in due:
        try:complete(c,'双账本',owner,[],None,now())
        except Exception as exc:
            c.rollback()
            complete(c,'双账本',owner,[],type(exc).__name__,now())
    if ev.read(c,'indexed')!=str(at.date()):
        data=workflow.datasets()
        if any(data):
            c.execute('BEGIN IMMEDIATE')
            for t in ev.CAT:workflow.thesis(c,t,at,'',*data)
            from .validation import panel
            ev.put(c,'replay',panel())
            ev.put(c,'indexed',str(at.date()))
            c.commit()


def work(kind='public',once=False):
    with closing(db()) as c:
        ev.install(c)
        while True:
            try:
                if kind=='public':
                    cycle(c)
                    from .bulletin import close_day
                    close_day(c,now())
                elif kind=='local':workflow.drain(c)
                elif kind=='committee':workflow.committee(c)
                if once:return
            except Exception as exc:
                c.rollback()
                ev.pulse(c,now(),'failure',dict(source=kind,error=type(exc).__name__))
                if once:raise
            time.sleep(15 if kind=='public' else 8)
