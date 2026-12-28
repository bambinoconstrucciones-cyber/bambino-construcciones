create table if not exists public.web_analytics_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.sessions (
  id uuid primary key,
  visitor_id uuid not null,
  started_at timestamptz not null default now(),
  referrer_host text check (referrer_host is null or length(referrer_host) <= 253),
  device_type text not null default 'unknown'
    check (device_type in ('mobile', 'desktop', 'tablet', 'unknown')),
  browser text not null default 'Unknown' check (length(browser) <= 80),
  operating_system text not null default 'Unknown' check (length(operating_system) <= 80),
  country text check (country is null or length(country) <= 100),
  city text check (city is null or length(city) <= 120)
);

create table if not exists public.page_views (
  id uuid primary key,
  session_id uuid not null references public.sessions (id) on delete cascade,
  page_path text not null check (length(page_path) between 1 and 500),
  page_title text not null default '' check (length(page_title) <= 200),
  created_at timestamptz not null default now()
);

create table if not exists public.analytics_events (
  id uuid primary key,
  session_id uuid not null references public.sessions (id) on delete cascade,
  event_type text not null check (event_type ~ '^[a-z][a-z0-9_]{0,49}$'),
  page_path text not null check (length(page_path) between 1 and 500),
  section_key text check (section_key is null or section_key ~ '^[a-z0-9_-]{1,80}$'),
  section_label text check (section_label is null or length(section_label) <= 100),
  button_key text check (button_key is null or button_key ~ '^[a-z0-9_-]{1,80}$'),
  button_label text check (button_label is null or length(button_label) <= 100),
  duration_seconds integer check (duration_seconds is null or duration_seconds between 0 and 86400),
  scroll_percent smallint check (scroll_percent is null or scroll_percent between 0 and 100),
  created_at timestamptz not null default now()
);

create table if not exists public.daily_statistics (
  stat_date date primary key,
  sessions bigint not null default 0 check (sessions >= 0),
  page_views bigint not null default 0 check (page_views >= 0),
  interactions bigint not null default 0 check (interactions >= 0),
  shares bigint not null default 0 check (shares >= 0),
  updated_at timestamptz not null default now()
);

create index if not exists web_sessions_started_at_idx on public.sessions (started_at);
create index if not exists web_sessions_visitor_started_at_idx on public.sessions (visitor_id, started_at);
create index if not exists web_page_views_created_at_idx on public.page_views (created_at);
create index if not exists web_page_views_session_id_idx on public.page_views (session_id);
create index if not exists web_page_views_path_created_at_idx on public.page_views (page_path, created_at);
create index if not exists web_analytics_events_created_at_idx on public.analytics_events (created_at);
create index if not exists web_analytics_events_session_id_idx on public.analytics_events (session_id);
create index if not exists web_analytics_events_path_created_at_idx on public.analytics_events (page_path, created_at);
create index if not exists web_analytics_events_section_idx on public.analytics_events (section_key, created_at);
create index if not exists web_analytics_events_button_idx on public.analytics_events (button_key, created_at);

alter table public.web_analytics_admins enable row level security;
alter table public.sessions enable row level security;
alter table public.page_views enable row level security;
alter table public.analytics_events enable row level security;
alter table public.daily_statistics enable row level security;

revoke all on public.web_analytics_admins, public.sessions, public.page_views,
  public.analytics_events, public.daily_statistics from public, anon, authenticated;
grant select on public.web_analytics_admins to authenticated;
grant select on public.sessions, public.page_views, public.analytics_events, public.daily_statistics to authenticated;
grant insert on public.sessions, public.page_views, public.analytics_events to anon;

create or replace function public.stamp_web_session_started_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.started_at := now();
  return new;
end;
$$;

create or replace function public.stamp_web_analytics_created_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists web_sessions_timestamp on public.sessions;
create trigger web_sessions_timestamp before insert on public.sessions
  for each row execute function public.stamp_web_session_started_at();
drop trigger if exists web_page_views_timestamp on public.page_views;
create trigger web_page_views_timestamp before insert on public.page_views
  for each row execute function public.stamp_web_analytics_created_at();
