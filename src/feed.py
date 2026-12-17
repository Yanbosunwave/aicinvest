import httpx, concurrent.futures, time
import pandas as pd
from .market import *
FILTERS={'A':'m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23,m:0+t:81+s:2048','HK':'m:128+t:3,m:128+t:4,m:128+t:1,m:128+t:2','US':'m:105,m:106,m:107'}
def quotes(m):
    # Public snapshot; f124 is provider epoch, not retrieval time.
    fs=FILTERS[m]
    items=[]
    total=None
    with httpx.Client(timeout=10,headers={'User-Agent':'Mozilla/5.0','Referer':'https://quote.eastmoney.com/'}) as client:
        for page in range(1,201):
            try:
                r=client.get(f'https://push2.eastmoney.com/api/qt/clist/get?fs={fs}&pn={page}&pz=100&fltt=2&invt=2&fid=f12&po=1&fields=f2,f3,f10,f12,f14,f124')
                block=r.raise_for_status().json()['data']
                total=block['total']
                part=block['diff']
                part=list(part.values()) if isinstance(part,dict) else part
                if not part or (items and items[-len(part)]['f12']==part[0]['f12']): break
                items.extend(part)
                if len(items)>=total: break
                time.sleep(.15)
            except Exception:
                if items:break
                raise
    if not items:raise ValueError('no records')
    frame=pd.DataFrame(items).rename(columns={'f12':'代码','f14':'名称','f2':'最新价','f3':'涨跌幅','f10':'量比','f124':'epoch'})
    frame.attrs['total']=total
    return frame
if __name__=='__main__':
    snapshot=scan("live")
    print(snapshot['coverage'],freeze(snapshot))
    print([r for r in snapshot['rows'] if r['t'] in FOCUS])
