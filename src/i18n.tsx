import React,{createContext,useContext,useEffect,useState} from 'react'
import catalog from './catalog.json'
import chains from './chains.json'
import highlights from './highlights.json'
import companiesEn from './locales/companies-en.json'
import chainsEn from './locales/chains-en.json'
import researchEn from './locales/research-en.json'
import operationsEn from './locales/operations-en.json'
import valuationEn from './locales/valuation-en.json'
import reviewsEn from './locales/reviews-en.json'
import runtimeEnMap from './locales/runtime-en.json'
import {runtimeEn} from './locales/runtime'

const contentEn:Record<string,string>={}
for(const row of catalog){
 const translated=(companiesEn as any)[row.t]
 if(translated)for(const key of ['n','angle','question'])contentEn[row[key]]=translated[key]
}
for(const row of chains){
 const translated=(chainsEn as any)[row.id]
 if(!translated)continue
 contentEn[row.title]=translated.title
 contentEn[row.summary]=translated.summary
 row.stages.forEach((x,i)=>contentEn[x]=translated.stages[i])
 row.nodes.forEach((x,i)=>{for(const key of ['name','desc','metric'])contentEn[x[key]]=translated.nodes[i][key]})
}
for(const row of highlights){
 const translated=(researchEn as any)[row.url]
 if(translated)for(const key of ['source','title','body','watch'])contentEn[row[key]]=translated[key]
}

