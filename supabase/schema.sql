create extension if not exists "pgcrypto";
create table if not exists profiles (id uuid primary key references auth.users(id) on delete cascade, display_name text, is_admin boolean not null default false, created_at timestamptz not null default now());
create table if not exists contents (id uuid primary key default gen_random_uuid(), tmdb_id integer unique not null, type text not null check (type in ('movie','tv')), title text not null, original_title text, overview text not null default '', poster_url text, backdrop_url text, release_date date, rating numeric(3,1) not null default 0, genres text[] not null default '{}', director text not null default '', "cast" text[] not null default '{}', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table if not exists likes (user_id uuid references profiles(id) on delete cascade, content_id uuid references contents(id) on delete cascade, created_at timestamptz not null default now(), primary key (user_id, content_id));
create table if not exists comments (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, content_id uuid not null references contents(id) on delete cascade, body text not null check (char_length(body) between 1 and 500), created_at timestamptz not null default now());
create table if not exists content_requests (id uuid primary key default gen_random_uuid(), requested_by uuid references profiles(id) on delete set null, tmdb_id integer not null, type text not null check (type in ('movie','tv')), payload jsonb not null default '{}', status text not null default 'pending' check (status in ('pending','approved','rejected')), created_at timestamptz not null default now());
create table if not exists content_events (id bigint generated always as identity primary key, user_id uuid references profiles(id) on delete set null, content_id uuid references contents(id) on delete set null, event_type text not null, metadata jsonb not null default '{}', created_at timestamptz not null default now());
create table if not exists integration_logs (id bigint generated always as identity primary key, service text not null, operation text not null, content_id uuid references contents(id) on delete set null, status text not null, error_message text, created_at timestamptz not null default now());
create index if not exists contents_type_rating_idx on contents(type, rating desc);
create index if not exists contents_genres_idx on contents using gin(genres);
create index if not exists comments_content_idx on comments(content_id, created_at desc);
alter table integration_logs enable row level security; alter table content_events enable row level security;
alter table profiles enable row level security; alter table contents enable row level security; alter table likes enable row level security; alter table comments enable row level security; alter table content_requests enable row level security;
drop policy if exists "Public can read contents" on contents;
drop policy if exists "Users manage own likes" on likes;
drop policy if exists "Public can read comments" on comments;
drop policy if exists "Users create own comments" on comments;
drop policy if exists "Users delete own comments" on comments;
create policy "Public can read contents" on contents for select using (true);
create policy "Users manage own likes" on likes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Public can read comments" on comments for select using (true);
create policy "Users create own comments" on comments for insert with check (auth.uid() = user_id);
create policy "Users delete own comments" on comments for delete using (auth.uid() = user_id);
insert into contents (tmdb_id,type,title,overview,poster_url,backdrop_url,release_date,rating,genres,director,"cast") values
(950387,'movie','A Minecraft Movie','상상력이 현실이 되는 세계에서 펼쳐지는 신나는 모험.','https://image.tmdb.org/t/p/w500/yFHHfHcUgGAxziLSTWQPm0g7M2e.jpg','https://image.tmdb.org/t/p/original/2Nti3gYAX4070q2zZTzKA5EoB.jpg','2025-03-26',7.1,array['모험','판타지','코미디'],'Jared Hess',array['Jack Black','Jason Momoa'])
on conflict (tmdb_id) do nothing;

-- Community posts (requests, reviews, watch links). Accessed only through the backend service role.
create table if not exists community_posts (id uuid primary key default gen_random_uuid(), user_id uuid not null references profiles(id) on delete cascade, kind text not null check (kind in ('free','request','review','link')), work_title text not null default '', title text not null check (char_length(title) between 1 and 100), body text not null check (char_length(body) between 1 and 2000), url text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create index if not exists community_posts_created_idx on community_posts(created_at desc);
alter table community_posts enable row level security;

-- Existing databases: allow the 'free' kind.
alter table community_posts drop constraint if exists community_posts_kind_check;
alter table community_posts add constraint community_posts_kind_check check (kind in ('free','request','review','link'));

-- Notices (admin-only, pinned first by the API).
alter table community_posts drop constraint if exists community_posts_kind_check;
alter table community_posts add constraint community_posts_kind_check check (kind in ('notice','free','request','review','link'));
