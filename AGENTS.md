## Agent skills

### Issue tracker

Issues and specs live as GitHub issues on christymanthara/finhack. See `docs/agents/issue-tracker.md`.

### Triage labels

Five canonical roles, label strings equal to the role names (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### UI

Every current and future issue that designs or changes a UI component uses [Hallmark](https://www.usehallmark.com/) (`nutlope/hallmark`). The spec is #27. Read the installed `SKILL.md` and follow it before layout, styling, or a new screen. `GLOSSARY.md` and `docs/adr/` still decide what the screen does. When you open a future issue that changes UI, link #27 and say the screen uses Hallmark.

This repo names Hallmark for that work, including screens that already exist. A new screen or component is a Hallmark build. A change to a screen that already exists is a redesign:

- Claude Code and Cursor: `/hallmark redesign <path>`
- Codex: `$hallmark redesign <path>`

Implementing an issue is a headless run. Infer material, audience, use, and tone from the issue and the glossary, state those inferences in one line, and do not stop to ask. Do not invent payments, balances, suppliers, or quotes.

If `hallmark/SKILL.md` is not already installed for the agent you are, install it. Do not ask which skill, agent, or scope. Accept every default.

Node.js 22 or later is required (`node -v`). The skills CLI documents 22.20 or later. If `node` is missing or the major version is below 22, install the current Node.js LTS and continue:

- Windows: `winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements`
- macOS: `brew install node`
- Debian or Ubuntu: `curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -` then `sudo apt-get install -y nodejs`

Install Hallmark for the agent you are. `-g` is every project, `--skill hallmark` is this skill only, `-y` accepts every prompt:

- Claude Code, lands in `~/.claude/skills/hallmark`, invoke with `/hallmark`: `npx skills add nutlope/hallmark --skill hallmark -g -a claude-code -y`
- Cursor, lands in `~/.cursor/skills/hallmark`, invoke with `/hallmark`: `npx skills add nutlope/hallmark --skill hallmark -g -a cursor -y`
- Codex, lands in `~/.agents/skills/hallmark`, invoke with `$hallmark`: `npx skills add nutlope/hallmark --skill hallmark -g -a codex -y`

If the install fails because the machine cannot make symlinks, run the same command again with `--copy`.

Then install the browser checker: `npm i -g puppeteer-core`. If Google Chrome is not installed, install it with the platform default and do not ask:

- Windows: `winget install -e --id Google.Chrome --accept-package-agreements --accept-source-agreements`
- macOS: `brew install --cask google-chrome`

If Chrome still cannot be installed, continue. Hallmark's static checks still run. If the skill does not start on its own, name it: use Hallmark.
