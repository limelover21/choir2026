-- ═══════════════════════════════════════════════════════════════
--  기관별 찬양대회 심사 - Supabase 설치 SQL
--  Supabase 대시보드 > SQL Editor 에 전체를 붙여넣고 RUN 을 누르세요.
--  맨 아래 결과 표에 관리자 코드와 심사위원 코드가 나옵니다. (꼭 적어 두세요)
--
--  보안 방식: 표(table)는 아무도 직접 읽고 쓸 수 없게 잠그고,
--  아래 함수들만 코드(비밀번호)를 확인한 뒤 읽기·쓰기를 허락합니다.
-- ═══════════════════════════════════════════════════════════════

create extension if not exists pgcrypto;

drop table if exists cc_scores, cc_judges, cc_settings cascade;

create table cc_settings (
  id          int primary key default 1 check (id = 1),
  admin_code  text not null,
  teams       text[] not null default array['주일학교','중고나라','청년회','한나','바나바','뵈뵈'],
  tie         text[] not null default array['music','delivery','teamwork','stage','theme'],
  ai          jsonb,
  closed      boolean not null default false,   -- true 이면 심사 마감(제출 불가)
  updated_at  timestamptz not null default now()
);

create table cc_judges (
  idx   int primary key check (idx between 0 and 5),  -- idx 번 기관의 심사위원
  code  text not null unique
);

create table cc_scores (
  judge     int not null references cc_judges(idx),
  team      int not null check (team between 0 and 5),
  music     numeric(3,1) not null check (music    between 0 and 25),
  delivery  numeric(3,1) not null check (delivery between 0 and 25),
  teamwork  numeric(3,1) not null check (teamwork between 0 and 20),
  stage     numeric(3,1) not null check (stage    between 0 and 20),
  theme     numeric(3,1) not null check (theme    between 0 and 10),
  submitted_at timestamptz not null default now(),
  primary key (judge, team),
  check (judge <> team)                       -- 자기 기관은 심사 불가
);

alter table cc_settings enable row level security;
alter table cc_judges   enable row level security;
alter table cc_scores   enable row level security;
revoke all on cc_settings, cc_judges, cc_scores from anon, authenticated;

-- 6자리 숫자 코드 만들기
create or replace function cc_rand_code(n int) returns text language sql volatile as $$
  select string_agg((floor(random()*10))::int::text, '') from generate_series(1, n)
$$;

insert into cc_settings (admin_code) values (upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8)));
insert into cc_judges (idx, code)
  select i, cc_rand_code(6) from generate_series(0, 5) i;

-- 관리자 코드 확인
create or replace function cc_is_admin(p_admin text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from cc_settings where id = 1 and admin_code = upper(trim(p_admin)))
$$;

