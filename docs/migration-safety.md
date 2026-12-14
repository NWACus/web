# Migration Safety Checks

This document explains the automated checks in place to prevent data loss during database migrations.

## Background

Payload's `migrate:create` command generates migrations based on schema changes, but doesn't warn about potentially destructive commands.

### Known issue: foreign key cascade delete behavior differences
There is also a difference in behavior between Turso's libSQL servers and our local SQLite databases: Turso does not respect `PRAGMA FOREIGN_KEYS=off` statements inside of transactions. Payload/Drizzle uses this strategy to temporarily disable cascade deletes of foreign key relationships. Because this doesn't work on Turso servers (a libSQL behavior), this can result in data losss in `_rels` tables.

Background reading:
- [SQLite docs highlighting foreign_keys behavior in transactions](https://www.sqlite.org/foreignkeys.html#fk_enable:~:text=It%20is%20not%20possible%20to%20enable%20or%20disable%20foreign%20key%20constraints%20in%20the%20middle%20of%20a%20multi%2Dstatement%20transaction)
- https://github.com/tursodatabase/libsql-client-ts/issues/173
- https://github.com/ariga/atlas/issues/3317
- https://github.com/launchbadge/sqlx/issues/2085#issuecomment-1237474188

## Static Analysis Check

Runs on `git commit` via Husky pre-commit hook.

Runs in CI: PRs with new or modified migrations:
- The `migration-safety` CI job runs automatically
- If issues are detected, a comment is posted on the PR with details

Run locally:
```bash
# Check all migrations
pnpm migrate:check

# Check specific migration
pnpm migrate:check {migration file name}.ts
```

Potentially dangerous patterns it detects:
- `DROP TABLE` operations
- `PRAGMA foreign_keys=OFF` (an indicator that we may lose data in production due to the known issue mentioned above)
- Table recreation pattern (`__new_*`)
- `DROP COLUMN` operations
- `DELETE FROM` without WHERE clause
- `TRUNCATE TABLE` operations
- Column type changes
- Constraint drops

## Database Diff Across Migrations

`pnpm db:diff` reports what migrations do to existing data. CI runs it in the `development` deploy (push to `main`) and the nightly `Sync Production to Dev`: clone prod into `payloadcms-dev`, snapshot, `pnpm migrate`, diff. It's warn-only and skips itself when nothing is pending. When the `development` run finds something undeclared, or the diff couldn't run, it comments the public summary on each PR the push merged that adds a migration (a merge-queue push can carry several) and @mentions its author (unless a bot opened it). Unreleased migrations re-run on every push to `main` until release, so other pushes, and the nightly sync, only show findings in the run's annotations and job summary.

It flags deleted or changed rows, dropped tables, columns, indexes or constraints, altered columns, new foreign key violations, and tables it couldn't read. Additions aren't flagged. Tables whose rows `payload.update` re-inserts with new ids (`_rels`, `_texts`, `_locales`, hasMany `select`, and version array and block tables) are matched by content. Other tables keep their ids and are matched by id, including version tables (`_pages_v`) and array and block tables. Volatile tables (`payload_kv`, `payload_preferences*`, `payload_locked_documents*`, `users_sessions`) compare row counts only.

Snapshots store hashes, not values. CI output is public, so it shows only names, kinds of change and row deltas; run it locally for row ids, table sizes and errors.

### Running it locally

Clone `payloadcms-dev` to check your own migration: `main`'s migrations are already applied there, so only yours are pending. To debug a CI warning, clone `payloadcms-prod` instead, since dev has already applied that migration. Either way the clone holds prod data (dev only sanitizes users), so destroy it when you're done.

```bash
turso org switch nwac
turso db create payloadcms-dbdiff-debug --from-db payloadcms-dev --wait
export DATABASE_URI=$(turso db show payloadcms-dbdiff-debug --url)
export DATABASE_AUTH_TOKEN=$(turso db tokens create payloadcms-dbdiff-debug)

pnpm db:diff before .context/db-diff
NODE_ENV=production pnpm migrate
pnpm db:diff after .context/db-diff
```

`after` prints what CI would report, plus row ids. Re-running it reuses the saved before snapshot. When you're done: `turso db destroy payloadcms-dbdiff-debug --yes`.

### Declaring expected changes

If your migration changes existing data on purpose, declare it, or CI warns about it on every run until release.

1. Run it locally against a dev clone.
2. `pnpm db:diff expect .context/db-diff` writes `src/migrations/expected-changes/<migration name>.json` from the findings. It never records deleted rows: if a deletion is intended, add `"deletedRows": { "max": N }` under that table by hand. The command prints the count it saw; set `max` to it. Deleting fewer rows than `max` warns too, so if prod deletes a different number than your clone did, CI flags it for a look.
3. Re-run `pnpm db:diff after .context/db-diff`: declared changes are listed as expected, and anything still flagged wasn't declared. Commit the file with the migration.

```json
{
  "tables": {
    "pages": { "changedColumns": ["slug", "updated_at"], "droppedColumns": ["legacy_slug"] },
    "pages_rels": { "deletedRows": { "max": 10 } }
  },
  "droppedObjects": ["pages_legacy_slug_idx"]
}
```

Other fields: `alteredColumns`, `droppedConstraints` (as printed in the report) and `dropped` per table; `alteredObjects` at the top level. Matching is by name, never row count, except `deletedRows`: deleting more or fewer rows than `max` warns, and when several pending migrations declare deletions in one table, their maxes add up. A declared change that doesn't happen also warns. Foreign key violations and unreadable tables can't be declared. Keep the files in the subdirectory: `payload migrate:create` reads the last `*.json` directly in `src/migrations/` as its schema snapshot.

### Debugging a CI warning

1. Check out the commit the workflow ran on and run it locally against a prod clone. To match CI's data, add `--timestamp <RFC3339>` (the workflow's clone step) to `turso db create`.
2. Inspect the listed rows with `turso db shell payloadcms-dbdiff-debug`; `.context/db-diff/report.json` has every id. Deleted rows are gone after migrating, so look those up in a fresh clone.
3. If the change was intended, declare it as above.