drop trigger if exists web_analytics_events_timestamp on public.analytics_events;
create trigger web_analytics_events_timestamp before insert on public.analytics_events
  for each row execute function public.stamp_web_analytics_created_at();
revoke all on function public.stamp_web_session_started_at() from public, anon, authenticated;
revoke all on function public.stamp_web_analytics_created_at() from public, anon, authenticated;

drop policy if exists "Web analytics admins can read their authorization" on public.web_analytics_admins;
create policy "Web analytics admins can read their authorization"
  on public.web_analytics_admins for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Anonymous visitors can create web sessions" on public.sessions;
create policy "Anonymous visitors can create web sessions"
  on public.sessions for insert to anon with check (true);
drop policy if exists "Only web admins can read sessions" on public.sessions;
create policy "Only web admins can read sessions"
  on public.sessions for select to authenticated
  using (public.bambino_is_store_owner() or exists (
    select 1 from public.web_analytics_admins as admin where admin.user_id = auth.uid()
  ));

drop policy if exists "Anonymous visitors can create page views" on public.page_views;
create policy "Anonymous visitors can create page views"
  on public.page_views for insert to anon with check (true);
drop policy if exists "Only web admins can read page views" on public.page_views;
create policy "Only web admins can read page views"
  on public.page_views for select to authenticated
  using (public.bambino_is_store_owner() or exists (
    select 1 from public.web_analytics_admins as admin where admin.user_id = auth.uid()
  ));

drop policy if exists "Anonymous visitors can create analytics events" on public.analytics_events;
create policy "Anonymous visitors can create analytics events"
  on public.analytics_events for insert to anon with check (true);
drop policy if exists "Only web admins can read analytics events" on public.analytics_events;
create policy "Only web admins can read analytics events"
  on public.analytics_events for select to authenticated
  using (public.bambino_is_store_owner() or exists (
    select 1 from public.web_analytics_admins as admin where admin.user_id = auth.uid()
  ));

drop policy if exists "Only web admins can read daily statistics" on public.daily_statistics;
create policy "Only web admins can read daily statistics"
  on public.daily_statistics for select to authenticated
  using (public.bambino_is_store_owner() or exists (
    select 1 from public.web_analytics_admins as admin where admin.user_id = auth.uid()
  ));

create or replace function public.update_web_daily_statistics()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_stat_date date;
  v_sessions bigint := 0;
  v_page_views bigint := 0;
  v_interactions bigint := 0;
  v_shares bigint := 0;
begin
  if tg_table_name = 'sessions' then
    v_stat_date := (new.started_at at time zone 'America/Argentina/Buenos_Aires')::date;
    v_sessions := 1;
  elsif tg_table_name = 'page_views' then
    v_stat_date := (new.created_at at time zone 'America/Argentina/Buenos_Aires')::date;
    v_page_views := 1;
  else
    v_stat_date := (new.created_at at time zone 'America/Argentina/Buenos_Aires')::date;
    if new.event_type not in ('section_view', 'section_engagement', 'page_engagement', 'scroll_depth') then
      v_interactions := 1;
    end if;
    if new.event_type = 'share_completed' then
      v_shares := 1;
    end if;
  end if;

  insert into public.daily_statistics (stat_date, sessions, page_views, interactions, shares, updated_at)
  values (v_stat_date, v_sessions, v_page_views, v_interactions, v_shares, now())
  on conflict (stat_date) do update set
    sessions = public.daily_statistics.sessions + excluded.sessions,
    page_views = public.daily_statistics.page_views + excluded.page_views,
    interactions = public.daily_statistics.interactions + excluded.interactions,
    shares = public.daily_statistics.shares + excluded.shares,
    updated_at = now();
  return new;
end;
$$;

drop trigger if exists web_sessions_daily_statistics on public.sessions;
create trigger web_sessions_daily_statistics after insert on public.sessions
  for each row execute function public.update_web_daily_statistics();
drop trigger if exists web_page_views_daily_statistics on public.page_views;
create trigger web_page_views_daily_statistics after insert on public.page_views
  for each row execute function public.update_web_daily_statistics();
