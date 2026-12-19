"""Local launcher. Local credentials are session-only unless Windows persistence is selected."""
import os, sys, getpass, webbrowser
from pathlib import Path
BASE=Path(__file__).resolve().parent
os.chdir(BASE)
sys.path.insert(0,str(BASE/'.state/deps'))
if __name__=='__main__':
    import uvicorn
    if '--public-only' in sys.argv:
        if any(flag in sys.argv for flag in ('--keys','--event-research','--auto')):raise SystemExit('public only')
        for name in ['OPENAI','DEEPSEEK','MOONSHOT']:os.environ.pop(name+'_API_KEY',None)
    if '--paper-enable' in sys.argv:
        from src import investment,agents,events
        with agents.closing(agents.db()) as c:
            events.install(c)
            print(investment.switch(c,'enabled',agents.now())['mode'])
        sys.exit()
    if '--monitor-once' in sys.argv:
        from src.monitor import work
        work(once=True)
        work('local',once=True)
        sys.exit()
    if '--resources' in sys.argv:
        from src.resources import refresh
        news=refresh()
        print('Research headlines:',len(news['items']))
        sys.exit()
    if '--valuation' in sys.argv:
        from src.valuation import refresh
        refresh()
        sys.exit()
    if '--profiles' in sys.argv:
        from src.profiles import refresh
        packet=refresh()
        print('Company profiles:',len(packet['files']),'pending:',len(packet['gaps']))
        sys.exit()
    if '--scheduled' in sys.argv:
        from src.market import now
        from src.app import run
        for name in ['OPENAI','DEEPSEEK','MOONSHOT']:
            os.environ.pop(name+'_API_KEY',None)
        dt=now()
        times=['06:30','07:00','07:35','08:00','16:30','19:30','20:00','20:30']
        if dt.weekday()<5 and dt.strftime('%H:%M')>=times[0]:
            try:
                from src.resources import refresh as news
                news(daily=True)
            except Exception as exc:
                print('行业资讯未更新',type(exc).__name__)
            try:
                from src.quarter import daily
                daily()
            except Exception as exc:
                print('三个月数据更新未完成',type(exc).__name__)
            try:
                from src.profiles import daily as refresh_profiles
                from src.valuation import refresh as value
                refresh_profiles()
                value(daily=True)
            except Exception as exc:
                print('档案或估值更新未完成',type(exc).__name__)
            run('live',max(t for t in times if t<=dt.strftime('%H:%M')),refresh_only=True)
        sys.exit()
    port=int(sys.argv[sys.argv.index('--port')+1]) if '--port' in sys.argv else 8766
    if '--run' not in sys.argv and '--check' not in sys.argv:
        import socket
        with socket.socket() as test:
            try:test.bind(('127.0.0.1',port))
            except OSError:raise SystemExit(f'{port} 已被占用。请打开 http://127.0.0.1:{port}/ 使用现有服务')
    if port==8766 and not set(sys.argv).intersection({'--public-only','--check','--run','--keys'}):
        from src import credentials
        credentials.start('--auto' in sys.argv)
    if '--keys' in sys.argv:
        from src.setup_models import configure
        configure()
    if '--check' in sys.argv:
        from src.agents import probe_one,HOST
        for name in HOST:print(name,probe_one(name))
        sys.exit()
    if '--run' in sys.argv:
        from src.app import run
        run('live',sys.argv[sys.argv.index('--run')+1])
    else:
        if '--monitor' in sys.argv or '--event-research' in sys.argv:
            import threading
            from src.monitor import work
            kinds=['public','local'] if '--monitor' in sys.argv else []
            if '--event-research' in sys.argv:kinds.append('committee')
            for kind in kinds:threading.Thread(target=work,args=(kind,),daemon=True).start()
        if "--auto" in sys.argv:
            import threading
            from src.schedule import clock
            threading.Thread(target=clock,daemon=True).start()
        uvicorn.run('src.app:app',host='127.0.0.1',port=port,access_log=False)
