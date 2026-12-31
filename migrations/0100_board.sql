create table branch (
  id text primary key,
  workspace_id text not null unique references organization(id) on delete cascade,
  place text not null default '',
  lat real not null, lon real not null,
  time_zone text not null,
  road_mph real not null default 30,
  load_minutes real not null default 20,
  clean_minutes real not null default 45,
  rain_chance real not null default 50,
  downwind_angle real not null default 45,
  forecast_source text not null default 'nws',
  -- Only in sample workspaces: how far their clock runs from the real one, in milliseconds.
  clock_shift integer not null default 0,
  sample_step integer not null default 0,
  alert_email text not null default '',
  alerted text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create table product (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  name text not null, reg_no text not null default '', label_date text not null default '', label_link text not null default '',
  file_id text,
  limits text not null default '{}', hurts text not null default '[]', checks text not null default '[]',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index product_ws on product (workspace_id);
create table field (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  name text not null, grower text not null default '', lat real not null, lon real not null, acres real not null, crop text not null,
  neighbors text not null default '[]', boundary text, grid text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index field_ws on field (workspace_id);
create table rig (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  name text not null, operator text not null default '', phone text not null default '',
  acres_per_hour real not null, day_start integer not null default 360, day_end integer not null default 1200,
  lat real, lon real, at_time integer,
  tank text not null default '[]', cleaned integer not null default 1,
  off integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index rig_ws on rig (workspace_id);
create table job (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  number text not null default '', field_id text not null references field(id), products text not null, acres real not null, acres_done real not null default 0,
  rate text not null default '', note text not null default '',
  ready integer, due integer, priority integer not null default 2,
  state text not null default 'open' check (state in ('open', 'started', 'done', 'cancelled')),
  pinned text, rigs text not null default '[]', held_until integer, held_why text not null default '',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index job_ws on job (workspace_id, state);
create table plan (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  state text not null check (state in ('draft', 'sent', 'old')),
  made integer not null, made_by text not null, days text not null, visits text not null, left_out text not null, changes text not null default '[]', issued integer,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index plan_ws on plan (workspace_id, state);
create table forecast (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  cell text not null, source text not null, issued integer not null, fetched integer not null, hours text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  unique (workspace_id, cell)
);
-- One row for each time a rig sprayed. Everything needed is copied in, so a later edit elsewhere can't change a record.
create table record (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  job_id text, rig_id text,
  started integer not null, ended integer, acres real,
  operator text not null, license text not null,
  readings text not null, checked text not null default '[]', forecast text, details text not null,
  stopped_why text not null default '', nozzle text not null default '', corrections text not null default '[]',
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index record_ws on record (workspace_id, started);
create table cleanout (
  id text primary key,
  workspace_id text not null references organization(id) on delete cascade,
  rig_id text not null, rig_name text not null, done_at integer not null, done_by text not null, method text not null, was text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
create index cleanout_ws on cleanout (workspace_id, done_at);
