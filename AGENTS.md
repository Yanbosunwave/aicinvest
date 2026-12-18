<!-- newproj:student-scaffold -->
# Project: aicinvest

## Project structure

```text
./
├── AGENTS.md          # Project instructions
├── .gitignore         # Files excluded from Git
├── data/
│   ├── raw/           # Original inputs; keep unchanged
│   └── processed/     # Prepared data, if used by the project
├── docs/
│   ├── plans/         # Task plans and agreed decisions
│   └── notes/         # Definitions, sources, and working notes
├── src/               # Reusable scripts and notebooks
├── output/
│   ├── figures/       # Generated figures
│   └── tables/        # Generated table content
├── report/            # Report sources and documents
├── slides/            # Presentations and HTML briefings
├── tests/             # Code and reproducibility checks
├── temp/              # Intermediate and disposable work
├── .state/            # Runtime state
└── .logs/             # Execution logs
```

## Project conventions

- Confirm the task, scope, deliverables, and checks; clarify material uncertainty.
- Keep plans and notes in this project. Record source identifiers, dates, units,
  assumptions, and decisions where the work can be checked and reproduced.
- Keep raw inputs unchanged. Follow the agreed folder roles; if intermediate
  data belong in `temp/`, leave `data/processed/` unused.
- Separate sourced facts, calculations, forecasts, and analyst judgments.
  Preserve missing values and explain limitations explicitly.
- Keep scripts in `src/` and generated results in `output/`. Generate table and
  figure content separately from report captions, labels, and notes.
- Check calculations, run relevant tests, and inspect final outputs. Record
  which checks passed, failed, or were not performed, with supporting evidence.
- Review diffs before committing. Keep `.gitignore` current and document the
  inputs, dependencies, and commands needed to reproduce the work.
- Keep these instructions concise. Turn recurring project errors into specific,
  actionable rules rather than accumulating conversation history.

## DON'Ts

- Do not overwrite raw inputs, existing work, or unrelated user changes.
- Do not invent data, sources, citations, tool results, or successful checks.
- Do not treat missing values as zero or silently change definitions, units,
  periods, sources, or the agreed task scope.
- Do not commit credentials, secrets, private data, or temporary artifacts.
- Do not force-push shared branches or rewrite others' commits without explicit
  authorization.
- Do not install dependencies or change global settings, skills, or plugins
  unless the task requires it and the user has authorized the change.
- Do not claim completion while known failures or unperformed checks remain
  undisclosed. Report the limitation and the next action needed.

## Continuous operation

- Preserve the existing public task, state database, cost reservations and frozen evidence. Test controller changes against an isolated database and mocked transports.
- Keep public monitoring independent of model authorization. Never infer permission for event billing from --auto or the simulation switch.
- Check the authority epoch both at proposal and fill. Never migrate a legacy AI order into an authorized state or treat a CIO decision as an AI instruction.
- Report offline tests, historical holdouts, public connectivity and paid integration separately. Confirm a full, non-shallow Git history in the offline course archive.
