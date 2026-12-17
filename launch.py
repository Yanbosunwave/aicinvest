"""Local launcher. Credentials remain in memory for this process."""
import os, sys, getpass, webbrowser
from pathlib import Path
BASE=Path(__file__).resolve().parent
os.chdir(BASE)
sys.path.insert(0,str(BASE/'.state/deps'))
if __name__=='__main__':
    import uvicorn
    if '--keys' in sys.argv:
        if not sys.stdin.isatty(): raise SystemExit("请在本机交互终端输入")
        for name in ['OPENAI','DEEPSEEK','MOONSHOT']:
            key=getpass.getpass(f"{name} API key (留空跳过，不回显): ").strip()
            if key: os.environ[name+'_API_KEY']=key
    if '--run' in sys.argv:
        from src.app import run
        run('live',sys.argv[sys.argv.index('--run')+1])
    else:
        if "--auto" in sys.argv:
            import threading
            from src.schedule import clock
            threading.Thread(target=clock,daemon=True).start()
        uvicorn.run('src.app:app',host='127.0.0.1',port=8765,access_log=False)
