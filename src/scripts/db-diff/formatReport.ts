import {
  NO_EXPECTATIONS,
  deletedRowCount,
  deletionLimit,
  describeChange,
  isExpectedBy,
  unmetExpectations,
  type Change,
  type Expectations,
} from './expectations'
import type { DbDiffReport, SchemaObjectRef, TableDiff } from './types'

const SAMPLE_SIZE = 10

/** `detail` holds row ids and error messages, which stay out of public CI output. */
type Finding = { summary: string; detail?: string; expected?: boolean }
type IsExpected = (change: Change) => boolean

export const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? '' : 's'}`

const rows = (count: number) => plural(count, 'row')

const objectLabel = ({ type, name }: SchemaObjectRef) => `${type} \`${name}\``

function sampleIds(prefix: string, ids: string[]): string {
  const extra = ids.length - SAMPLE_SIZE
  return `${prefix}: ${ids.slice(0, SAMPLE_SIZE).join(', ')}${extra > 0 ? ` … +${extra} more` : ''}`
}

function describeChangedColumns(changedColumns: [string, number][]): string {
  return changedColumns
    .sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b))
    .map(([column, count]) => `${column} ×${count}`)
    .join(', ')
}

function schemaFindings(name: string, diff: TableDiff, isExpected: IsExpected): Finding[] {
  const { table } = diff
  return [
    ...diff.droppedColumns.map((column) => ({
      summary: `${name}: column \`${column}\` dropped`,
      expected: isExpected({ field: 'droppedColumns', table, value: column }),
    })),
    ...diff.alteredColumns.map(({ column, change }) => ({
      summary: `${name}: column altered (${column}: ${change})`,
      expected: isExpected({ field: 'alteredColumns', table, value: column }),
    })),
    ...diff.droppedConstraints.map((constraint) => ({
      summary: `${name}: constraint dropped or changed (${constraint})`,
      expected: isExpected({ field: 'droppedConstraints', table, value: constraint }),
    })),
  ]
}

function deletedRowFindings(name: string, diff: TableDiff, expectations: Expectations): Finding[] {
  const deleted = deletedRowCount(diff)
  if (!deleted) return []
  const limit = deletionLimit(expectations, diff.table)
  const summary = diff.rowsCompared
    ? `${name}: ${rows(deleted)} deleted`
    : `${name}: row count dropped by ${deleted} (count-only table)`
  const detail = diff.rowsCompared ? sampleIds('deleted ids', diff.deletedIds) : undefined
  if (limit === undefined) return [{ summary, detail }]
  // Fewer than declared means the migration didn't do what its author measured, so it warns too.
  if (deleted < limit) return [{ summary: `${summary}, fewer than the ${limit} declared`, detail }]
  return [{ summary: `${summary} (declared ≤ ${limit})`, detail, expected: deleted === limit }]
}

/** Splits changed columns into expected and unexpected ones, so an expected backfill doesn't hide a stray write. */
function changedRowFindings(name: string, diff: TableDiff, isExpected: IsExpected): Finding[] {
  if (!diff.changedIds.length) return []
  const columns = Object.entries(diff.changedColumns)
  const isExpectedColumn = ([column]: [string, number]) =>
    isExpected({ field: 'changedColumns', table: diff.table, value: column })
  const expected = columns.filter(isExpectedColumn)
  const unexpected = columns.filter((column) => !isExpectedColumn(column))
  const detail = sampleIds('changed ids', diff.changedIds)
  if (!expected.length) {
    const count = diff.changedIds.length
    return [
      {
        summary: `${name}: ${plural(count, 'existing row')} changed (${describeChangedColumns(unexpected)})`,
        detail,
      },
    ]
  }
  return [
    {
      summary: `${name}: existing rows changed (${describeChangedColumns(expected)})`,
      expected: true,
    },
    ...(unexpected.length
      ? [
          {
            summary: `${name}: existing rows changed in unexpected columns (${describeChangedColumns(unexpected)})`,
            detail,
          },
        ]
      : []),
  ]
}

function tableFindings(diff: TableDiff, expectations: Expectations): Finding[] {
  const name = `\`${diff.table}\``
  const isExpected = isExpectedBy(expectations)
  return [
    ...schemaFindings(name, diff, isExpected),
    ...deletedRowFindings(name, diff, expectations),
    ...changedRowFindings(name, diff, isExpected),
  ]
}

