"""A keyed server may run two research windows; the OS task collects public quotes."""
import time
from .market import now

TIMES=['06:30','07:00','07:35','08:00','16:30','19:30','20:00','20:30']

def current_slot(dt,paid=False):
    if dt.weekday()>=5:return None
    stamp=dt.strftime('%H:%M')
    if paid:
        if '07:35'<=stamp<'08:00':return 'AI-0735'
        if '20:00'<=stamp<'20:30':return 'AI-2000'
        return None
    return max((t for t in TIMES if t<=stamp),default=None)

def clock():
    from .app import run
    from .agents import HOST,configured
    while True:
        slot=current_slot(now(),any(configured(k) for k in HOST))
        if slot:
            try:run('live',slot)
            except Exception as exc:print('调度中断',slot,type(exc).__name__,flush=True)
        time.sleep(120)
