export type ColumnInfo = {
  name: string
  type: string
  notNull: boolean
  defaultValue: string | null
  primaryKey: number
}

export type TableSnapshot = {
  columns: ColumnInfo[]
  /** Foreign keys and UNIQUE / PRIMARY KEY constraints, described by content so renames don't count. */
  constraints: string[]
  rowCount: number
  /** Row id → one value hash per column, in `columns` order. Omitted for volatile tables. */
  rows?: Record<string, string[]>
}

/** Indexes, triggers and views: anything in `sqlite_master` that isn't a table. */
export type SchemaObject = {
  type: string
  name: string
  sql: string | null
}

export type SchemaObjectRef = Pick<SchemaObject, 'type' | 'name'>

/** A table (or the foreign key check) that couldn't be read. */
export type SnapshotError = {
  target: string
  code: string
  message: string
}

export type DbSnapshot = {
  takenAt: string
  pendingMigrations: string[]
  tables: Record<string, TableSnapshot>
  schemaObjects: SchemaObject[]
  /** `PRAGMA foreign_key_check` violation counts keyed by "child → parent"; null when the check failed. */
  foreignKeyViolations: Record<string, number> | null
  errors: SnapshotError[]
}

export type TableDiff = {
  table: string
  rowsBefore: number
  rowsAfter: number
  addedColumns: string[]
  droppedColumns: string[]
  alteredColumns: { column: string; change: string }[]
  addedConstraints: string[]
  droppedConstraints: string[]
  /** False for volatile tables, which only compare counts and leave the row-level fields empty. */
  rowsCompared: boolean
  addedIds: string[]
  deletedIds: string[]
  changedIds: string[]
  /** Column name → number of rows whose value changed in it. */
  changedColumns: Record<string, number>
}

export type DbDiffReport = {
  migrations: string[]
  addedTables: { table: string; rows: number }[]
  droppedTables: { table: string; rows: number }[]
  addedObjects: SchemaObjectRef[]
  droppedObjects: SchemaObjectRef[]
  alteredObjects: SchemaObjectRef[]
  tables: TableDiff[]
  newForeignKeyViolations: string[]
  failures: (SnapshotError & { snapshot: 'before' | 'after' })[]
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const hasArrays = (value: Record<string, unknown>, keys: string[]) =>
  keys.every((key) => Array.isArray(value[key]))

/** A shape check for a saved snapshot, so a stale or foreign file fails loudly instead of diffing as empty. */
export function isDbSnapshot(value: unknown): value is DbSnapshot {
  return (
    isRecord(value) &&
    isRecord(value.tables) &&
    hasArrays(value, ['pendingMigrations', 'schemaObjects', 'errors'])
  )
}

export function isDbDiffReport(value: unknown): value is DbDiffReport {
  return (
    isRecord(value) &&
    hasArrays(value, [
      'migrations',
      'addedTables',
      'droppedTables',
      'addedObjects',
      'droppedObjects',
      'alteredObjects',
      'tables',
      'newForeignKeyViolations',
      'failures',
    ])
  )
}