function objectFindings(report: DbDiffReport, isExpected: IsExpected): Finding[] {
  return [
    ...report.droppedObjects.map((object) => ({
      summary: `${objectLabel(object)} dropped`,
      expected: isExpected({ field: 'droppedObjects', value: object.name }),
    })),
    ...report.alteredObjects.map((object) => ({
      summary: `${objectLabel(object)} definition changed`,
      expected: isExpected({ field: 'alteredObjects', value: object.name }),
    })),
  ]
}

function expectationFindings(report: DbDiffReport, expectations: Expectations): Finding[] {
  return [
    ...expectations.errors.map((error) => ({ summary: `expectations not applied: ${error}` })),
    ...unmetExpectations(report, expectations).map((change) => ({
      summary: `expected but didn't happen: ${describeChange(change)}`,
    })),
  ]
}

function findings(report: DbDiffReport, expectations: Expectations): Finding[] {
  const isExpected = isExpectedBy(expectations)
  return [
    ...report.failures.map(({ target, code, message, snapshot }) => ({
      summary: `\`${target}\`: couldn't be read in the ${snapshot} snapshot (${code}), so it wasn't compared`,
      detail: message,
    })),
    ...report.droppedTables.map((dropped) => ({
      summary: `\`${dropped.table}\`: table dropped`,
      detail: `had ${rows(dropped.rows)}`,
      expected: isExpected({ field: 'dropped', table: dropped.table }),
    })),
    ...report.tables.flatMap((diff) => tableFindings(diff, expectations)),
    ...objectFindings(report, isExpected),
    ...(report.newForeignKeyViolations.length
      ? [{ summary: `foreign key violations: ${report.newForeignKeyViolations.join(', ')}` }]
      : []),
    ...expectationFindings(report, expectations),
  ]
}

/**
 * Changes to data or schema that existed before the migrations ran and that no expectation file
 * declared: the ones worth a human look.
 */
export function findingsFor(report: DbDiffReport, expectations = NO_EXPECTATIONS): string[] {
  return findings(report, expectations)
    .filter((finding) => !finding.expected)
    .map((finding) => finding.summary)
}

function findingsSection(report: DbDiffReport, detailed: boolean, expectations: Expectations) {
  const list = findings(report, expectations)
  const unexpected = list.filter((finding) => !finding.expected)
  const expected = list.filter((finding) => finding.expected)
  const sources = expectations.sources.map((source) => `\`${source}\``).join(', ')
  return [
    ...(unexpected.length
      ? [
          `### ⚠️ ${plural(unexpected.length, 'finding')} to review`,
          '',
          ...unexpected.flatMap(({ summary, detail }) =>
            detailed && detail ? [`- ${summary}`, `  - ${detail}`] : [`- ${summary}`],
          ),
        ]
      : [
          expected.length
            ? '✅ Every change to existing rows, tables, columns, constraints or indexes was expected.'
            : '✅ No existing rows, tables, columns, constraints or indexes were removed or changed.',
        ]),
    ...(expected.length
      ? [
          '',
          `### Expected changes (${sources})`,
          '',
          ...expected.map(({ summary }) => `- ${summary}`),
        ]
      : []),
  ]
}

function schemaSection(report: DbDiffReport, detailed: boolean): string[] {
  const code = (value: string) => `\`${value}\``
  const addedTable = (added: { table: string; rows: number }) =>
    detailed ? `${code(added.table)} (${rows(added.rows)})` : code(added.table)
  const lines = [
    ['Tables added', report.addedTables.map(addedTable)],
    [
      'Columns added',
      report.tables.flatMap((diff) => diff.addedColumns.map((c) => code(`${diff.table}.${c}`))),
    ],
    [
      'Constraints added',
      report.tables.flatMap((diff) => diff.addedConstraints.map((c) => `${code(diff.table)} ${c}`)),
    ],
    ['Indexes, triggers and views added', report.addedObjects.map(objectLabel)],
  ] satisfies [string, string[]][]
  const items = lines.filter(([, values]) => values.length)
  if (!items.length) return []
  return [
    '### Schema additions',
    '',
    ...items.map(([label, values]) => `- ${label}: ${values.join(', ')}`),
  ]
}

