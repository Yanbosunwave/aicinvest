"""In-process clock. A sleeping host catches up on the latest bulletin."""
import time
from .market import now
def clock():
    from .app import run
    while True:
        dt=now()
        stamp=dt.strftime('%H:%M')
        slots=['06:30','07:00','07:35','08:00','16:30','19:30','20:00','20:30']
        if stamp>=slots[0] and dt.weekday()<5:
            current=max(s for s in slots if s<=stamp)
            try:run('live',current)
            except Exception:pass
        time.sleep(120)