-- ── 심사위원용 ─────────────────────────────────────────────
create or replace function judge_login(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare j int;
begin
  select idx into j from cc_judges where code = trim(p_code);
  if j is null then raise exception '접속 코드가 맞지 않습니다'; end if;
  return jsonb_build_object(
    'judge', j,
    'teams', (select to_jsonb(teams) from cc_settings where id = 1),
    'closed', (select closed from cc_settings where id = 1),
    'scores', coalesce((select jsonb_agg(to_jsonb(s) - 'judge') from cc_scores s where s.judge = j), '[]'::jsonb)
  );
end $$;

create or replace function judge_submit(p_code text, p_team int, p_music numeric, p_delivery numeric,
                                        p_teamwork numeric, p_stage numeric, p_theme numeric) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare j int;
begin
  select idx into j from cc_judges where code = trim(p_code);
  if j is null then raise exception '접속 코드가 맞지 않습니다'; end if;
  if (select closed from cc_settings where id = 1) then raise exception '심사가 마감되었습니다'; end if;
  if p_team = j then raise exception '본인 기관은 심사할 수 없습니다'; end if;
  if p_team not between 0 and 5 then raise exception '기관 번호가 잘못되었습니다'; end if;
  if p_music not between 0 and 25 or p_delivery not between 0 and 25 or p_teamwork not between 0 and 20
     or p_stage not between 0 and 20 or p_theme not between 0 and 10 then
    raise exception '배점을 넘는 점수가 있습니다';
  end if;
  if exists (select 1 from cc_scores where judge = j and team = p_team) then
    raise exception '이미 제출한 심사표입니다. 수정은 집계 담당자에게 요청하세요';
  end if;
  insert into cc_scores (judge, team, music, delivery, teamwork, stage, theme)
  values (j, p_team, p_music, p_delivery, p_teamwork, p_stage, p_theme);
  return judge_login(p_code);
end $$;

-- ── 관리자용 ───────────────────────────────────────────────
create or replace function admin_get(p_admin text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not cc_is_admin(p_admin) then raise exception '관리자 코드가 맞지 않습니다'; end if;
  return (select jsonb_build_object(
    'teams', to_jsonb(s.teams), 'tie', to_jsonb(s.tie), 'ai', s.ai, 'closed', s.closed,
    'judges', (select jsonb_agg(jsonb_build_object('idx', idx, 'code', code) order by idx) from cc_judges),
    'scores', coalesce((select jsonb_agg(to_jsonb(x) order by x.submitted_at) from cc_scores x), '[]'::jsonb)
  ) from cc_settings s where s.id = 1);
end $$;

create or replace function admin_save_settings(p_admin text, p_teams text[], p_tie text[]) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not cc_is_admin(p_admin) then raise exception '관리자 코드가 맞지 않습니다'; end if;
  if array_length(p_teams, 1) <> 6 then raise exception '기관은 6개여야 합니다'; end if;
  update cc_settings set teams = p_teams, tie = p_tie, updated_at = now() where id = 1;
  return admin_get(p_admin);
end $$;

create or replace function admin_set_ai(p_admin text, p_ai jsonb) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not cc_is_admin(p_admin) then raise exception '관리자 코드가 맞지 않습니다'; end if;
  update cc_settings set ai = p_ai, updated_at = now() where id = 1;
  return admin_get(p_admin);
end $$;

create or replace function admin_set_closed(p_admin text, p_closed boolean) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not cc_is_admin(p_admin) then raise exception '관리자 코드가 맞지 않습니다'; end if;
  update cc_settings set closed = p_closed, updated_at = now() where id = 1;
  return admin_get(p_admin);
end $$;

-- 심사표 1장 되돌리기 (심사위원이 다시 입력할 수 있게 됨)
create or replace function admin_reopen(p_admin text, p_judge int, p_team int) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not cc_is_admin(p_admin) then raise exception '관리자 코드가 맞지 않습니다'; end if;
  delete from cc_scores where judge = p_judge and team = p_team;
  return admin_get(p_admin);
end $$;

-- 리허설용 예시 점수 / 전체 초기화
create or replace function admin_demo(p_admin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not cc_is_admin(p_admin) then raise exception '관리자 코드가 맞지 않습니다'; end if;
  insert into cc_scores (judge, team, music, delivery, teamwork, stage, theme)
  select j, t, round(least(25, 16 + random()*9)), round(least(25, 16 + random()*9)),
               round(least(20, 13 + random()*7)), round(least(20, 13 + random()*7)), round(least(10, 6 + random()*4))
  from generate_series(0,5) j, generate_series(0,5) t where j <> t
  on conflict do nothing;
  return admin_get(p_admin);
end $$;

create or replace function admin_reset(p_admin text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
begin
  if not cc_is_admin(p_admin) then raise exception '관리자 코드가 맞지 않습니다'; end if;
  delete from cc_scores where true;
  update cc_settings set ai = null, closed = false, updated_at = now() where id = 1;
  return admin_get(p_admin);
end $$;

-- 함수만 공개 (표는 잠긴 상태 유지)
revoke all on function cc_rand_code(int), cc_is_admin(text) from public, anon, authenticated;
grant execute on function judge_login(text), judge_submit(text,int,numeric,numeric,numeric,numeric,numeric),
  admin_get(text), admin_save_settings(text,text[],text[]), admin_set_ai(text,jsonb),
  admin_set_closed(text,boolean), admin_reopen(text,int,int), admin_demo(text), admin_reset(text)
  to anon;

-- ★ 여기 나오는 코드를 꼭 적어 두세요 ★
select '관리자' as 구분, admin_code as 코드 from cc_settings
union all
select (idx + 1) || '번 기관 심사위원', code from cc_judges;