To iterate on a fix without Turso round trips, serve a local copy with `turso dev -f <copy>.db`; a plain `file:` URL doesn't reproduce Turso's cascade behavior.

## Workflow

### Creating a new migration

1. Make schema changes in your Payload config
2. Run `pnpm payload migrate:create`
3. Review generated migration file
4. Recommended: Manually run `pnpm migrate:check <filename>` to preview warnings
5. Recommended: Manually run `pnpm migrate:diff` to diff the current JSON snapshot compared to the previous JSON snapshot to see what actually changed
6. Commit changes (pre-commit hook runs checks automatically)
7. If warnings appear in the pre-commit check:
   - Review the migration for potential data loss
   - Manually modify migration to ensure it runs without unintentional data loss
   - If the migration will actually result in data loss, document it:
     - Save the output of `pnpm migrate:diff` as a `.diff` file alongside the migration (e.g., `{timestamp}_{name}.diff`)
     - Write an `_explanation.md` file (e.g., `{timestamp}_{name}_explanation.md`) with these sections:
       - **"## Actual changes in JSON snapshots"** — Brief list of affected tables/columns
       - **"## What caused these changes"** — Technical explanation of why the schema changed
       - **"## Conclusion"** — Explanation of migration safety: why the data loss is acceptable or how it was mitigated
   - Use `git commit --no-verify` if you're certain it's safe
8. Recommended: Test the migration locally using the instructions below

### Testing a migration locally

To manually test the effects of a migration locally, follow these steps:

1. Use a local Turso libSQL server to test migrations to mimic the different behavior of Turso in production: `turso dev`
2. Set this url `http://127.0.0.1:8080` as the `DATABASE_URI` in your `.env`
3. Make sure `ENABLE_LOCAL_MIGRATIONS=true` is set in `.env`
4. If you have already created the migration that you want to test, you must first comment it out from the list of migrations in `/src/migrations/index.ts` **and** move the files outside of the `/src/migrations` directory. Payload will still run migration files in `/src/migrations` even if they're not listed in `/src/migrations/index.ts`.
5. Run migrations prior to the migration you're testing: `pnpm migrate`
6. Seed the db: `pnpm seed:standalone`
7. Run `pnpm dev` and inspect any data you want to make sure persists through the migration to verify it's been created correctly.
8. Move the migration(s) you're testing back into `/src/migrations` and back into the list of migrations in `/src/migrations/index.ts`
9. Run the migration(s) you're testing by running: `pnpm migrate`
10. Inspect the data you expected to persist to ensure the migration has not resulted in data loss.