drop trigger if exists web_analytics_events_daily_statistics on public.analytics_events;
create trigger web_analytics_events_daily_statistics after insert on public.analytics_events
  for each row execute function public.update_web_daily_statistics();
revoke all on function public.update_web_daily_statistics() from public, anon, authenticated;

create or replace function public.get_web_analytics(p_start_at timestamptz, p_end_at timestamptz)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null or not (
    public.bambino_is_store_owner()
    or exists (select 1 from public.web_analytics_admins as admin where admin.user_id = auth.uid())
  ) then
    raise insufficient_privilege using message = 'Este usuario no está autorizado para consultar las estadísticas web.';
  end if;
  if p_start_at is null or p_end_at is null or p_end_at <= p_start_at then
    raise invalid_parameter_value using message = 'El rango de fechas de estadísticas no es válido.';
  end if;

  with range_sessions as (
    select s.id, s.visitor_id, s.started_at, s.device_type, s.browser,
      s.operating_system, s.country, s.city, s.referrer_host
    from public.sessions as s
    where s.started_at >= p_start_at and s.started_at < p_end_at
  ),
  first_sessions as (
    select s.visitor_id, min(s.started_at) as first_started_at
    from public.sessions as s
    group by s.visitor_id
  ),
  range_views as (
    select v.id, v.session_id, v.page_path, v.page_title, v.created_at, s.visitor_id
    from public.page_views as v
    join range_sessions as s on s.id = v.session_id
    where v.created_at >= p_start_at and v.created_at < p_end_at
  ),
  range_events as (
    select e.id, e.session_id, e.event_type, e.page_path, e.section_key, e.section_label,
      e.button_key, e.button_label, e.duration_seconds, e.scroll_percent, e.created_at
    from public.analytics_events as e
    join range_sessions as s on s.id = e.session_id
    where e.created_at >= p_start_at and e.created_at < p_end_at
  ),
  activity as (
    select session_id, max(created_at) as last_seen_at
    from (
      select v.session_id, v.created_at from public.page_views as v
      where v.created_at >= now() - interval '5 minutes'
      union all
      select e.session_id, e.created_at from public.analytics_events as e
      where e.created_at >= now() - interval '5 minutes'
        and e.event_type not in ('section_view', 'section_engagement', 'page_engagement')
    ) as recent
    group by session_id
  ),
  summary as (
    select
      (select count(distinct visitor_id) from range_sessions) as visitors,
      (select count(*) from range_sessions) as visits,
      (select count(*) from range_views) as page_views,
      coalesce((select count(*)::numeric from range_views)
        / nullif((select count(*) from range_sessions), 0), 0) as pages_per_visit,
      coalesce((select sum(duration_seconds)::numeric from range_events where event_type = 'page_engagement')
        / nullif((select count(*) from range_sessions), 0), 0) as avg_seconds,
      (select count(distinct s.visitor_id) from range_sessions as s
        join first_sessions as f on f.visitor_id = s.visitor_id
        where f.first_started_at >= p_start_at) as new_visitors,
      (select count(distinct s.visitor_id) from range_sessions as s
        join first_sessions as f on f.visitor_id = s.visitor_id
        where f.first_started_at < p_start_at) as returning_visitors,
      (select count(*) from range_events
        where event_type not in ('section_view', 'section_engagement', 'page_engagement', 'scroll_depth')) as interactions,
      (select count(*) from range_events where event_type = 'share_click') as share_clicks,
      (select count(*) from range_events where event_type = 'share_completed') as shares,
      (select count(distinct section_key) from range_events where event_type = 'section_view') as sections_seen,
      (select count(*) from activity where last_seen_at >= now() - interval '5 minutes') as online_now
  ),
  daily_visits as (
    select (started_at at time zone 'America/Argentina/Buenos_Aires')::date as day,
      count(*) as visits, count(distinct visitor_id) as visitors
    from range_sessions group by 1
  ),
  daily_axis as (
    select generate_series(
      (p_start_at at time zone 'America/Argentina/Buenos_Aires')::date::timestamp,
      ((p_end_at - interval '1 microsecond') at time zone 'America/Argentina/Buenos_Aires')::date::timestamp,
      interval '1 day'
    )::date as day
  ),
  daily as (
    select axis.day, coalesce(traffic.visits, 0) as visits, coalesce(traffic.visitors, 0) as visitors
    from daily_axis as axis left join daily_visits as traffic using (day)
  ),
  weekly as (
    select date_trunc('week', started_at at time zone 'America/Argentina/Buenos_Aires')::date as week,
      count(*) as visits, count(distinct visitor_id) as visitors
    from range_sessions group by 1
  ),
  monthly as (
    select date_trunc('month', started_at at time zone 'America/Argentina/Buenos_Aires')::date as month,
      count(*) as visits, count(distinct visitor_id) as visitors
    from range_sessions group by 1
  ),
  traffic_hours as (
    select extract(hour from started_at at time zone 'America/Argentina/Buenos_Aires')::integer as hour,
      count(*) as visits
    from range_sessions group by 1
  ),
  traffic_weekdays as (
    select extract(isodow from started_at at time zone 'America/Argentina/Buenos_Aires')::integer as day_number,
      count(*) as visits
    from range_sessions group by 1
  ),
  page_engagement as (
    select page_path, sum(duration_seconds)::numeric as total_seconds
    from range_events where event_type = 'page_engagement'
    group by page_path
  ),
  pages as (
    select v.page_path as path, max(v.page_title) as title, count(*) as views,
      count(distinct v.visitor_id) as visitors,
      coalesce(max(e.total_seconds) / nullif(count(*), 0), 0) as avg_seconds,
      (select count(*) from range_events as interaction
        where interaction.page_path = v.page_path
          and interaction.event_type not in ('section_view', 'section_engagement', 'page_engagement', 'scroll_depth')) as interactions
    from range_views as v
    left join page_engagement as e on e.page_path = v.page_path
    group by v.page_path order by views desc, v.page_path limit 100
  ),
  sections as (
    select page_path as path, section_key as key, max(section_label) as label,
      count(*) filter (where event_type = 'section_view') as views,
      coalesce(sum(duration_seconds) filter (where event_type = 'section_engagement'), 0) as seconds
    from range_events where section_key is not null
    group by page_path, section_key
    order by views desc, seconds desc
    limit 50
  ),
  buttons as (
    select button_key as key, max(button_label) as label, count(*) as clicks
    from range_events
    where button_key is not null
      and event_type not in ('section_view', 'section_engagement', 'page_engagement', 'scroll_depth')
    group by button_key order by clicks desc limit 30
  ),
  scroll_depth as (
    select scroll_percent as percent, count(*) as reaches
    from range_events where event_type = 'scroll_depth' and scroll_percent is not null
    group by scroll_percent
  ),
  devices as (
    select device_type as label, count(*) as count from range_sessions group by device_type order by count desc
  ),
  browsers as (
    select browser as label, count(*) as count from range_sessions group by browser order by count desc
  ),
  operating_systems as (
    select operating_system as label, count(*) as count from range_sessions group by operating_system order by count desc
  ),
  sources as (
    select coalesce(referrer_host, 'Directo') as label, count(*) as count
    from range_sessions group by 1 order by count desc limit 20
  ),
  locations as (
    select concat_ws(', ', country, city) as label, count(*) as count
    from range_sessions where country is not null or city is not null
    group by country, city order by count desc limit 20
  ),
  live_rows as (
    select v.created_at as at, v.page_path as path, 'page_view'::text as action,
      v.page_title as detail
    from public.page_views as v
    where v.created_at >= now() - interval '30 minutes'
    union all
    select e.created_at as at, e.page_path as path, e.event_type as action,
      coalesce(e.button_label, e.section_label, e.button_key, e.section_key, e.event_type) as detail
    from public.analytics_events as e
    where e.created_at >= now() - interval '30 minutes'
      and e.event_type not in ('section_engagement', 'page_engagement', 'scroll_depth')
  ),
  live_activity as (
    select * from live_rows order by at desc limit 30
  )
  select jsonb_build_object(
    'summary', (select jsonb_build_object(
      'visitors', visitors, 'visits', visits, 'pageViews', page_views,
      'pagesPerVisit', pages_per_visit, 'avgSeconds', avg_seconds,
      'newVisitorPercent', coalesce(new_visitors::numeric * 100 / nullif(visitors, 0), 0),
      'returningVisitorPercent', coalesce(returning_visitors::numeric * 100 / nullif(visitors, 0), 0),
      'interactions', interactions, 'shareClicks', share_clicks, 'shares', shares,
      'sectionsSeen', sections_seen, 'onlineNow', online_now
    ) from summary),
    'daily', coalesce((select jsonb_agg(jsonb_build_object(
      'date', to_char(day, 'YYYY-MM-DD'), 'label', to_char(day, 'DD/MM'),
      'visits', visits, 'visitors', visitors
    ) order by day) from daily), '[]'::jsonb),
    'weekly', coalesce((select jsonb_agg(jsonb_build_object(
      'date', to_char(week, 'YYYY-MM-DD'), 'label', to_char(week, 'DD/MM'),
      'visits', visits, 'visitors', visitors
    ) order by week) from weekly), '[]'::jsonb),
    'monthly', coalesce((select jsonb_agg(jsonb_build_object(
      'date', to_char(month, 'YYYY-MM-DD'), 'label', to_char(month, 'MM/YYYY'),
      'visits', visits, 'visitors', visitors
    ) order by month) from monthly), '[]'::jsonb),
    'trafficHours', coalesce((select jsonb_agg(jsonb_build_object(
      'hour', hour, 'visits', visits
    ) order by hour) from traffic_hours), '[]'::jsonb),
    'trafficWeekdays', coalesce((select jsonb_agg(jsonb_build_object(
      'day', day_number,
      'label', case day_number
        when 1 then 'Lun' when 2 then 'Mar' when 3 then 'Mié' when 4 then 'Jue'
        when 5 then 'Vie' when 6 then 'Sáb' when 7 then 'Dom' end,
      'visits', visits
    ) order by day_number) from traffic_weekdays), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(jsonb_build_object(
      'path', path, 'title', title, 'views', views, 'visitors', visitors,
      'avgSeconds', avg_seconds, 'interactions', interactions
    ) order by views desc, path) from pages), '[]'::jsonb),
    'sections', coalesce((select jsonb_agg(jsonb_build_object(
      'path', path, 'key', key, 'label', label, 'views', views, 'seconds', seconds
    ) order by views desc, seconds desc) from sections), '[]'::jsonb),
    'buttons', coalesce((select jsonb_agg(jsonb_build_object(
      'key', key, 'label', label, 'clicks', clicks
    ) order by clicks desc) from buttons), '[]'::jsonb),
    'scrollDepth', coalesce((select jsonb_agg(jsonb_build_object(
      'percent', percent, 'reaches', reaches
    ) order by percent) from scroll_depth), '[]'::jsonb),
    'devices', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'count', count) order by count desc) from devices), '[]'::jsonb),
    'browsers', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'count', count) order by count desc) from browsers), '[]'::jsonb),
    'operatingSystems', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'count', count) order by count desc) from operating_systems), '[]'::jsonb),
    'sources', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'count', count) order by count desc) from sources), '[]'::jsonb),
    'locations', coalesce((select jsonb_agg(jsonb_build_object('label', label, 'count', count) order by count desc) from locations), '[]'::jsonb),
    'liveActivity', coalesce((select jsonb_agg(jsonb_build_object(
      'at', at, 'path', path, 'action', action, 'detail', detail
    ) order by at desc) from live_activity), '[]'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_web_analytics(timestamptz, timestamptz) from public, anon;
grant execute on function public.get_web_analytics(timestamptz, timestamptz) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'page_views'
    ) then
      alter publication supabase_realtime add table public.page_views;
    end if;
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'analytics_events'
    ) then
      alter publication supabase_realtime add table public.analytics_events;
    end if;
  end if;
end
$$;
