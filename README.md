# 智研资本 · AIC Invest

黄彦博　EMF27E032　复旦大学 AI Coding in Finance 个人期末项目
仓库 https://github.com/Yanbosunwave/aicinvest

基金经理每天要判断三地科技公司中，哪些变化需要调查，哪些证据足以支持调仓。工作台用公开行情缩小研究范围，用公司原始披露检验投资假设，再让基金经理在独立演练中比较 AI 提案与自己的选择。只供研究与模拟，未接入券商。

## 启动

在内层仓库根目录打开 Windows PowerShell。使用 Python 3.12 和 Node.js 24，先安装依赖再启动。本机如已完成构建，可直接执行最后一行。

~~~powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
.\node_modules\.bin\vite.cmd build
.\.venv\Scripts\python.exe launch.py
~~~

打开 http://127.0.0.1:8765 。首次运行无实测快照时，选择右上角「合成行情」即可离线浏览。点击「刷新三地行情」请求公开数据，失败时保留上次有效记录。Git 提交不含本机缓存或私密配置。查看 report/研究简报.html 可离线阅读实测结果。

## 演示路径

1. 雷达搜索 NVDA 或「池外」，检查日期和覆盖缺口。公司档案中的三条历史披露可追溯。
2. 模拟交易页分别批准、改量、拒绝或标记未回复。固定合成输入在 T+1 开盘撮合，以同一条 32 期合成价格路径比较账户。每张演练提案只能处理一次。若需重复演示，可先设置 $env:AIC_HOME 指向新的空目录后重启。
3. 复盘页比较两条损益曲线和逐股差额。风控页显示持仓同步下跌 20% 的损益。AI 助理可查股票，合成模式可问「组合下跌的压力」。
4. 查看 Agent 管理中的调用估算和调度日志。实测行情只出研究意见，目前未将其转换成真实时钟下的自动模拟订单。

## 本地密钥与成本

默认无需密钥。停止已启动的服务后，在自己电脑的交互终端运行 python launch.py --keys 。逐个隐藏输入 OpenAI、DeepSeek、Moonshot 的独立项目密钥，留空跳过。模型 ID 和每百万 Token 的最高人民币单价按当前账户填写，预留汇率和输出定价缓冲。先设置供应商用量控制。不要在聊天、源码、命令行参数或 Git 中填写密钥。

密钥仅在本次进程环境中使用，关闭后需重新输入。启动 --keys 不会立刻收费，随后刷新和提问可能调用配置的服务。每个模型收到相关行情、问题和已公开信息，审查模型还会收到研究结论。不要提交私人持仓或任何凭据。日志只记录角色、状态和估算金额。应用按预估最高单价控制每月 500 元运行预算，400 元预警。平台实际账单以服务商为准。

已配置环境时也可使用 PROVIDER_API_KEY、AIC_PROVIDER_MODEL、AIC_PROVIDER_MAX_CNY_PER_M，PROVIDER 取 OPENAI、DEEPSEEK 或 MOONSHOT。服务端接口要求兼容 Chat Completions。无密钥时仅本地检索。Kimi Code 的 Datasource 插件与 Moonshot API 权限独立。

## 调度和恢复

本机已注册 AICInvest-PublicQuotes。其他 Windows 电脑在北京时间、用户登录、已激活相应 Python 环境下运行 .\schedule.ps1 可注册八个工作日触发器。任务只用公开行情，清除进程中的三家 API Key。关机后由 Windows 尝试补跑最近时点，未登录时不能保证准时。可用 Get-ScheduledTaskInfo -TaskName AICInvest-PublicQuotes 查看状态。Disable-ScheduledTask -TaskName AICInvest-PublicQuotes 可暂停。

另一种方式是用 python launch.py --auto 让网页进程内的定时器运行，配合 --keys 时可能计费。不要同时启用两套调度。手工采集运行 python launch.py --run manual 。可查看 .state/briefs 下的简报。每日 08:00 和 20:30 是计划触发时刻，报告在采集结束后生成。

同一日程已完成时自动去重。正在工作时控制器保留 20 分钟租约。意外中断后，先确认没有旧采集进程，再用相同时点重跑。有效期内校验代码版本和快照哈希，变化或超期则重新采集。数据库和缓存位于 .state/，停止进程后整体备份，不上传。发生故障先看 Agent 管理和 docs/notes/checks.md。

## 架构和证据

~~~mermaid
flowchart TD
    C[CIO 选定市场与规则] --> O[调度器与 SQLite 检查点]
    O --> R[科技雷达与产业关系]
    R --> I[行业研究 / DeepSeek]
    R --> F[公司研究 / Moonshot]
    R --> B[价值反方 / OpenAI]
    I --> J[投委会汇总]
    F --> J
    B --> J
    J --> K[独立风控审查]
    K --> W[可查来源的研究意见]
    S[独立合成提案] --> G[Python 风控与模拟交易]
    C -->|批准或拒绝| G
    G --> A[AI 自主账本]
    G --> H[人机协作账本]
    A --> E[复盘与改进建议]
    H --> E
    E --> C
~~~

- task.md 固定授权、职责、工作清单和限制。skills/ 包含 15 个项目 SOP。src/agents.py 定义运行提示、模型分工与成本预占。未接入密钥时不伪造研究回复。
- src/market.py、feed.py、history.py、universe.py 处理行情和备用名单。相对变化为当日涨跌幅减同市场样本中位数，关注分为相对变化绝对值加最多 5 分的量比加分，量比缺失不加分。优先级仅用于排查。行业标签由种子表或名称匹配，需人工复核。
- src/research.py 保存三份有日期的披露和 DCF 工具，src/ledger.py 执行确定性模拟风控。演练成本假设为佣金 3、滑点 5、外币兑换 3、卖出另加 5 个基点，不代表实际交易所费率。
- src/app.py 提供本地 API。GET /api/desk 读快照，POST /api/run 刷新，POST /api/ask 只读问答，POST /api/demo/approve 仅修改演练。写请求使用同源令牌。src/main.tsx 为九页工作台。
- 运行 python -m pytest -q 验证。可选浏览器测试需要 Edge 和 npm.cmd install --prefix .state/browser playwright-core，启动应用后运行 node tests/browser.cjs。
- 具体实验、恢复与证据边界见 docs/notes/checks.md。报告以 humanize 进行中文金融文字校订。开发与写作使用 Codex 协助，金融假设、核验与最终决策由作者负责。

## 当前边界

未验证全市场覆盖、长期表现、三家付费模型在线协作及 Kimi Datasource / Alpha Vantage 授权。八行业共用研究流程，角色由提示及程序划分；首版没有 8 个持续在线的独立行业模型。尚未实现完整交易日历、自动经营数据更新、实测信号到双账本的自动成交，以及季度自动升版。合成演练不能代替上述验证。