## Writing Custom Migrations to Replace Unsafe Auto-Generated Ones

Sometimes Payload/Drizzle generates migrations that would cause data loss in production due to the `PRAGMA foreign_keys=OFF` issue (see above for details). In these cases, you have two options:

### Options for avoiding data loss from unsafe auto-generated migrations

#### 1 - Preferred: Write a custom migration

1. Manually simplify the migration to avoid the unsafe patterns
2. Preserve the JSON schema snapshot so Payload's diffing logic recognizes the schema is in sync

#### 2 - Keep old fields, marked as hidden

If you can't write a custom migration that

### Understanding Payload's Migration System

Payload uses Drizzle under the hood, which tracks the database schema state using JSON snapshot files:
- Each migration has **two files**: `{timestamp}_{name}.ts` and `{timestamp}_{name}.json`
- The **TypeScript file** contains the migration SQL commands
- The **JSON file** is a snapshot of the **expected schema state after the migration runs**
- When you run `pnpm payload migrate:create`, Drizzle compares your Payload config against the **latest JSON snapshot** to detect changes

### Write your own migration

#### Step 1: Analyze what actually needs to change

Look at the auto-generated migration and identify the **actual schema change**. Often, a massive migration is just Drizzle's way of making a small change.

We have two options for analyzing what actually changed:

**1 - Custom script**

`pnpm migrate:diff`

Will compare the current JSON snapshot with the previous JSON snapshot and show you:
- Tables added
- Tables removed
- Tables modified + fields added/removed

**2 - Diffing the actual files**

One liner (compares the two most recent migrations): `diff -u --color=always $(ls -t src/migrations/*.json | sed -n '2p') $(ls -t src/migrations/*.json | sed -n '1p')`

One liner for saving to a file (no `--color` flag): `diff -u $(ls -t src/migrations/*.json | sed -n '2p') $(ls -t src/migrations/*.json | sed -n '1p') > migration.diff`

#### Step 2: Write a minimal, safe migration

Replace the auto-generated migration using `await db.run()` sql statements or using the Payload Local API.

**Key principles:**
- Avoid `PRAGMA foreign_keys=OFF` completely
- Avoid table recreation (`CREATE TABLE __new_*`, `DROP TABLE`, `ALTER TABLE RENAME`)
- Add clear comments explaining why you simplified it

#### Step 3: Preserve the JSON schema snapshot

**Critical:** Don't delete the JSON file! You need to keep it so Payload knows what the schema should look like after the migration.

If you already deleted it or want to regenerate it:

```bash
# Generate a new migration to get the correct JSON snapshot
pnpm payload migrate:create temp_for_json

# Move the JSON file to your migration and delete the temp TS file
mv src/migrations/{temp_timestamp}_temp_for_json.json src/migrations/{your_migration_timestamp}.json
rm src/migrations/{temp_timestamp}_temp_for_json.ts
```

The JSON file represents the **target schema state** that Payload expects after running your migration.

#### Step 4: Verify the schema is in sync

Test that Payload's diffing logic recognizes your custom migration as correct:

```bash
pnpm payload migrate:create test_check
```

You should see: **"No schema changes detected. Would you like to create a blank migration file?"**

If Payload tries to generate another migration, it means your JSON snapshot doesn't match what Payload expects. You may need to regenerate the JSON file (Step 3).

#### Step 5: Test the migration

Follow the "Testing a migration locally" workflow above using a local Turso server to ensure:
- The migration runs without errors
- No data is lost
- The schema state matches expectations

### When you can't write your own migration avoiding the table recreation pattern

If the migration genuinely needs to modify table structures in ways that require `PRAGMA foreign_keys=OFF`:

Keep the old schema and mark fields as `hidden: true` (see "The fix: keep old attributes" above)

## Relevant files
- Pre-commit Hook: `.husky/check-migrations`
- CI Job: `.github/workflows/ci.yaml` (migration-safety job)
- Migration check script: `src/scripts/check-migrations.ts`
- Migration diff script: `src/scripts/analyze-migration-diff.ts`
- Database diff across migrations: `src/scripts/db-diff/` (`pnpm db:diff`; expected changes in `src/migrations/expected-changes/`), run from `.github/workflows/development.yaml` and `.github/workflows/sync-prod-to-dev.yml`
