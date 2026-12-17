"""Interactive terminal only. No key or provider error payload is persisted."""
import getpass,os,sys,re,math
import httpx
from .agents import HOST,model_client

HINTS={
    400:'请求格式或参数不兼容',401:'鉴权失败，请核对密钥和平台',402:'请核对余额',
    403:'请核对地区或项目权限',404:'接口或模型不可用',429:'额度或速率受限'
}

def catalog(provider,key):
    try:
        with model_client(provider,catalog=True) as cli:
            res=cli.get(HOST[provider]+'/models',headers={'Authorization':'Bearer '+key})
        if res.status_code!=200:
            return [],f'HTTP {res.status_code} '+HINTS.get(res.status_code,'平台未返回目录')
        ids={m['id'] for m in res.json()['data'] if isinstance(m.get('id'),str)}
        exclude=r'audio|transcribe|realtime|embedding|tts|image|dall-e|whisper|moderation|codex|search|video|sora'
        chat=[v for v in ids if re.fullmatch(r'[a-zA-Z0-9._:/-]{1,120}',v) and key not in v
              and not re.search(exclude,v,re.I) and not v.startswith('sk-')]
        if provider=='OPENAI':
            chat=[v for v in chat if re.match(r'^(gpt-|o[1-9])',v)]
        chat.sort(key=lambda v:(bool(re.search(r'-\d{4}-\d\d-\d\d$',v)),v))
        return chat,('已读取目录，仍需测试对话权限' if chat else '未找到可识别的对话模型')
    except httpx.ConnectTimeout:return [],'连接超时，请检查系统代理或网络' if provider=='OPENAI' else '连接超时，请检查直连网络'
    except httpx.TimeoutException:return [],'已连接但平台响应超时'
    except httpx.TransportError:return [],'连接失败，请检查网络和证书'
    except (ValueError,TypeError,KeyError,AttributeError):return [],'目录格式异常'

def choose_model(ids,answer):
    answer=answer.strip()
    if not answer:return ''
    if answer.isdecimal():
        index=int(answer)-1
        if not 0<=index<len(ids):raise ValueError('序号超出范围')
        return ids[index]
    if not re.fullmatch(r'[a-zA-Z0-9._:/-]{1,120}',answer) or answer.startswith('sk-'):
        raise ValueError('请输入模型序号或准确 ID')
    if ids and answer not in ids:raise ValueError('请从列表选择')
    return answer

def configure():
    if not sys.stdin.isatty():raise SystemExit('请使用本机交互终端')
    print('密钥仅用于本次进程，平台将接收目录查询。回车跳过平台。')
    for name in HOST:
        key=getpass.getpass(name+' API Key（不回显）: ').strip()
        if not key:continue
        if not key.isascii() or any(c.isspace() for c in key):
            print('密钥格式异常，已跳过');continue
        ids,notice=catalog(name,key)
        print(name,notice)
        for i,model in enumerate(ids,1):print(f'{i:3}  {model}')
        while True:
            try:
                model=choose_model(ids,input('模型序号（留空跳过）: ' if ids else '准确模型 ID（留空跳过）: '))
                break
            except ValueError as e:print(e)
        if not model:continue
        while True:
            raw=input('每百万 Token 最高人民币单价（含输出和汇率缓冲，留空跳过）: ').strip()
            if not raw:break
            try:
                rate=float(raw)
                if not math.isfinite(rate) or not 0<rate<1000000:raise ValueError()
            except ValueError:
                print('请输入正数');continue
            os.environ[name+'_API_KEY']=key
            os.environ['AIC_'+name+'_MODEL']=model
            os.environ['AIC_'+name+'_MAX_CNY_PER_M']=raw
            break