export type Language='en'|'zh'
type I18n={lang:Language,setLang:(lang:Language)=>void,t:(text:string)=>string}
const Context=createContext<I18n>({lang:'en',setLang:()=>{},t:(text)=>text})
const en:Record<string,string>={
 ...contentEn,...operationsEn,...valuationEn,...reviewsEn,...runtimeEnMap,
 '越疆(一百)':'Dobot','Ciena科技':'Ciena','商汤-W':'SenseTime','地平线机器人-W':'Horizon Robotics','百度集团-W':'Baidu','阿里巴巴-W':'Alibaba Group','京东方Ａ':'BOE Technology A','高校成果':'Academic Research','研发创新':'R&D and Innovation','企业动态':'Company News','行业报道':'Industry News',
 '投资驾驶舱':'Investment Dashboard','科技雷达':'Tech Radar','行业研究':'Industry Research','公司档案':'Company Profiles',
 '投资委员会':'Investment Committee','风险管理':'Risk Management','模拟交易':'Paper Trading','投资复盘':'Investment Review',
 'Agent 管理':'Agent Operations','估值与盈利预测':'Valuation & Earnings','产业链图谱':'Industry Maps','信息资源库':'Research Library',
 '市场研究':'Market Research','决策与执行':'Decisions & Execution','系统':'System','估值研究':'Valuation Research',
 '智研资本':'AIC Invest','工作台导航':'Workspace navigation','模型配置':'Model setup','基金经理':'Fund Manager',
 'AI 生成研究 · 模拟投资':'AI Research · Paper Trading','合成演练':'Synthetic Mode','实测行情':'Live Market','合成行情':'Synthetic Market',
 '行情来源':'Market data','切换浅色':'Switch to light theme','切换深色':'Switch to dark theme','打印':'Print','问投资助理':'Ask Research Assistant',
 '正在读取本地数据库…':'Reading local database…','读取失败，请刷新重试':'Loading failed. Please refresh and try again.',
 '快照':'Snapshot','北京时间':'Beijing time','等待采集':'Awaiting collection','新版服务待重启':'Restart the service to load the latest version',
 '重启服务并刷新行情后可使用新版审议流程':'Restart the service and refresh market data to use the latest review workflow',
 '20 分钟内按需补审，按模型实际调用计费':'Complete missing reviews within 20 minutes. Model usage is billed by the provider.',
 '补齐审议':'Complete review','更新行情，使用已配置模型，可能产生费用':'Refresh market data and research with configured models. Charges may apply.',
 '刷新行情与投研':'Refresh Data & Research','正在研究…':'Researching…','研究任务已提交，工作台会自动更新。':'Research scheduled. The workspace will update automatically.',
 '决定已记录':'Decision recorded','免责声明':'Disclaimer',
 'AIC Invest 仅用于投资研究和纸面模拟，AI 生成内容可能存在错误，不构成证券投资咨询、收益承诺或真实交易指令。行情与财务数据可能延迟、缺失或待核；真实投资请独立判断，并通过持牌机构办理。':'AIC Invest is for investment research and paper trading only. AI-generated content may contain errors and is not investment advice, a return promise, or a live trading instruction. Market and financial data may be delayed, incomplete, or unverified. Make investment decisions independently and use a licensed institution for live trading.',
 '旧版工作台保留在此，模型配置和研究请使用':'The legacy workspace remains available here. Use the unified workspace for model setup and research:',
 '8766 统一工作台':'8766 unified workspace','暂无快照。点击刷新行情与投研，或切换合成行情查看功能。':'No snapshot yet. Refresh data and research, or switch to Synthetic Market to explore the workflow.',
 '证券':'Security','市场':'Market','产业':'Industry','价格 · 原币':'Price · Local Currency','涨跌幅':'Change','相对中位数':'vs. Median','层级':'Tier','行情日期':'Quote Date',
 '无匹配记录':'No matching records','家':'names','读取':'Read','条市场记录':'market records','全市场分母未知':'Universe size unknown','备用名单':'Fallback list',
 '搜索名称、代码、产业、池外':'Search name, ticker, industry, or extended pool','全部市场':'All markets','清除筛选':'Clear filters','项 · 名称匹配待复核，日期按交易所当地时间显示':'items · Name matches require review. Dates use exchange-local time.',
 '显示前 500 项，请筛选。':'Showing the first 500 items. Narrow the filters.','本轮行情 · 行业平均涨跌幅':'Current Snapshot · Average Change by Industry',
 '共同风险传导 · 待验证假设':'Shared Risk Transmission · Hypotheses to Verify','最近模型记录':'Latest Model Record','旧快照':'Previous snapshot',
 '，不作为本轮签核。':'; not valid for approval in the current round.','份回复':'responses','核心':'Core','卫星':'Satellite',
 '人民币净值':'NAV in RMB','现金':'Cash','回撤':'Drawdown','累计损益':'Cumulative P&L','元':'RMB','交易成本':'Transaction costs','股':'shares',
 '实测模拟 · 独立人民币账本，仅限纸面交易。按签核后下一次开盘撮合，缺价时不补造记录。':'Live-data paper trading · Separate RMB ledger. Orders execute at the next open after approval. Missing prices are never fabricated.',
 '合成演练 · 以下账户、订单及 32 期路径仅供功能验证，与实测行情分账。审批后从 T+1 模拟开盘重放。':'Synthetic mode · Accounts, orders, and the 32-period path are for functional testing only and separate from live-data records. Approved orders replay from the T+1 synthetic open.',
 'AI 自主':'AI Autonomous','人机协作':'Human-led','模拟买入':'Paper buy','待演练':'Pending rehearsal','确认演练数量':'Confirm rehearsal quantity','拒绝':'Decline','未回复':'No response',
 '本轮处理结果 · 包含不交易与阻断原因':'Current Results · Including No-trade and Blocked Decisions','当前没有新处理结果。上方审议轨迹保留历史意见，不代表已生成买卖提案。':'No new results. The review trail above contains historical opinions and does not imply a new order.',
 '双账户累计损益 · 人民币':'Cumulative P&L by Account · RMB','人机账户减 AI 账户':'Human-led account minus AI account','差额含仓位和成本变化，不能据此推断管理能力。':'The difference includes position and cost changes and does not establish manager skill.',
 '未回复失效':'Expired unanswered','次':'cases','主动拒绝':'Actively declined','尚未处理':'Pending','本月预算占用':'Monthly budget used','预算预警':'Budget warning',
 '已配置模型':'Configured models','无 · 本地检索模式':'None · Local retrieval','预算占用包含失败请求的预留，实际费用以平台账单为准。':'Budget use includes reservations for failed requests. Provider invoices govern actual charges.',
 '单次检测会调用所选模型。':'Each connectivity check calls the selected model.','检测':'Check','服务':'Provider','状态':'Status','调用':'Calls','预算占用（元）':'Budget used (RMB)',
 '401 请检查密钥　403 访问权限　404 接口或模型　429 额度或频率　400 参数兼容性':'401 Check key · 403 Access · 404 Endpoint or model · 429 Quota or rate limit · 400 Parameter compatibility',
 '当前终端仍运行旧版服务。重启后可查看诊断记录。':'This terminal is running an older service. Restart it to view diagnostics.','研究流程与 Skills':'Research Workflow & Skills','调度与审计':'Scheduling & Audit',
 '投资助理':'Research Assistant','只读查询':'Read-only query','合成测试':'Synthetic test','当前快照':'Current snapshot','本轮为何没有决议？':'Why is there no decision this round?',
 '压力测试':'Stress Test','查询公司代码或产业方向':'Ask about a ticker or industry','查询':'Ask','关闭':'Close',
 'A 股':'A-shares','港股':'Hong Kong','美股':'US Stocks','美元':'USD','人民币':'RMB','港元':'HKD',
 '行业研究员':'Industry Analyst','公司分析师':'Company Analyst','反方审查员':'Independent Skeptic','独立风险审查':'Independent Risk Review',
 '建议建仓':'Proposed Buy','建议加仓':'Proposed Add','建议清仓':'Proposed Exit','建议减仓':'Proposed Reduce','维持仓位':'Hold','继续观察':'Watch','回避':'Avoid','证据不足':'Insufficient Evidence','尚未形成决议':'No Decision',
 '待核':'Unverified','越限':'Breach','范围内':'Within Limit','强制复核':'Mandatory Review','预警':'Warning',
 '待开盘':'Awaiting Open','待审批':'Pending Approval','未授权失效':'Authorization Expired','已成交':'Filled','已启用':'Enabled','已暂停':'Paused','已关闭':'Closed',
 'AI 自主模拟':'AI Autonomous Paper','CIO 人工审批模拟':'CIO-approved Paper','买入':'Buy','卖出':'Sell','账户':'Account','时间':'Time','方向':'Direction','数量':'Quantity','原币成交价':'Execution Price','汇率':'FX Rate','成本（人民币）':'Cost (RMB)',
 '深研':'Full Review','基础池':'Core Pool','扩展池':'Extended Pool','观察池':'Watchlist','全部':'All','观察':'Watch','授权':'Authorized',
 '可考虑买入':'Buy Candidate','等待':'Wait','暂不买':'Do Not Buy','资料不足':'Insufficient Data','偏低':'Below Range','区间内':'Within Range','偏高':'Above Range','不适用':'Not Applicable',
 'AI算力':'AI Compute','半导体':'Semiconductors','存储':'Memory','机器人':'Robotics','光通信':'Optical Communications','AI基础设施':'AI Infrastructure','AI软件':'AI Software','消费电子':'Consumer Electronics',
 '三个月':'Three Months','近 20 日':'Last 20 Days','基准差 · 点':'Excess Return · pp','最大回撤':'Max Drawdown',
 '谨慎':'Conservative','基准':'Base','乐观':'Optimistic','批准':'Approved','修改':'Modified'
}
export function translateText(text:string,lang:Language){
 if(lang==='zh'||!text)return text
 const exact=(x:string)=>en[x]||x
 if(en[text])return en[text]
 if(en[text+'？'])return en[text+'？']
 if(text.startsWith('不交易 · ')){
  const body=text.slice(6),translated=exact(body)
  if(translated!==body)return 'No trade · '+translated
  const full=Object.entries(reviewsEn).find(([source])=>source.startsWith(body))
  if(full)return 'No trade · '+full[1]+' [Abridged controller record.]'
 }
 const clauses=text.split('；')
 if(clauses.length>1&&clauses.every(x=>en[x]))return clauses.map(x=>en[x]).join('; ')
 return runtimeEn(text,exact)
}
export function I18nProvider({children}:{children:React.ReactNode}){
 const [lang,setLang]=useState<Language>(()=>localStorage.getItem('aic-lang')==='zh'?'zh':'en')
 useEffect(()=>{document.documentElement.lang=lang==='zh'?'zh-CN':'en';localStorage.setItem('aic-lang',lang)},[lang])
 const t=(text:string)=>translateText(text,lang)
 return <Context.Provider value={{lang,setLang,t}}>{children}</Context.Provider>
}
export function useI18n(){return useContext(Context)}
