"""Local desk credentials. No secrets in API responses, SQLite or logs."""
import ctypes
import json
import math
import os
import re
import threading
from ctypes import wintypes
from urllib.request import getproxies
from urllib.parse import urlsplit

from . import market

LOCK=threading.RLock()
ENABLED=False
AUTO=False
RESTORE_ERROR=False
NAMES=('OPENAI','DEEPSEEK','MOONSHOT')


def openai_proxy():
    routes=getproxies()
    value=os.getenv('AIC_OPENAI_PROXY') or routes.get('https') or routes.get('all')
    if not value:return None
    try:
        url=urlsplit(value)
        if url.scheme not in ('http','https') or not url.hostname or not url.port:return None
        if url.path not in ('','/') or url.query or url.fragment:return None
    except ValueError:return None
    return value


class Blob(ctypes.Structure):
    _fields_=[('size',wintypes.DWORD),('data',ctypes.c_void_p)]


def crypt(data,decrypt=False):
    if os.name!='nt':raise OSError('Windows only')
    src=ctypes.create_string_buffer(data)
    inp=Blob(len(data),ctypes.addressof(src))
    out=Blob()
    fn=ctypes.windll.crypt32.CryptUnprotectData if decrypt else ctypes.windll.crypt32.CryptProtectData
    # Current user only, no machine-wide flag, no interactive prompts.
    if not fn(ctypes.byref(inp),None,None,None,None,1,ctypes.byref(out)):raise OSError('DPAPI')
    try:return ctypes.string_at(out.data,out.size)
    finally:
        ctypes.memset(out.data,0,out.size)
        ctypes.windll.kernel32.LocalFree(ctypes.c_void_p(out.data))


def path():
    return market.HOME/'models.dpapi'


def validate(records):
    if not isinstance(records,dict) or set(records)!=set(NAMES):raise ValueError()
    for name in NAMES:
        row=records[name]
        if not isinstance(row,dict) or set(row)!={'key','model','rate'}:raise ValueError()
        k,m,r=row['key'],row['model'],row['rate']
        if not isinstance(k,str) or not re.fullmatch(r'[!-~]{8,2048}',k):raise ValueError()
        if not isinstance(m,str) or not re.fullmatch(r'[\w./:-]{1,120}',m,re.ASCII) or m.startswith('sk-'):raise ValueError()
        if any(other['key'] in m for other in records.values()):raise ValueError()
        if not isinstance(r,(int,float)) or not math.isfinite(r) or not 0<r<1000000:raise ValueError()


def install(records,persist=False,restore=False):
    global RESTORE_ERROR
    validate(records)
    with LOCK:
        if not restore:
            if persist:
                temp=path().with_suffix('.dpapi.tmp')
                temp.write_bytes(crypt(json.dumps(records).encode()))
                temp.replace(path())
            elif path().exists():
                raise ValueError('clear saved credentials first')
        for name,row in records.items():
            os.environ[name+'_API_KEY']=row['key']
            os.environ['AIC_'+name+'_MODEL']=row['model']
            os.environ['AIC_'+name+'_MAX_CNY_PER_M']=str(row['rate'])
        RESTORE_ERROR=False


def forget():
    global RESTORE_ERROR
    with LOCK:
        path().unlink(missing_ok=True)
        for name in NAMES:
            os.environ.pop(name+'_API_KEY',None)
            os.environ.pop('AIC_'+name+'_MODEL',None)
            os.environ.pop('AIC_'+name+'_MAX_CNY_PER_M',None)
        RESTORE_ERROR=False


def start(auto=False):
    global ENABLED,RESTORE_ERROR,AUTO
    AUTO=auto
    ENABLED=True
    if path().is_file():
        try:install(json.loads(crypt(path().read_bytes(),True)),restore=True)
        except Exception:RESTORE_ERROR=True


def status():
    return dict(enabled=ENABLED,proxy=bool(openai_proxy()),saved=ENABLED and path().is_file(),
        error=RESTORE_ERROR,auto=AUTO)
