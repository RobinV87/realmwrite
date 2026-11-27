# Changelog

## Worldbuilding records

- Added flexible characters, factions, cultures and languages, with bidirectional connections between records and places.
- Added version 3 local storage and version 2 backups, retaining imports from older versions.

## Connected world

- Added realm overviews with linked capitals, associated regions, settlements and latest saved changes.
- Added navigation between realms, parent and child regions, settlements and capital relationships.

## Foundation update

- Added versioned storage, read-only recovery for unreadable data, migration from existing browser libraries, and validation before writes.
- Added whole-library backup and import, conflict detection across tabs, and Web Locks where supported.
- Added regression tests and run them before Pages deployment.

## Browser draft

- Added local world, realm, region and settlement creation and editing, relationships, search, archiving, deletion safeguards, and world duplication.
- Added versioned JSON export and validated import, including conflict-safe copying.
- Added an offline application shell and GitHub Pages deployment configuration.
