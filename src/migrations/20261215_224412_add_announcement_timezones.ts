import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`announcements\` ADD \`startdate_tz\` text;`)
  await db.run(sql`ALTER TABLE \`announcements\` ADD \`enddate_tz\` text;`)
  await db.run(sql`ALTER TABLE \`announcements\` ADD \`publishedat_tz\` text;`)
  await db.run(sql`ALTER TABLE \`_announcements_v\` ADD \`version_startdate_tz\` text;`)
  await db.run(sql`ALTER TABLE \`_announcements_v\` ADD \`version_enddate_tz\` text;`)
  await db.run(sql`ALTER TABLE \`_announcements_v\` ADD \`version_publishedat_tz\` text;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`ALTER TABLE \`announcements\` DROP COLUMN \`startdate_tz\`;`)
  await db.run(sql`ALTER TABLE \`announcements\` DROP COLUMN \`enddate_tz\`;`)
  await db.run(sql`ALTER TABLE \`announcements\` DROP COLUMN \`publishedat_tz\`;`)
  await db.run(sql`ALTER TABLE \`_announcements_v\` DROP COLUMN \`version_startdate_tz\`;`)
  await db.run(sql`ALTER TABLE \`_announcements_v\` DROP COLUMN \`version_enddate_tz\`;`)
  await db.run(sql`ALTER TABLE \`_announcements_v\` DROP COLUMN \`version_publishedat_tz\`;`)
}
