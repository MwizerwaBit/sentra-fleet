-- Late data: how the time of each record was obtained, and how late it arrived.
alter table telemetry add column if not exists tq smallint not null default 0;   -- 0 measured · 1 rebuilt from uptime · 2 arrival time
alter table telemetry add column if not exists delay_s integer;                 -- arrival − measured time (s)
create index if not exists events_device_kind_ts on events (device_id, kind, ts desc);
