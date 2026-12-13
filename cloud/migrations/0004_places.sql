-- Place names for positions (reverse geocoding cache). One row per ~110 m grid cell; kept forever.
create table if not exists places (
  key        text primary key,          -- "lat,lon" rounded to 3 decimals
  short_name text not null,             -- "KN 5 Rd, Kimihurura"
  full_name  text not null,             -- full address line from the geocoder
  source     text not null,             -- which geocoder answered
  created_at timestamptz not null default now()
);