function rowDeltas(diff: TableDiff): string[] {
  if (diff.rowsCompared) {
    return [`+${diff.addedIds.length}`, `${diff.deletedIds.length}`, `${diff.changedIds.length}`]
  }
  const delta = diff.rowsAfter - diff.rowsBefore
  return [`+${Math.max(delta, 0)}`, `${Math.max(-delta, 0)}`, '—']
}

/** Pads every column to one width so the table reads in a terminal as well as rendered. */
function markdownTable(header: string[], body: string[][], rightAligned: boolean[]): string[] {
  const allRows = [header, ...body]
  const widths = header.map((_, column) => Math.max(3, ...allRows.map((row) => row[column].length)))
  const pad = (cell: string, column: number) =>
    rightAligned[column] ? cell.padStart(widths[column]) : cell.padEnd(widths[column])
  const line = (cells: string[]) => `| ${cells.map(pad).join(' | ')} |`
  const rule = widths.map((width, column) =>
    rightAligned[column] ? `${'-'.repeat(width - 1)}:` : '-'.repeat(width),
  )
  return [line(header), `| ${rule.join(' | ')} |`, ...body.map(line)]
}

function rowCountSection(report: DbDiffReport, detailed: boolean): string[] {
  if (!report.tables.length) return []
  const totals = (diff: TableDiff) => (detailed ? [`${diff.rowsBefore}`, `${diff.rowsAfter}`] : [])
  const header = [
    ...(detailed ? ['Table', 'Before', 'After'] : ['Table']),
    'Added',
    'Deleted',
    'Changed',
  ]
  const body = report.tables.map((diff) => [
    `\`${diff.table}\``,
    ...totals(diff),
    ...rowDeltas(diff),
  ])
  return [
    '### Tables with changes',
    '',
    ...markdownTable(
      header,
      body,
      header.map((_, column) => column > 0),
    ),
    ...(report.tables.every((diff) => diff.rowsCompared)
      ? []
      : ['', '— = volatile table: only its row count is compared.']),
  ]
}

/**
 * Renders the report as Markdown. Without `detailed`, it leaves out row ids, table sizes and error
 * messages, because CI logs and step summaries on this public repo are world-readable.
 */
export function formatReport(
  report: DbDiffReport,
  { detailed, expectations = NO_EXPECTATIONS }: { detailed: boolean; expectations?: Expectations },
): string {
  const migrations = report.migrations.map((name) => `\`${name}\``).join(', ')
  const sections = [
    ['## Database diff across migrations'],
    [`Migrations pending before the run: ${migrations || 'none'}`],
    findingsSection(report, detailed, expectations),
    schemaSection(report, detailed),
    rowCountSection(report, detailed),
  ]
  return `${sections
    .filter((section) => section.length)
    .map((section) => section.join('\n'))
    .join('\n\n')}\n`
}

type PrCommentLinks = { runUrl: string; docsUrl: string }

/** What the dev deploy posts on a merged PR that adds a migration: the public report, or that the diff never ran. */
export type PrCommentContent =
  | { kind: 'findings'; report: string }
  | { kind: 'failed'; code: string }

/**
 * A comment for the PR whose merge triggered the dev deploy. Every pending migration runs, not only
 * this PR's, so the intro says findings may belong to an earlier one.
 */
export function prComment(content: PrCommentContent, { runUrl, docsUrl }: PrCommentLinks): string {
  const run = `[dev deploy run](${runUrl})`
  if (content.kind === 'failed') {
    return `The database diff in the ${run} after this merge couldn't run (${content.code}), so the pending migrations weren't checked for changes to existing data. [Run it locally](${docsUrl}) against a prod clone.\n`
  }
  return [
    `The ${run} after this merge ran the pending migrations on a fresh prod clone and found changes to existing data or schema that no expected-changes file declares. They can come from any migration still pending release, not only this PR's.`,
    '',
    `If they're intended, declare them; otherwise fix the migration. [Debugging a CI warning](${docsUrl}) shows how to see the row ids.`,
    '',
    content.report,
  ].join('\n')
}
