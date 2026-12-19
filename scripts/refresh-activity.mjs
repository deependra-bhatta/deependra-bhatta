import { execFileSync } from 'node:child_process'
import { mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'

const login = 'deependra-bhatta'
const query = `query($login: String!) {
  user(login: $login) {
    repositories(visibility: PUBLIC, ownerAffiliations: OWNER) { totalCount }
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionLevel } }
      }
    }
  }
}`
const raw = execFileSync('gh', ['api', 'graphql', '-f', `query=${query}`, '-f', `login=${login}`], { encoding: 'utf8' })
const { data: { user } } = JSON.parse(raw)
const calendar = user.contributionsCollection.contributionCalendar
const levels = ['NONE', 'FIRST_QUARTILE', 'SECOND_QUARTILE', 'THIRD_QUARTILE', 'FOURTH_QUARTILE']
const weeks = calendar.weeks.map(({ contributionDays }) => {
  const cells = contributionDays.map(day => {
    const row = new Date(day.date + 'T00:00:00Z').getUTCDay() + 1
    return `<span class="cell level-${levels.indexOf(day.contributionLevel)}" style="grid-row:${row}"></span>`
  })
  return `<div class="week">${cells.join('')}</div>`
}).join('')
const end = calendar.weeks.at(-1).contributionDays.at(-1).date
const date = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(end + 'T00:00:00Z'))

const tmp = mkdtempSync(join(tmpdir(), 'profile-activity-'))
const chrome = process.env.CHROME_PATH || 'google-chrome'
try {
  for (const theme of ['dark', 'light']) {
    const html = `<!doctype html><html lang="en"><meta charset="utf-8"><style>
    *{box-sizing:border-box}
    body{margin:0;font-family:"DejaVu Sans",sans-serif}
    main{width:1200px;height:336px;padding:33px 38px;border-radius:20px;background:var(--bg);color:var(--fg);border:1px solid var(--line)}
    .dark{--bg:#1c1814;--fg:#f5eee3;--muted:#c7baa9;--line:#44382e;--accent:#ffad7b;--cell:#2e271f;--low:#694332;--mid:#a95832;--high:#de7545;--max:#ffad7b}
    .light{--bg:#f3ede3;--fg:#221c17;--muted:#69584c;--line:#d3c5b4;--accent:#9e361a;--cell:#e4d8c8;--low:#e9a589;--mid:#d67751;--high:#b64f2b;--max:#863317}
    header,footer,.stats{display:flex;justify-content:space-between;align-items:center}
    h1{margin:0;font-size:29px}
    .date,.label,footer{font:16px "DejaVu Sans Mono",monospace;color:var(--muted)}
    .stats{justify-content:flex-start;gap:40px;margin:19px 0 20px}
    .stats strong{font-size:29px;color:var(--accent);margin-right:8px}
    .calendar{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px}
    .week{display:grid;grid-template-rows:repeat(7,14px);gap:4px}
    .cell{border-radius:3px;background:var(--cell)}
    .level-1{background:var(--low)}.level-2{background:var(--mid)}.level-3{background:var(--high)}.level-4{background:var(--max)}
    footer{margin-top:17px}
    .key{display:flex;align-items:center;gap:5px}.key .cell{width:13px;height:13px}
    </style><main class="${theme}">
      <header><h1>GitHub activity</h1><span class="date">Through ${date} UTC</span></header>
      <div class="stats">
        <span class="label"><strong>${calendar.totalContributions.toLocaleString('en')}</strong> contributions in the last year</span>
        <span class="label"><strong>${user.repositories.totalCount}</strong> public repositories</span>
      </div>
      <div class="calendar">${weeks}</div>
      <footer><span>One square per day</span><span class="key">Less ${levels.map((_, i) => `<i class="cell level-${i}"></i>`).join('')} More</span></footer>
    </main></html>`
    const page = join(tmp, theme + '.html')
    const output = join(tmp, theme + '.png')
    writeFileSync(page, html)
    execFileSync(chrome, ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
      '--default-background-color=00000000', '--window-size=1200,336',
      `--user-data-dir=${join(tmp, 'chrome-' + theme)}`, `--screenshot=${output}`, pathToFileURL(page).href],
    { timeout: 30000, stdio: 'ignore' })
    renameSync(output, resolve('assets', 'activity-' + theme + '.png'))
  }
} finally {
  rmSync(tmp, { force: true, recursive: true })
}
