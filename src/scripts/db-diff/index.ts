/**
 * Diffs the database across `pnpm migrate` to catch migrations that touch existing data.
 *
 *   pnpm db:diff before <dir>               snapshot, if any migrations are pending
 *   pnpm db:diff after <dir>                snapshot again, diff, write report.md / report.json
 *   pnpm db:diff expect <dir> [migration]   write the migration's expected changes from report.json
 *
 * Warn-only: it never fails the job. See docs/migration-safety.md.
 */
import { createClient } from '@libsql/client'
import 'dotenv/config'
import fs from 'fs'
import path from 'path'
import { diffSnapshots } from './diffSnapshots'
import { EXPECTATIONS_DIR, expectationsFor, loadExpectations } from './expectations'
import { findingsFor, formatReport, prComment, type PrCommentContent } from './formatReport'
import { findPendingMigrations, takeSnapshot, toSnapshotError } from './snapshot'
import { isDbDiffReport, isDbSnapshot, type DbDiffReport } from './types'

const MIGRATION_DIR = path.resolve(process.cwd(), 'src/migrations')

const inCI = process.env.GITHUB_ACTIONS === 'true'

/** CI output on this public repo is world-readable, so row ids, table sizes and error text stay local. */
const detailed = !inCI

function connect() {
  const url = process.env.DATABASE_URI
  if (!url) throw new Error('DATABASE_URI is not set')
  // bigint keeps integers above 2^53 from throwing.
  return createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN, intMode: 'bigint' })
}

// Percent-encodes the characters GitHub workflow commands treat specially.
const escapeCommand = (text: string) =>
  text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')

/** Read by the workflow, which posts it on the merged PRs that add a migration. Only written in CI, and only when there's something to look at. */
const PR_COMMENT_FILE = 'pr-comment.md'

function writePrComment(dir: string, content: PrCommentContent) {
  const { GITHUB_SERVER_URL, GITHUB_REPOSITORY, GITHUB_RUN_ID } = process.env
  if (!inCI || !GITHUB_SERVER_URL || !GITHUB_REPOSITORY || !GITHUB_RUN_ID) return
  const repo = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}`
  const links = {
    runUrl: `${repo}/actions/runs/${GITHUB_RUN_ID}`,
    docsUrl: `${repo}/blob/main/docs/migration-safety.md#debugging-a-ci-warning`,
  }
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, PR_COMMENT_FILE), prComment(content, links))
}

/** In CI, a workflow command that GitHub shows as an annotation on the run; locally, plain text. */
const warn = (message: string) =>
  console.log(
    inCI ? `::warning title=Database diff::${escapeCommand(message)}` : `Warning: ${message}`,
  )

async function timed<T>(label: string, run: () => Promise<T>): Promise<T> {
  const start = Date.now()
  const result = await run()
  console.log(`${label} in ${((Date.now() - start) / 1000).toFixed(1)}s`)
  return result
}

async function before(dir: string) {
  fs.mkdirSync(dir, { recursive: true })
  for (const file of ['before.json', 'report.json', 'report.md', PR_COMMENT_FILE]) {
    fs.rmSync(path.join(dir, file), { force: true })
  }
  const client = connect()
  const pending = await findPendingMigrations(client, MIGRATION_DIR)
  if (!pending.length) {
    console.log('No pending migrations; skipping the database diff.')
    return
  }
  console.log(`Pending migrations: ${pending.join(', ')}`)
  const snapshot = await timed('Snapshot taken', () => takeSnapshot(client, pending))
  fs.writeFileSync(path.join(dir, 'before.json'), JSON.stringify(snapshot))
}

function readJson<T>(file: string, isValid: (value: unknown) => value is T): T {
  const value: unknown = JSON.parse(fs.readFileSync(file, 'utf8'))
  if (!isValid(value)) throw new Error(`${file} isn't a file db:diff wrote; re-run "before"`)
  return value
}

async function after(dir: string) {
  const beforeFile = path.join(dir, 'before.json')
  if (!fs.existsSync(beforeFile)) {
    console.log('No "before" snapshot; skipping the database diff.')
    return
  }
  const snapshot = await timed('Snapshot taken', () => takeSnapshot(connect(), []))
  const report = diffSnapshots(readJson(beforeFile, isDbSnapshot), snapshot)
  const expectations = loadExpectations(MIGRATION_DIR, report.migrations)
  const markdown = formatReport(report, { detailed, expectations })
  fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(report, null, 2))
  fs.writeFileSync(
    path.join(dir, 'report.md'),
    formatReport(report, { detailed: true, expectations }),
  )
  console.log(markdown)
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown)
  // Locally the findings are already in the summary above.
  const findings = findingsFor(report, expectations)
  if (inCI) findings.forEach(warn)
  if (findings.length) writePrComment(dir, { kind: 'findings', report: markdown })
}

function pickMigration(report: DbDiffReport, migration?: string): string {
  const target = migration ?? report.migrations.at(-1)
  if (!target || !report.migrations.includes(target)) {
    throw new Error(`Pick one of the migrations in report.json: ${report.migrations.join(', ')}`)
  }
  return target
}

/** Records what a run changed as the expectations of one pending migration, the newest by default. */
async function recordExpectations(dir: string, migration?: string) {
  const report = readJson(path.join(dir, 'report.json'), isDbDiffReport)
  const target = pickMigration(report, migration)
  const existing = loadExpectations(MIGRATION_DIR, [target])
  if (existing.errors.length) throw new Error(existing.errors.join('; '))
  const others = loadExpectations(
    MIGRATION_DIR,
    report.migrations.filter((name) => name !== target),
  )
  const { file: expectations, skippedDeletions } = expectationsFor(report, { others, existing })
  const file = path.join(MIGRATION_DIR, EXPECTATIONS_DIR, `${target}.json`)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, `${JSON.stringify(expectations, null, 2)}\n`)
  console.log(`Wrote ${path.relative(process.cwd(), file)}`)
  for (const { table, rows } of skippedDeletions) {
    console.log(
      `Not recorded: ${rows} deleted ${rows === 1 ? 'row' : 'rows'} in \`${table}\`. If that's intended, add "deletedRows": { "max": ${rows} } under "${table}" by hand.`,
    )
  }
}

const commands: Record<string, (dir: string, migration?: string) => Promise<void>> = {
  before,
  after,
  expect: recordExpectations,
}

const [command, dir, migration] = process.argv.slice(2)

async function main() {
  const run = commands[command]
  if (!run || !dir) {
    throw new Error('Usage: pnpm db:diff <before|after|expect> <dir> [migration]')
  }
  await run(dir, migration)
}

main().catch((error: unknown) => {
  const { code } = toSnapshotError('db:diff', error)
  warn(`db:diff failed (${code}); no report for this run`)
  if (dir) writePrComment(dir, { kind: 'failed', code })
  if (detailed) console.error(error)
  process.exit(1)
})
