import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite'

// Copied from AVALANCHE_CENTERS on 2026-12-21 so this migration doesn't change if that constant does.
const CENTER_TIMEZONES: [slug: string, timezone: string][] = [
  ['bac', 'America/Los_Angeles'],
  ['btac', 'America/Denver'],
  ['caac', 'America/Anchorage'],
  ['cbac', 'America/Denver'],
  ['cnfaic', 'America/Anchorage'],
  ['coaa', 'America/Los_Angeles'],
  ['dvac', 'America/Los_Angeles'],
  ['esac', 'America/Los_Angeles'],
  ['ewyaix', 'America/Denver'],
  ['fac', 'America/Denver'],
  ['gnfac', 'America/Denver'],
  ['hac', 'America/Anchorage'],
  ['hpac', 'America/Anchorage'],
  ['ipac', 'America/Los_Angeles'],
  ['kpac', 'America/Phoenix'],
  ['msac', 'America/Los_Angeles'],
  ['mwac', 'America/New_York'],
  ['nwac', 'America/Los_Angeles'],
  ['nysac', 'America/New_York'],
  ['pac', 'America/Denver'],
  ['sac', 'America/Los_Angeles'],
  ['snfac', 'America/Denver'],
  ['soaix', 'America/Los_Angeles'],
  ['tac', 'America/Denver'],
  ['vac', 'America/Anchorage'],
  ['wac', 'America/Los_Angeles'],
  ['wcmac', 'America/Denver'],
]

const centerZones = sql`center_zones(slug, timezone) AS (VALUES ${sql.join(
  CENTER_TIMEZONES.map(([slug, timezone]) => sql`(${slug}, ${timezone})`),
  sql`, `,
)})`

/**
 * Announcements saved before their dates had timezones have null zones, which the now-required
 * start date timezone rejects on save. Fill each with its center's zone; the end and published
 * zones follow the start's, as they do in the admin.
 */
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.run(sql`
    WITH ${centerZones}
    UPDATE announcements SET
      startdate_tz = COALESCE(startdate_tz, zone.timezone),
      enddate_tz = COALESCE(enddate_tz, startdate_tz, zone.timezone),
      publishedat_tz = COALESCE(publishedat_tz, startdate_tz, zone.timezone)
    FROM tenants JOIN center_zones zone ON zone.slug = tenants.slug
    WHERE tenants.id = announcements.tenant_id
      AND (startdate_tz IS NULL OR enddate_tz IS NULL OR publishedat_tz IS NULL)
  `)
  await db.run(sql`
    WITH ${centerZones}
    UPDATE _announcements_v SET
      version_startdate_tz = COALESCE(version_startdate_tz, zone.timezone),
      version_enddate_tz = COALESCE(version_enddate_tz, version_startdate_tz, zone.timezone),
      version_publishedat_tz = COALESCE(version_publishedat_tz, version_startdate_tz, zone.timezone)
    FROM tenants JOIN center_zones zone ON zone.slug = tenants.slug
    WHERE tenants.id = _announcements_v.version_tenant_id
      AND (
        version_startdate_tz IS NULL
        OR version_enddate_tz IS NULL
        OR version_publishedat_tz IS NULL
      )
  `)
}

export async function down({ payload }: MigrateDownArgs): Promise<void> {
  // No-op: a backfilled zone can't be told apart from one an editor chose.
  payload.logger.info('No rollback for announcement timezone backfill')
}
