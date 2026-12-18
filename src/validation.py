"""Read-only rolling validation. Never promoted to a live rule or an order."""
from statistics import mean
from . import profiles,quarter
from .events import CAT


def replay(series):
    output={}
    for t,bars in series.items():
        if t not in CAT or t=='301398':continue
        market=CAT[t]['m']
        benchmark=dict(series.get(market,[]))
        if len(bars)<45 or any(d not in benchmark or p<=0 or benchmark[d]<=0 for d,p in bars):continue
        if [r[0] for r in bars]!=sorted(set(r[0] for r in bars)):continue
        moves=[]
        for i in range(20,len(bars)-2):
            # Decide at i close, observe i+1 close to i+2 close. No same-bar return.
            d,p=bars[i]
            old,x=bars[i-20]
            a,y=bars[i+1]
            b,z=bars[i+2]
            if p/x>benchmark[d]/benchmark[old]:
                moves.append((i,100*(z/y-benchmark[b]/benchmark[a])))
        split=int(.7*len(bars))
        def score(values):
            return dict(n=len(values),meanPP=mean(values) if values else None,
                        hit=mean(v>0 for v in values) if values else None)
        output[t]=dict(cutoff=bars[split][0],train=score([v for i,v in moves if i+2<split]),
                       test=score([v for i,v in moves if i>=split]))
    return output


def panel():
    history=(profiles.read_files() or {}).get('history') or {}
    if not history or history['id']!=(quarter.latest() or {}).get('id'):return {}
    return replay(history['series'])


if __name__=='__main__':
    result=panel()
    print('Historical observations',len(result),'with holdout signals',sum(bool(v['test']['n']) for v in result.values()))
    for t in ('300308','00981','NVDA'):print(t,result.get(t))
