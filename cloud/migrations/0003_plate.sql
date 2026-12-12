-- Vehicle plate number, shown as the tag on the map (e.g. RAD 123 A).
alter table devices add column if not exists plate text not null default '';
create unique index if not exists devices_plate_unique on devices (plate) where plate <> '';
