"""Local launcher. Credentials remain in memory for this process."""
import os, sys, getpass, webbrowser
from pathlib import Path
BASE=Path(__file__).resolve().parent
os.chdir(BASE)
sys.path.insert(0,str(BASE/'.state/deps'))
if __name__=='__main__':
    import uvicorn
    if '--scheduled' in sys.argv:
        from src.market import now
        from src.app import run
        for name in ['OPENAI','DEEPSEEK','MOONSHOT']:
            os.environ.pop(name+'_API_KEY',None)
        dt=now()
        times=['06:30','07:00','07:35','08:00','16:30','19:30','20:00','20:30']
        if dt.weekday()<5 and dt.strftime('%H:%M')>=times[0]:
            run('live',max(t for t in times if t<=dt.strftime('%H:%M')))
        sys.exit()
    if '--keys' in sys.argv:
        if not sys.stdin.isatty(): raise SystemExit("请在本机交互终端输入")
        for name in ['OPENAI','DEEPSEEK','MOONSHOT']:
            key=getpass.getpass(f"{name} API key (留空跳过，不回显): ").strip()
            if key:
                model=input('模型 ID (留空禁用): ').strip()
                if not model:continue
                rate=input('每百万 token 人民币最高单价（取输入/输出较高值，含汇率缓冲）: ').strip()
                if not rate or not 0<float(rate)<1000000:continue
                os.environ[name+'_API_KEY']=key
                os.environ['AIC_'+name+'_MODEL']=model
                os.environ['AIC_'+name+'_MAX_CNY_PER_M']=rate
    if '--run' in sys.argv:
        from src.app import run
        run('live',sys.argv[sys.argv.index('--run')+1])
    else:
        if "--auto" in sys.argv:
            import threading
            from src.schedule import clock
            threading.Thread(target=clock,daemon=True).start()
        uvicorn.run('src.app:app',host='127.0.0.1',port=8765,access_log=False)
