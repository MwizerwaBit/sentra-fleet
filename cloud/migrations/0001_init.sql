-- Sentra Cloud schema v1. Plain Postgres 14+; TimescaleDB used when available (Neon, self-hosted).

create table if not exists users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  name          text not null default '',
  role          text not null check (role in ('admin','operator','viewer')),
  password_hash text not null,
  devices       text[] not null default '{}',     -- viewers: assigned device ids
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table if not exists devices (
  id           text primary key,                  -- sb-<mac>
  name         text not null default '',
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  fw           text not null default '',
  hw           text not null default '',
  token_hash   text,
  config       jsonb not null default '{}',
  calibration  jsonb not null default '{"unit":"mv","tank":87,"points":[]}',
  last_seen    timestamptz,
  last_state   jsonb,
  created_at   timestamptz not null default now()
);

create table if not exists telemetry (
  device_id   text not null,
  ts          timestamptz not null,               -- device GPS time, or receive time when unknown
  received_at timestamptz not null default now(),
  boot        integer not null,
  seq         integer not null,
  lat         double precision,
  lon         double precision,
  speed       real,
  heading     real,
  sats        smallint,
  hdop        real,
  fuel_raw    real,
  fuel_filt   real,
  ign         smallint not null,
  vbat        real,
  mode        text not null,
  net         text not null,
  primary key (device_id, ts, boot, seq)
);
create index if not exists telemetry_device_ts on telemetry (device_id, ts desc);

create table if not exists events (
  device_id text not null,
  ts        timestamptz not null,
  kind      text not null,
  data      jsonb,
  primary key (device_id, ts, kind)
);

create table if not exists daily_summary (
  device_id   text not null,
  day         date not null,
  km          real,
  fuel_start  real,
  fuel_end    real,
  drive_min   integer,
  records     integer,
  primary key (device_id, day)
);

create table if not exists audit_log (
  id        bigserial primary key,
  at        timestamptz not null default now(),
  user_id   uuid,
  action    text not null,
  target    text,
  data      jsonb
);
create index if not exists audit_at on audit_log (at desc);

-- TimescaleDB (optional): partitions telemetry by time. Ignored when the extension is missing.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'timescaledb') then
    create extension if not exists timescaledb;
    perform create_hypertable('telemetry', 'ts', if_not_exists => true, migrate_data => true);
  end if;
exception when others then
  raise notice 'TimescaleDB not enabled: %', sqlerrm;
end $$;
