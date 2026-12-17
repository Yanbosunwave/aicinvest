"""Curated supplementary watchlist. Sector tags are working classifications."""
import requests,math
from datetime import datetime
from zoneinfo import ZoneInfo
CODES={
'A':['688041 688008 688047 688521 688385 688981','002371 603501 688126 688072 688099 688396 688012 688536 600584 002156 688120 688037','688525 301308 301398 688110 300223','002472 300607 688017 300024 002896 002747 603662','300502 300394 002281 300570 600487 600522 688313','601138 603019 000938 002837 300442 002815 002916 300476','688111 300033 600588 300418 300496','002241 002600 300433 000725 000100 002456'],
'HK':['','00522 00285','','02432','00763 02342','00909','09888 00020 09988 03888 06682 09660 00268','02382 02018 01478'],
'US':['AVGO MRVL INTC ARM QCOM','TSM ASML LRCX KLAC ON NXPI ADI TXN MCHP MPWR GFS TER CDNS SNPS OLED','WDC SNDK PSTG','SYM ROK ABB ISRG SERV','LITE CIEN AAOI FN','DELL SMCI HPE ANET ETN HUBB PWR','GOOGL AMZN META PLTR CRM ADBE NOW SNOW DDOG MDB ORCL APP','LOGI SONO HPQ']}
def supplementary():
    from .market import SECTORS,META,now
    codes={}
    for t,(m,name,idx) in META.items():
        prefix=('sh' if t.startswith('6') else 'sz') if m=='A' else m.lower()
        codes[prefix+t]=(m,t,idx)
    for m,groups in CODES.items():
        for idx,group in enumerate(groups):
            for t in group.split():
                if t in META: continue
                prefix=('sh' if t.startswith('6') else 'sz') if m=='A' else m.lower()
                codes[prefix+t]=(m,t,idx)
    rows=[]
    for i in range(0,len(codes),45):
        url='https://qt.gtimg.cn/q='+','.join(list(codes)[i:i+45])
        try:
            response=requests.get(url,timeout=9)
            response.raise_for_status()
            data=response.content.decode('gbk',errors='replace')
        except requests.RequestException:continue
        for line in data.splitlines():
            try:
                code,line=line.split('=',1)
                m,t,idx=codes[code.strip()[2:]]
                a=line.split('~')
                if a[2].split('.')[0]!=t:continue
                fmt={'A':'%Y%m%d%H%M%S','HK':'%Y/%m/%d %H:%M:%S','US':'%Y-%m-%d %H:%M:%S'}[m]
                ts=datetime.strptime(a[30],fmt).replace(tzinfo=ZoneInfo('America/New_York' if m=='US' else 'Asia/Shanghai'))
                p,ch=float(a[3]),float(a[32])
                if not (math.isfinite(p) and p>0 and math.isfinite(ch) and 0<=(now()-ts).days<=6): continue
                rows.append(dict(t=t,m=m,n=META[t][1] if t in META else a[1],s=SECTORS[idx],p=p,ch=ch,vol=None,src='腾讯行情 '+code[2:],tag='备选待复核',epoch=int(ts.timestamp())))
            except (KeyError,ValueError,IndexError):continue
    return rows,len(codes)
