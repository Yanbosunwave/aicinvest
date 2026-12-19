"""Key input is limited to the loopback desk. Never echo validation input."""
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from fastapi import HTTPException,Request
from starlette.concurrency import run_in_threadpool
from . import agents,credentials,events,setup_models


def check_local(request):
    if (not credentials.ENABLED or request.client.host not in ('127.0.0.1','::1') or
        request.headers.get('origin') not in ('http://127.0.0.1:8766','http://localhost:8766') or
        request.headers.get('origin')!='http://'+request.headers.get('host','') or
        request.headers.get('content-type','').split(';')[0]!='application/json'):
        raise HTTPException(403,'仅限本机 8766 工作台')


def save(payload):
    try:
        with closing(agents.db()) as c:
            if events.read(c,'lease',{}).get('until',0)>time.time():
                raise HTTPException(409,'请等待当前研究结束')
        if payload=={'forget':True}:
            credentials.forget()
            return {'ok':True}
        if not credentials.openai_proxy():raise HTTPException(409,'OpenAI 代理未配置，已阻止直连')
        if not isinstance(payload,dict) or type(payload.get('persist')) is not bool:raise ValueError()
        rows=payload['providers']
        credentials.validate(rows)
        def verify(name):
            ids,notice=setup_models.catalog(name,rows[name]['key'])
            if not ids:return name+' · '+notice
            if rows[name]['model'] not in ids:return name+' · 型号不在账户目录，请核对'
        with ThreadPoolExecutor(3) as pool:
            problems=[s for s in pool.map(verify,credentials.NAMES) if s]
        if problems:raise HTTPException(409,' / '.join(problems))
        credentials.install(rows,payload['persist'])
        return {'ok':True}
    except HTTPException:raise
    except Exception:raise HTTPException(400,'核对三家密钥、模型、单价及 Windows 保存选项') from None


async def settings(request:Request):
    check_local(request)
    try:
        if int(request.headers.get('content-length','0')) not in range(1,16385):raise ValueError()
        data=await request.json()
    except Exception:raise HTTPException(400,'配置格式无效') from None
    return await run_in_threadpool(save,data)


async def catalog(name:str,request:Request):
    check_local(request)
    if name not in credentials.NAMES:raise HTTPException(404)
    try:
        if int(request.headers.get('content-length','0')) not in range(1,4097):raise ValueError()
        key=(await request.json())['key']
        if not isinstance(key,str) or not key.isascii() or not key.isprintable() or len(key)<8:raise ValueError()
        ids,notice=await run_in_threadpool(setup_models.catalog,name,key)
        return {'ids':ids,'notice':notice}
    except Exception:raise HTTPException(400,'无法读取目录，请检查密钥') from None
