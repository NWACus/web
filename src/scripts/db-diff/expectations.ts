import fs from 'fs'
import path from 'path'
import { z } from 'zod'
import type { DbDiffReport, TableDiff } from './types'

/** A subdirectory because Payload's migrate:create reads the last *.json in src/migrations as the schema snapshot. */
export const EXPECTATIONS_DIR = 'expected-changes'

const TABLE_LISTS = [
  'alteredColumns',
  'changedColumns',
  'droppedColumns',
  'droppedConstraints',
] as const
const OBJECT_LISTS = ['droppedObjects', 'alteredObjects'] as const

type TableList = (typeof TABLE_LISTS)[number]
type ObjectList = (typeof OBJECT_LISTS)[number]

/**
 * One change to something that existed before the run, in the vocabulary of an expectations file.
 * `rows` is the number deleted in a report, and the declared maximum in an expectation.
 */
export type Change =
  | { field: 'dropped'; table: string }
  | { field: 'deletedRows'; table: string; rows: number }
  | { field: TableList; table: string; value: string }
  | { field: ObjectList; value: string }

const names = z.array(z.string()).optional()

const fileSchema = z
  .object({
    tables: z
      .record(
        z.string(),
        z
          .object({
            dropped: z.literal(true).optional(),
            deletedRows: z.object({ max: z.number().int().positive() }).strict().optional(),
            alteredColumns: names,
            changedColumns: names,
            droppedColumns: names,
            droppedConstraints: names,
          })
          .strict(),
      )
      .optional(),
    droppedObjects: names,
    alteredObjects: names,
  })
  .strict()

export type ExpectationFile = z.infer<typeof fileSchema>

export type Expectations = {
  changes: Change[]
  /** Expectation files that applied to this run, relative to the migrations directory. */
  sources: string[]
  /** Files that couldn't be read or parsed. */
  errors: string[]
}

export const NO_EXPECTATIONS: Expectations = { changes: [], sources: [], errors: [] }

export const changeKey = (change: Change) =>
  JSON.stringify([
    'table' in change ? change.table : '',
    change.field,
    'value' in change ? change.value : '',
  ])

const DESCRIPTIONS: Record<Change['field'], (value: string) => string> = {
  dropped: () => 'table dropped',
  deletedRows: (max) => `up to ${max} rows deleted`,
  alteredColumns: (column) => `column \`${column}\` altered`,
  changedColumns: (column) => `existing values changed in \`${column}\``,
  droppedColumns: (column) => `column \`${column}\` dropped`,
  droppedConstraints: (constraint) => `constraint dropped or changed (${constraint})`,
  droppedObjects: (name) => `\`${name}\` dropped`,
  alteredObjects: (name) => `\`${name}\` definition changed`,
}

export function describeChange(change: Change): string {
  const subject = 'table' in change ? `\`${change.table}\`: ` : ''
  const value = 'value' in change ? change.value : 'rows' in change ? String(change.rows) : ''
  return subject + DESCRIPTIONS[change.field](value)
}

/** Rows a table lost: deleted ids, or the row count drop for count-only tables. */
export function deletedRowCount(diff: TableDiff): number {
  return diff.rowsCompared ? diff.deletedIds.length : Math.max(diff.rowsBefore - diff.rowsAfter, 0)
}

function tableChanges(diff: TableDiff): Change[] {
  const { table } = diff
  const rows = deletedRowCount(diff)
  const lists: Record<TableList, string[]> = {
    alteredColumns: diff.alteredColumns.map(({ column }) => column),
    changedColumns: Object.keys(diff.changedColumns),
    droppedColumns: diff.droppedColumns,
    droppedConstraints: diff.droppedConstraints,
  }
  return [
    ...TABLE_LISTS.flatMap((field) => lists[field].map((value) => ({ field, table, value }))),
    ...(rows ? [{ field: 'deletedRows' as const, table, rows }] : []),
  ]
}

/** Every change the report saw to data or schema that existed before the run. */
export function changesIn(report: DbDiffReport): Change[] {
  return [
    ...report.droppedTables.map(({ table }) => ({ field: 'dropped' as const, table })),
    ...report.tables.flatMap(tableChanges),
    ...report.droppedObjects.map(({ name }) => ({ field: 'droppedObjects' as const, value: name })),
    ...report.alteredObjects.map(({ name }) => ({ field: 'alteredObjects' as const, value: name })),
  ]
}

