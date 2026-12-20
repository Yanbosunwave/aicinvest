# AIC Invest

**Yanbo Huang · EMF27E032 · Fudan University · AI Coding in Finance · Individual final project**

Repository: https://github.com/Yanbosunwave/aicinvest

AIC Invest is a local research and paper-trading workspace for technology companies listed in mainland China, Hong Kong, and the United States. It combines public market data, issuer disclosures, valuation, configurable model reviews, risk checks, and separate AI and CIO paper ledgers.

The workspace covers 147 tickers and 146 companies. Eight departments and 25 logical roles document the investment workflow, including moat, capital allocation, owner earnings, FCFF, ROIC, economic profit, and margin of safety. The system has no broker connection and does not place live trades.

## Language

The interface opens in English on first visit. Use **中 / EN** in the top bar to switch languages. The browser saves the choice locally.

Navigation, company profiles, industry maps, curated research, department rules, committee conclusions, valuation, risk, and paper-trading content are translated. Original filings, feed headlines, and historical model responses remain in marked original-text sections; historical model responses start collapsed.

## Run locally

Use Python 3.12 and Node.js 24 in Windows PowerShell:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
.\node_modules\.bin\vite.cmd build
.\.venv\Scripts\python.exe launch.py --monitor --port 8766
```

Open http://127.0.0.1:8766/. Select **Synthetic Market** for the offline demonstration. **Live Market** reads saved public-data snapshots; refreshing it requires network access and may use configured paid models.

Model research is optional. The public scheduler does not require API keys. Fixed-window paid research requires an explicit `--auto` start, and event-driven paid research has a separate permission boundary.

Detailed operating, recovery, and scheduling instructions:

- [Operations and Windows tasks](docs/notes/operations.md)
- [Investment universe and department mandate](docs/notes/mandate.md)
- [Launch compliance checklist](docs/notes/launch-compliance.md)
- [Verification and unresolved limits](docs/notes/acceptance.md)

## Models and local data

Configure OpenAI, DeepSeek, and Moonshot at http://127.0.0.1:8766/#models. Keys stay in the current process by default. Optional Windows DPAPI storage protects the local configuration for the current Windows user. Never put keys in chat, source files, command-line arguments, or Git.

The application reserves model usage against a CNY 500 monthly budget and warns at CNY 400. These are local estimates; provider invoices govern actual charges. OpenAI requires the configured HTTPS proxy. DeepSeek and Moonshot connect directly with environment proxies disabled.

Runtime databases, caches, model configuration, and private records stay under `.state/` and are excluded from Git. Stop the service before backing up this directory.

## Checks

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\node_modules\.bin\tsc.cmd --noEmit --target ES2022 --jsx react-jsx --module ESNext --moduleResolution bundler --skipLibCheck src/main.tsx
.\node_modules\.bin\vite.cmd build
```

With the application running, `node tests/browser.cjs` checks English defaults, Chinese switching, language persistence, core workflows, and responsive layouts. Browser tests require Edge and `playwright-core` under `.state/browser`. Additional scripts cover operations, valuation, profiles, industry maps, and model settings.

## Course deliverables

| Item | Location |
| --- | --- |
| Project overview and annotated workflow | [PDF](report/项目说明.pdf) · [HTML](report/项目说明.html) |
| Course requirements and acceptance guide | [Course guide](docs/notes/course.md) · [Development record](task.md) |
| Research outputs | [Research brief](report/研究简报.pdf) · [Three-month review](report/三个月观察-20261218.pdf) |
| Reproducible synthetic case | [CSV](output/tables/合成复盘.csv) · `python -m src.course_case` |

The submission archive is `EMF27E032-aic.zip`. It must include the complete, non-shallow `.git` history. Build it from a clean worktree with `python -m src.package`; the command checks the archive, Git objects, HEAD, references, and secret patterns. Reports, CSV files, and commit history can be reviewed offline. Public-data refreshes require network access.

## Project map

- `src/app.py`: local API and same-origin write token.
- `src/workflow.py`, `monitor.py`: scheduling, checkpoints, review state, and recovery.
- `src/agents.py`: model roles, prompts, and cost reservations.
- `src/market.py`, `feed.py`, `history.py`: market data and fallbacks.
- `src/research.py`, `valuation.py`: disclosures, forecasts, and valuation.
- `src/paper.py`, `ledger.py`: approvals, paper execution, and accounting.
- `src/main.tsx`: React workspace; `src/i18n.tsx`: interface language.
- `skills/`: 15 project procedures; `tests/`: Python and browser checks.
- `docs/notes/`: methods, evidence boundaries, operations, and acceptance.

## Updates

### 2026-12-20 · Bilingual workspace

- Added English as the first-visit default, an in-app Chinese/English switch, and local persistence.
- Translated navigation, forms, company and industry content, research analysis, department rules, investment conclusions, valuation, risk, trading records, and the legal disclaimer.
- Original evidence remains unchanged in marked source-text sections. Browser tests reject unexplained Chinese in English views across live and synthetic modes.
- Reworked this README around setup, deliverables, current limits, and release history.

### 2026-12-19 · Operations, full-universe review, and trading controls

- Consolidated model setup, monitoring, research, and paper trading on port 8766. Port 8765 was retired.
- Separated free public refreshes from paid research. A manual live-data research round returned 15/15 valid role responses; it produced no orders.
- Expanded observation to the full universe. Each round may select up to eight companies for five-role review; only 300308, 00981, and NVDA remain eligible for paper-trading proposals.
- Documented all eight departments and 25 roles. Added moat, owner earnings, capital allocation, NOPAT, invested capital, ROIC, economic profit, and margin-of-safety checks.
- Reworked dual-ledger risk display and separated AI autonomous paper trading, CIO-approved paper trading, and manual live investing. Buy/sell direction, approvals, next-open timing, and fills are visible.
- Added the launch compliance checklist and a persistent research/paper-trading disclaimer.
- Replaced the failing SEC submissions source for NVDA with the issuer's official SEC filing RSS feed. Earlier failures remain in the audit record.

### 2026-12-18 · Course archive and research coverage

- Added the course report, annotated workflow, offline synthetic case, and complete-history archive checks.
- Added company profiles for the full universe, three-month price and financial review, earnings forecasts, FCFF valuation, reverse valuation, and scenario analysis.
- Added eight industry maps, 48 selectable industry nodes, a research library, public subscriptions, and accessible price-chart inspection.
- Added the AI COO operating model, event monitoring, department records, persistent dual ledgers, approval controls, and deterministic recovery tests.

### 2026-12-17 · Initial reproducible baseline

- Established the A/HK/US technology universe, research snapshots, local SQLite state, and fallback data handling.
- Implemented the React workspace, synthetic dual-account replay, deterministic risk checks, DCF tools, model budget reservations, and recovery checkpoints.
- Recorded data-source failures and incomplete model verification instead of treating connectivity or synthetic results as investment evidence.

## Current limits

- Real model-driven fills and multi-day unattended operation remain unverified. Synthetic execution is not evidence of live performance.
- Public feeds may be delayed, incomplete, or unavailable. Fallbacks and unverified fields are labeled; missing values are not replaced with zeros.
- Full-market coverage, long-term performance, external financial-plugin authorization, and public-launch legal compliance remain open.
- Real purchases require independent verification and manual execution through the user's own licensed broker. Live fills do not synchronize into the paper ledgers automatically.

AIC Invest is for research and paper trading only. AI output may be wrong and is not investment advice, a return promise, or a live trading instruction.
