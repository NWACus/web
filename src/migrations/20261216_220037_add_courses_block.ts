import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-sqlite'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.run(sql`CREATE TABLE \`pages_blocks_courses_types\` (
  	\`order\` integer NOT NULL,
  	\`parent_id\` text NOT NULL,
  	\`value\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`pages_blocks_courses\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_types_order_idx\` ON \`pages_blocks_courses_types\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_types_parent_idx\` ON \`pages_blocks_courses_types\` (\`parent_id\`);`,
  )
  await db.run(sql`CREATE TABLE \`pages_blocks_courses_states\` (
  	\`order\` integer NOT NULL,
  	\`parent_id\` text NOT NULL,
  	\`value\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`pages_blocks_courses\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_states_order_idx\` ON \`pages_blocks_courses_states\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_states_parent_idx\` ON \`pages_blocks_courses_states\` (\`parent_id\`);`,
  )
  await db.run(sql`CREATE TABLE \`pages_blocks_courses_affinity_groups\` (
  	\`order\` integer NOT NULL,
  	\`parent_id\` text NOT NULL,
  	\`value\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`pages_blocks_courses\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_affinity_groups_order_idx\` ON \`pages_blocks_courses_affinity_groups\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_affinity_groups_parent_idx\` ON \`pages_blocks_courses_affinity_groups\` (\`parent_id\`);`,
  )
  await db.run(sql`CREATE TABLE \`pages_blocks_courses_modes_of_travel\` (
  	\`order\` integer NOT NULL,
  	\`parent_id\` text NOT NULL,
  	\`value\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`pages_blocks_courses\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_modes_of_travel_order_idx\` ON \`pages_blocks_courses_modes_of_travel\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_modes_of_travel_parent_idx\` ON \`pages_blocks_courses_modes_of_travel\` (\`parent_id\`);`,
  )
  await db.run(sql`CREATE TABLE \`pages_blocks_courses\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` text PRIMARY KEY NOT NULL,
  	\`background_color\` text DEFAULT 'transparent',
  	\`heading\` text,
  	\`show_filters\` integer DEFAULT true,
  	\`param_prefix\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_order_idx\` ON \`pages_blocks_courses\` (\`_order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_parent_id_idx\` ON \`pages_blocks_courses\` (\`_parent_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`pages_blocks_courses_path_idx\` ON \`pages_blocks_courses\` (\`_path\`);`,
  )
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_courses_types\` (
  	\`order\` integer NOT NULL,
  	\`parent_id\` integer NOT NULL,
  	\`value\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`_pages_v_blocks_courses\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_types_order_idx\` ON \`_pages_v_blocks_courses_types\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_types_parent_idx\` ON \`_pages_v_blocks_courses_types\` (\`parent_id\`);`,
  )
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_courses_states\` (
  	\`order\` integer NOT NULL,
  	\`parent_id\` integer NOT NULL,
  	\`value\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`_pages_v_blocks_courses\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_states_order_idx\` ON \`_pages_v_blocks_courses_states\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_states_parent_idx\` ON \`_pages_v_blocks_courses_states\` (\`parent_id\`);`,
  )
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_courses_affinity_groups\` (
  	\`order\` integer NOT NULL,
  	\`parent_id\` integer NOT NULL,
  	\`value\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`_pages_v_blocks_courses\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_affinity_groups_order_idx\` ON \`_pages_v_blocks_courses_affinity_groups\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_affinity_groups_parent_idx\` ON \`_pages_v_blocks_courses_affinity_groups\` (\`parent_id\`);`,
  )
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_courses_modes_of_travel\` (
  	\`order\` integer NOT NULL,
  	\`parent_id\` integer NOT NULL,
  	\`value\` text,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`_pages_v_blocks_courses\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_modes_of_travel_order_idx\` ON \`_pages_v_blocks_courses_modes_of_travel\` (\`order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_modes_of_travel_parent_idx\` ON \`_pages_v_blocks_courses_modes_of_travel\` (\`parent_id\`);`,
  )
  await db.run(sql`CREATE TABLE \`_pages_v_blocks_courses\` (
  	\`_order\` integer NOT NULL,
  	\`_parent_id\` integer NOT NULL,
  	\`_path\` text NOT NULL,
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`background_color\` text DEFAULT 'transparent',
  	\`heading\` text,
  	\`show_filters\` integer DEFAULT true,
  	\`param_prefix\` text,
  	\`_uuid\` text,
  	\`block_name\` text,
  	FOREIGN KEY (\`_parent_id\`) REFERENCES \`_pages_v\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_order_idx\` ON \`_pages_v_blocks_courses\` (\`_order\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_parent_id_idx\` ON \`_pages_v_blocks_courses\` (\`_parent_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_blocks_courses_path_idx\` ON \`_pages_v_blocks_courses\` (\`_path\`);`,
  )
  await db.run(
    sql`ALTER TABLE \`pages_rels\` ADD \`providers_id\` integer REFERENCES providers(id);`,
  )
  await db.run(
    sql`CREATE INDEX \`pages_rels_providers_id_idx\` ON \`pages_rels\` (\`providers_id\`);`,
  )
  await db.run(
    sql`ALTER TABLE \`_pages_v_rels\` ADD \`providers_id\` integer REFERENCES providers(id);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_rels_providers_id_idx\` ON \`_pages_v_rels\` (\`providers_id\`);`,
  )
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.run(sql`DROP TABLE \`pages_blocks_courses_types\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_courses_states\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_courses_affinity_groups\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_courses_modes_of_travel\`;`)
  await db.run(sql`DROP TABLE \`pages_blocks_courses\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_courses_types\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_courses_states\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_courses_affinity_groups\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_courses_modes_of_travel\`;`)
  await db.run(sql`DROP TABLE \`_pages_v_blocks_courses\`;`)
  await db.run(sql`PRAGMA foreign_keys=OFF;`)
  await db.run(sql`CREATE TABLE \`__new_pages_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`tags_id\` integer,
  	\`posts_id\` integer,
  	\`event_groups_id\` integer,
  	\`event_tags_id\` integer,
  	\`events_id\` integer,
  	\`pages_id\` integer,
  	\`built_in_pages_id\` integer,
  	\`station_pages_id\` integer,
  	\`sponsors_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`tags_id\`) REFERENCES \`tags\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`posts_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`event_groups_id\`) REFERENCES \`event_groups\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`event_tags_id\`) REFERENCES \`event_tags\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`events_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`built_in_pages_id\`) REFERENCES \`built_in_pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`station_pages_id\`) REFERENCES \`station_pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`sponsors_id\`) REFERENCES \`sponsors\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`INSERT INTO \`__new_pages_rels\`("id", "order", "parent_id", "path", "tags_id", "posts_id", "event_groups_id", "event_tags_id", "events_id", "pages_id", "built_in_pages_id", "station_pages_id", "sponsors_id") SELECT "id", "order", "parent_id", "path", "tags_id", "posts_id", "event_groups_id", "event_tags_id", "events_id", "pages_id", "built_in_pages_id", "station_pages_id", "sponsors_id" FROM \`pages_rels\`;`,
  )
  await db.run(sql`DROP TABLE \`pages_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new_pages_rels\` RENAME TO \`pages_rels\`;`)
  await db.run(sql`PRAGMA foreign_keys=ON;`)
  await db.run(sql`CREATE INDEX \`pages_rels_order_idx\` ON \`pages_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`pages_rels_parent_idx\` ON \`pages_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`pages_rels_path_idx\` ON \`pages_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`pages_rels_tags_id_idx\` ON \`pages_rels\` (\`tags_id\`);`)
  await db.run(sql`CREATE INDEX \`pages_rels_posts_id_idx\` ON \`pages_rels\` (\`posts_id\`);`)
  await db.run(
    sql`CREATE INDEX \`pages_rels_event_groups_id_idx\` ON \`pages_rels\` (\`event_groups_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`pages_rels_event_tags_id_idx\` ON \`pages_rels\` (\`event_tags_id\`);`,
  )
  await db.run(sql`CREATE INDEX \`pages_rels_events_id_idx\` ON \`pages_rels\` (\`events_id\`);`)
  await db.run(sql`CREATE INDEX \`pages_rels_pages_id_idx\` ON \`pages_rels\` (\`pages_id\`);`)
  await db.run(
    sql`CREATE INDEX \`pages_rels_built_in_pages_id_idx\` ON \`pages_rels\` (\`built_in_pages_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`pages_rels_station_pages_id_idx\` ON \`pages_rels\` (\`station_pages_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`pages_rels_sponsors_id_idx\` ON \`pages_rels\` (\`sponsors_id\`);`,
  )
  await db.run(sql`CREATE TABLE \`__new__pages_v_rels\` (
  	\`id\` integer PRIMARY KEY NOT NULL,
  	\`order\` integer,
  	\`parent_id\` integer NOT NULL,
  	\`path\` text NOT NULL,
  	\`tags_id\` integer,
  	\`posts_id\` integer,
  	\`event_groups_id\` integer,
  	\`event_tags_id\` integer,
  	\`events_id\` integer,
  	\`pages_id\` integer,
  	\`built_in_pages_id\` integer,
  	\`station_pages_id\` integer,
  	\`sponsors_id\` integer,
  	FOREIGN KEY (\`parent_id\`) REFERENCES \`_pages_v\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`tags_id\`) REFERENCES \`tags\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`posts_id\`) REFERENCES \`posts\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`event_groups_id\`) REFERENCES \`event_groups\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`event_tags_id\`) REFERENCES \`event_tags\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`events_id\`) REFERENCES \`events\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`pages_id\`) REFERENCES \`pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`built_in_pages_id\`) REFERENCES \`built_in_pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`station_pages_id\`) REFERENCES \`station_pages\`(\`id\`) ON UPDATE no action ON DELETE cascade,
  	FOREIGN KEY (\`sponsors_id\`) REFERENCES \`sponsors\`(\`id\`) ON UPDATE no action ON DELETE cascade
  );
  `)
  await db.run(
    sql`INSERT INTO \`__new__pages_v_rels\`("id", "order", "parent_id", "path", "tags_id", "posts_id", "event_groups_id", "event_tags_id", "events_id", "pages_id", "built_in_pages_id", "station_pages_id", "sponsors_id") SELECT "id", "order", "parent_id", "path", "tags_id", "posts_id", "event_groups_id", "event_tags_id", "events_id", "pages_id", "built_in_pages_id", "station_pages_id", "sponsors_id" FROM \`_pages_v_rels\`;`,
  )
  await db.run(sql`DROP TABLE \`_pages_v_rels\`;`)
  await db.run(sql`ALTER TABLE \`__new__pages_v_rels\` RENAME TO \`_pages_v_rels\`;`)
  await db.run(sql`CREATE INDEX \`_pages_v_rels_order_idx\` ON \`_pages_v_rels\` (\`order\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_rels_parent_idx\` ON \`_pages_v_rels\` (\`parent_id\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_rels_path_idx\` ON \`_pages_v_rels\` (\`path\`);`)
  await db.run(sql`CREATE INDEX \`_pages_v_rels_tags_id_idx\` ON \`_pages_v_rels\` (\`tags_id\`);`)
  await db.run(
    sql`CREATE INDEX \`_pages_v_rels_posts_id_idx\` ON \`_pages_v_rels\` (\`posts_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_rels_event_groups_id_idx\` ON \`_pages_v_rels\` (\`event_groups_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_rels_event_tags_id_idx\` ON \`_pages_v_rels\` (\`event_tags_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_rels_events_id_idx\` ON \`_pages_v_rels\` (\`events_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_rels_pages_id_idx\` ON \`_pages_v_rels\` (\`pages_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_rels_built_in_pages_id_idx\` ON \`_pages_v_rels\` (\`built_in_pages_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_rels_station_pages_id_idx\` ON \`_pages_v_rels\` (\`station_pages_id\`);`,
  )
  await db.run(
    sql`CREATE INDEX \`_pages_v_rels_sponsors_id_idx\` ON \`_pages_v_rels\` (\`sponsors_id\`);`,
  )
}
