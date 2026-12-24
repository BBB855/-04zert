drop table if exists server_players, servers, profiles cascade;

create table profiles (  -- тек Edge Function жазады
  id uuid primary key references auth.users on delete cascade,
  steam_id text unique not null,
  name text not null,
  avatar text,
  hours int,
  kd numeric(4,2),
  faceit_elo int,
  rating int not null default 1000
);
create table servers (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique default auth.uid() references profiles on delete cascade,
  map text not null check (map in ('de_dust2','de_mirage','de_inferno','de_nuke','de_ancient')),
  size int not null check (size in (1,2,5)),
  status text not null default 'pending' check (status in ('pending','starting','running','error')),
  address text,
  created_at timestamptz not null default now()
);
create table server_players (
  user_id uuid primary key default auth.uid() references profiles on delete cascade,
  server_id uuid not null references servers on delete cascade,
  joined_at timestamptz not null default now()
);
alter table profiles enable row level security;
alter table servers enable row level security;
alter table server_players enable row level security;
create policy p_read on profiles for select using (true);
create policy s_read on servers for select using (true);
create policy s_add on servers for insert to authenticated
  with check (owner = auth.uid() and status = 'pending' and address is null);
create policy s_del on servers for delete to authenticated using (owner = auth.uid());
create policy sp_read on server_players for select using (true);
create policy sp_add on server_players for insert to authenticated with check (user_id = auth.uid());
create policy sp_del on server_players for delete to authenticated using (user_id = auth.uid());

create function check_room() returns trigger language plpgsql security definer set search_path = public as $$
declare cap int;
begin
  select size * 2 into cap from servers where id = new.server_id for update;
  if (select count(*) from server_players where server_id = new.server_id) >= cap then
    raise exception 'Бөлме толы';
  end if;
  return new;
end $$;
create trigger room_limit before insert on server_players for each row execute function check_room();
