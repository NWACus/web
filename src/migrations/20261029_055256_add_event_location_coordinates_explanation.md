## Actual changes in JSON snapshots

Adds four columns to `events` and their version twins to `_events_v`: `location_coordinates_latitude` and `location_coordinates_longitude` (`numeric`, each with an index), and `location_coordinates_geocode_status` and `location_coordinates_pin_address` (`text`).

## What caused these changes

The event location's new `coordinates` group: latitude and longitude as two indexed number columns so the SQLite adapter can range-query them for the events map and nearest-first sort, plus a hidden status recording where the point came from (geocoded, approximate, placed by hand, or failed) and the hidden address the pin was placed for, so the admin picker can flag a pin the address has since moved away from.

## Conclusion

Additive only. Existing rows get `NULL` coordinates and appear on the list but not the map until they are saved again (which geocodes them) or placed by hand. Existing pins get a `NULL` pin address and count as placed for the address they're next saved with. The `migrate:check` warnings are the eight `ALTER TABLE ... ADD` statements, which drop nothing.