export function toChanges(file: ExpectationFile): Change[] {
  const tables = Object.entries(file.tables ?? {}).flatMap(([table, expected]): Change[] => [
    ...(expected.dropped ? [{ field: 'dropped' as const, table }] : []),
    ...(expected.deletedRows
      ? [{ field: 'deletedRows' as const, table, rows: expected.deletedRows.max }]
      : []),
    ...TABLE_LISTS.flatMap((field) =>
      (expected[field] ?? []).map((value) => ({ field, table, value })),
    ),
  ])
  const objects = OBJECT_LISTS.flatMap((field) =>
    (file[field] ?? []).map((value) => ({ field, value })),
  )
  return [...tables, ...objects]
}

function addChange(file: ExpectationFile, change: Change) {
  if (!('table' in change)) {
    file[change.field] = [...(file[change.field] ?? []), change.value]
    return
  }
  const tables = (file.tables ??= {})
  const entry = (tables[change.table] ??= {})
  if ('value' in change) entry[change.field] = [...(entry[change.field] ?? []), change.value]
  else if ('rows' in change) entry.deletedRows = { max: change.rows }
  else entry.dropped = true
}

/** Builds a file from changes, sorted so regenerating it gives a stable diff. */
export function toFile(changes: Change[]): ExpectationFile {
  const file: ExpectationFile = {}
  const sorted = [...changes].sort((a, b) => changeKey(a).localeCompare(changeKey(b)))
  sorted.forEach((change) => addChange(file, change))
  return {
    tables: file.tables,
    droppedObjects: file.droppedObjects,
    alteredObjects: file.alteredObjects,
  }
}

export function parseExpectations(source: string, text: string): ExpectationFile {
  const result = fileSchema.safeParse(JSON.parse(text))
  if (result.success) return result.data
  const issues = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`)
  throw new Error(`${source} is invalid (${issues.join('; ')})`)
}

/** Reads the expectation file of each migration that has one. */
export function loadExpectations(migrationDir: string, migrations: string[]): Expectations {
  const expectations: Expectations = { changes: [], sources: [], errors: [] }
  for (const migration of migrations) {
    const source = path.join(EXPECTATIONS_DIR, `${migration}.json`)
    const file = path.join(migrationDir, source)
    if (!fs.existsSync(file)) continue
    try {
      expectations.changes.push(
        ...toChanges(parseExpectations(source, fs.readFileSync(file, 'utf8'))),
      )
      expectations.sources.push(source)
    } catch (error) {
      expectations.errors.push(
        error instanceof Error ? error.message : `${source}: ${String(error)}`,
      )
    }
  }
  return expectations
}

/**
 * The most rows the pending migrations allow a table to lose, summed across their files, or
 * undefined if none declares deletions there.
 */
export function deletionLimit(expectations: Expectations, table: string): number | undefined {
  const declared = expectations.changes.flatMap((change) =>
    change.field === 'deletedRows' && change.table === table ? [change.rows] : [],
  )
  return declared.length ? declared.reduce((sum, rows) => sum + rows, 0) : undefined
}

export function isExpectedBy(expectations: Expectations): (change: Change) => boolean {
  const keys = new Set(expectations.changes.map(changeKey))
  return (change) => {
    if (change.field !== 'deletedRows') return keys.has(changeKey(change))
    return change.rows <= (deletionLimit(expectations, change.table) ?? 0)
  }
}

/** Expected changes the run didn't make: the migration did less than its author thought. */
export function unmetExpectations(report: DbDiffReport, expectations: Expectations): Change[] {
  const observed = new Set(changesIn(report).map(changeKey))
  return expectations.changes.filter((change) => !observed.has(changeKey(change)))
}

/**
 * Turns a report into an expectation file for one migration, leaving out changes other pending
 * migrations already expect. Row deletions are never taken from the run: the existing file's
 * declared max is kept as is, so allowing lost rows always takes a deliberate edit.
 */
export function expectationsFor(
  report: DbDiffReport,
  { others, existing }: { others: Expectations; existing: Expectations },
) {
  const coveredElsewhere = isExpectedBy(others)
  const observed = changesIn(report)
  const declaredDeletions = existing.changes.filter((change) => change.field === 'deletedRows')
  const declaredKeys = new Set(declaredDeletions.map(changeKey))
  return {
    file: toFile([
      ...observed.filter((change) => change.field !== 'deletedRows' && !coveredElsewhere(change)),
      ...declaredDeletions,
    ]),
    skippedDeletions: observed.flatMap((change) =>
      change.field === 'deletedRows' &&
      !declaredKeys.has(changeKey(change)) &&
      !coveredElsewhere(change)
        ? [{ table: change.table, rows: change.rows }]
        : [],
    ),
  }
}
