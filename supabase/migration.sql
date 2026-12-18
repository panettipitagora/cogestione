-- ============================================================================
-- LISTA 1 EN-CORE · MIGRAZIONE COMPLETA SUPABASE (POSTGRESQL + RLS)
-- Eseguire questo script nel SQL Editor di Supabase: https://supabase.com/dashboard
-- ============================================================================

-- 1. FUNZIONI HELPER SICURE PER DOMINIO E RUOLI
-- ----------------------------------------------------------------------------
create or replace function public.current_user_email()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(coalesce(auth.jwt() ->> 'email', ''));
$$;

create or replace function public.is_school_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null
     and public.current_user_email() like '%@panettipitagora.edu.it';
$$;

create or replace function public.is_untouchable_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.current_user_email() in (
    'diliso.danilo@panettipitagora.edu.it',
    'liseno.giulia@panettipitagora.edu.it',
    'lobefaro.fabiana@panettipitagora.edu.it',
    'chiapparino.davide@panettipitagora.edu.it',
    'naschetti.alessandro@panettipitagora.edu.it',
    'info@flowtarix.com'
  );
$$;

-- 2. TABELLA PROFILES (indicizzata per id e email)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  role text not null default 'studente' check (role in ('studente', 'docente')),
  sede text not null default '' check (sede in ('', 'Panetti', 'Pitagora')),
  classe text not null default '',
  is_staff boolean not null default false,
  arbitro_tornei text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_email_lower on public.profiles (lower(email));

create or replace function public.is_staff_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_untouchable_admin()
     or exists (
       select 1
       from public.profiles p
       where p.id = auth.uid()
         and p.is_staff = true
     );
$$;

create or replace function public.is_referee_for(disciplina_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_staff_user()
     or exists (
       select 1
       from public.profiles p
       where p.id = auth.uid()
         and disciplina_name = any(p.arbitro_tornei)
     );
$$;

-- Impedisce auto-promozioni di privilegi lato client su profiles
create or replace function public.guard_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.role() <> 'service_role' and not public.is_staff_user() then
    if tg_op = 'INSERT' then
      new.is_staff := public.is_untouchable_admin();
      new.arbitro_tornei := '{}';
    elsif tg_op = 'UPDATE' then
      new.is_staff := old.is_staff or public.is_untouchable_admin();
      new.arbitro_tornei := old.arbitro_tornei;
      new.email := old.email;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_guard_profile_privilege_escalation on public.profiles;
create trigger trg_guard_profile_privilege_escalation
before insert or update on public.profiles
for each row execute function public.guard_profile_privilege_escalation();

-- 3. TABELLE APPLICATIVE DEL PORTALE
-- ----------------------------------------------------------------------------
create table if not exists public.pre_roles (
  email text primary key,
  is_staff boolean not null default false,
  arbitro_tornei text[] not null default '{}',
  forced_role text not null default '' check (forced_role in ('', 'studente', 'docente')),
  sede_override text not null default '' check (sede_override in ('', 'Panetti', 'Pitagora')),
  classe_override text not null default '',
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.docenti (
  id text primary key,
  raw_name text not null,
  display_name text not null,
  aliases text[] not null default '{}',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.impostazioni_evento (
  id text primary key default 'evento',
  banner_attivo boolean not null default true,
  banner_titolo text not null default '',
  banner_testo text not null default '',
  banner_livello text not null default 'info' check (banner_livello in ('info', 'urgente')),
  regolamento_pdf_url text not null default '',
  giorno_evento smallint not null default 1 check (giorno_evento between 0 and 4),
  cineforum_drive_url text not null default '',
  demo_abilitate smallint not null default 0 check (demo_abilitate in (0, 1)),
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.lim_broadcasts (
  id text primary key default 'corrente',
  target_scope text not null default 'all' check (target_scope in ('all', 'classi', 'laboratori', 'specific_classes')),
  target_classes text[] not null default '{}',
  suono_nonce bigint not null default 0,
  urgenza_attiva boolean not null default false,
  urgenza_titolo text not null default '',
  urgenza_testo text not null default '',
  visibile boolean not null default true,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.attivita_classi (
  id text primary key,
  giorno smallint not null check (giorno in (1, 2, 3)),
  ora_inizio text not null,
  ora_fine text not null,
  titolo text not null,
  tipo_attivita text not null default '',
  colore text not null default '',
  luogo text not null,
  note text not null default '',
  classi text[] not null default '{}',
  visibile boolean not null default true,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.convocazioni_tornei (
  id text primary key,
  studente_nome text not null,
  classe text not null,
  squadra_nome text not null,
  disciplina text not null,
  clausola text not null default '',
  note text not null default '',
  giorno smallint not null check (giorno in (1, 2, 3)),
  ora_inizio text not null,
  ora_fine text not null,
  tutto_il_giorno boolean not null default false,
  campo text not null,
  visibile boolean not null default true,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.squadre_tornei (
  id text primary key,
  disciplina text not null,
  nome_squadra text not null,
  classe text not null,
  capitano text not null,
  membri text[] not null default '{}',
  giorno_default smallint not null check (giorno_default in (1, 2, 3)),
  ora_inizio_default text not null,
  ora_fine_default text not null,
  campo_default text not null,
  convocazioni_generate boolean not null default true,
  visibile boolean not null default true,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.tabelloni_tornei (
  id text primary key,
  disciplina text not null,
  titolo text not null default '',
  sede text not null default '',
  fascia text not null default '',
  formato text not null default 'eliminazione' check (formato in ('eliminazione', 'girone')),
  round_robin_mode text not null default '',
  total_teams integer not null,
  bracket_size integer not null,
  nodes jsonb not null default '[]'::jsonb,
  visibile boolean not null default true,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.partite_tornei (
  id text primary key,
  disciplina text not null,
  giorno smallint not null check (giorno in (1, 2, 3)),
  fase text not null,
  ora_inizio text not null,
  campo text not null,
  squadra_a text not null,
  classe_a text not null,
  squadra_b text not null,
  classe_b text not null,
  punteggio_a integer not null default 0,
  punteggio_b integer not null default 0,
  sets jsonb not null default '[]'::jsonb,
  set_corrente integer not null default 1,
  stato text not null default 'in_programma' check (stato in ('in_programma', 'live', 'conclusa')),
  note text not null default '',
  tabellone_id text not null default '',
  tabellone_node_id text not null default '',
  tabellone_titolo text not null default '',
  visibile boolean not null default true,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.olimpiadi_gare (
  id text primary key,
  titolo text not null,
  giorno smallint not null check (giorno in (1, 2, 3)),
  ora_inizio text not null,
  campo text not null,
  stato text not null default 'in_programma' check (stato in ('in_programma', 'live', 'conclusa')),
  atleti jsonb not null default '[]'::jsonb,
  vincitore_id text not null default '',
  vincitore_nome text not null default '',
  vincitore_classe text not null default '',
  note text not null default '',
  visibile boolean not null default true,
  updated_by text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.segnalazioni_docenti (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  email text not null,
  display_name text not null,
  note text not null default '',
  stato text not null default 'aperta' check (stato in ('aperta', 'risolta')),
  created_at timestamptz not null default now()
);

-- 4. ABILITAZIONE ROW LEVEL SECURITY (RLS) E POLICY
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.pre_roles enable row level security;
alter table public.docenti enable row level security;
alter table public.impostazioni_evento enable row level security;
alter table public.lim_broadcasts enable row level security;
alter table public.attivita_classi enable row level security;
alter table public.convocazioni_tornei enable row level security;
alter table public.squadre_tornei enable row level security;
alter table public.tabelloni_tornei enable row level security;
alter table public.partite_tornei enable row level security;
alter table public.olimpiadi_gare enable row level security;
alter table public.segnalazioni_docenti enable row level security;

-- PROFILES
drop policy if exists "profiles_select_own_or_staff" on public.profiles;
create policy "profiles_select_own_or_staff" on public.profiles
  for select using (
    auth.uid() = id or public.is_staff_user()
  );

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (
    public.is_school_user() and auth.uid() = id
  );

drop policy if exists "profiles_update_own_or_staff" on public.profiles;
create policy "profiles_update_own_or_staff" on public.profiles
  for update using (
    auth.uid() = id or public.is_staff_user()
  ) with check (
    auth.uid() = id or public.is_staff_user()
  );

drop policy if exists "profiles_delete_staff" on public.profiles;
create policy "profiles_delete_staff" on public.profiles
  for delete using (
    public.is_staff_user() and id <> auth.uid()
  );

-- PRE_ROLES
drop policy if exists "pre_roles_select_own_or_staff" on public.pre_roles;
create policy "pre_roles_select_own_or_staff" on public.pre_roles
  for select using (
    lower(email) = public.current_user_email() or public.is_staff_user()
  );

drop policy if exists "pre_roles_manage_staff" on public.pre_roles;
create policy "pre_roles_manage_staff" on public.pre_roles
  for all using (public.is_staff_user()) with check (public.is_staff_user());

-- DOCENTI
drop policy if exists "docenti_select_school" on public.docenti;
create policy "docenti_select_school" on public.docenti
  for select using (public.is_school_user() or public.is_staff_user());

drop policy if exists "docenti_manage_staff" on public.docenti;
create policy "docenti_manage_staff" on public.docenti
  for all using (public.is_staff_user()) with check (public.is_staff_user());

-- IMPOSTAZIONI EVENTO (pubblica in lettura per schermate login/LIM)
drop policy if exists "impostazioni_select_public" on public.impostazioni_evento;
create policy "impostazioni_select_public" on public.impostazioni_evento
  for select using (true);

drop policy if exists "impostazioni_manage_staff" on public.impostazioni_evento;
create policy "impostazioni_manage_staff" on public.impostazioni_evento
  for all using (public.is_staff_user()) with check (public.is_staff_user());

-- LIM BROADCASTS (lettura LIM, scrittura solo Intoccabili)
drop policy if exists "lim_select_public" on public.lim_broadcasts;
create policy "lim_select_public" on public.lim_broadcasts
  for select using (true);

drop policy if exists "lim_manage_untouchables" on public.lim_broadcasts;
create policy "lim_manage_untouchables" on public.lim_broadcasts
  for all using (public.is_untouchable_admin()) with check (public.is_untouchable_admin());

-- ATTIVITA, CONVOCAZIONI, SQUADRE (lettura pubblica visibile per LIM/studenti, scrittura Staff)
drop policy if exists "attivita_select_visible" on public.attivita_classi;
create policy "attivita_select_visible" on public.attivita_classi
  for select using (visibile = true or public.is_staff_user());

drop policy if exists "attivita_manage_staff" on public.attivita_classi;
create policy "attivita_manage_staff" on public.attivita_classi
  for all using (public.is_staff_user()) with check (public.is_staff_user());

drop policy if exists "convocazioni_select_visible" on public.convocazioni_tornei;
create policy "convocazioni_select_visible" on public.convocazioni_tornei
  for select using (visibile = true or public.is_staff_user());

drop policy if exists "convocazioni_manage_staff" on public.convocazioni_tornei;
create policy "convocazioni_manage_staff" on public.convocazioni_tornei
  for all using (public.is_staff_user()) with check (public.is_staff_user());

drop policy if exists "squadre_select_visible" on public.squadre_tornei;
create policy "squadre_select_visible" on public.squadre_tornei
  for select using (visibile = true or public.is_staff_user());

drop policy if exists "squadre_manage_staff" on public.squadre_tornei;
create policy "squadre_manage_staff" on public.squadre_tornei
  for all using (public.is_staff_user()) with check (public.is_staff_user());

-- TABELLONI, PARTITE, OLIMPIADI (lettura pubblica visibile, scrittura Staff o Arbitro della disciplina)
drop policy if exists "tabelloni_select_visible" on public.tabelloni_tornei;
create policy "tabelloni_select_visible" on public.tabelloni_tornei
  for select using (visibile = true or public.is_staff_user());

drop policy if exists "tabelloni_write_staff_or_referee" on public.tabelloni_tornei;
create policy "tabelloni_write_staff_or_referee" on public.tabelloni_tornei
  for insert with check (public.is_staff_user() or public.is_referee_for(disciplina));

drop policy if exists "tabelloni_update_staff_or_referee" on public.tabelloni_tornei;
create policy "tabelloni_update_staff_or_referee" on public.tabelloni_tornei
  for update using (public.is_staff_user() or public.is_referee_for(disciplina))
  with check (public.is_staff_user() or public.is_referee_for(disciplina));

drop policy if exists "tabelloni_delete_staff" on public.tabelloni_tornei;
create policy "tabelloni_delete_staff" on public.tabelloni_tornei
  for delete using (public.is_staff_user());

drop policy if exists "partite_select_visible" on public.partite_tornei;
create policy "partite_select_visible" on public.partite_tornei
  for select using (visibile = true or public.is_staff_user());

drop policy if exists "partite_write_staff_or_referee" on public.partite_tornei;
create policy "partite_write_staff_or_referee" on public.partite_tornei
  for insert with check (public.is_staff_user() or public.is_referee_for(disciplina));

drop policy if exists "partite_update_staff_or_referee" on public.partite_tornei;
create policy "partite_update_staff_or_referee" on public.partite_tornei
  for update using (public.is_staff_user() or public.is_referee_for(disciplina))
  with check (public.is_staff_user() or public.is_referee_for(disciplina));

drop policy if exists "partite_delete_staff_or_referee" on public.partite_tornei;
create policy "partite_delete_staff_or_referee" on public.partite_tornei
  for delete using (public.is_staff_user() or public.is_referee_for(disciplina));

drop policy if exists "olimpiadi_select_visible" on public.olimpiadi_gare;
create policy "olimpiadi_select_visible" on public.olimpiadi_gare
  for select using (visibile = true or public.is_staff_user());

drop policy if exists "olimpiadi_write_staff_or_referee" on public.olimpiadi_gare;
create policy "olimpiadi_write_staff_or_referee" on public.olimpiadi_gare
  for insert with check (public.is_staff_user() or public.is_referee_for('Olimpiadi'));

drop policy if exists "olimpiadi_update_staff_or_referee" on public.olimpiadi_gare;
create policy "olimpiadi_update_staff_or_referee" on public.olimpiadi_gare
  for update using (public.is_staff_user() or public.is_referee_for('Olimpiadi'))
  with check (public.is_staff_user() or public.is_referee_for('Olimpiadi'));

drop policy if exists "olimpiadi_delete_staff_or_referee" on public.olimpiadi_gare;
create policy "olimpiadi_delete_staff_or_referee" on public.olimpiadi_gare
  for delete using (public.is_staff_user() or public.is_referee_for('Olimpiadi'));

-- SEGNALAZIONI DOCENTI
drop policy if exists "segnalazioni_select_own_or_staff" on public.segnalazioni_docenti;
create policy "segnalazioni_select_own_or_staff" on public.segnalazioni_docenti
  for select using (auth.uid() = user_id or public.is_staff_user());

drop policy if exists "segnalazioni_insert_own" on public.segnalazioni_docenti;
create policy "segnalazioni_insert_own" on public.segnalazioni_docenti
  for insert with check (public.is_school_user() and auth.uid() = user_id);

drop policy if exists "segnalazioni_update_staff" on public.segnalazioni_docenti;
create policy "segnalazioni_update_staff" on public.segnalazioni_docenti
  for update using (public.is_staff_user()) with check (public.is_staff_user());

-- 5. DATI INIZIALI ESSENZIALI (SUPER-ADMIN + IMPOSTAZIONI + BROADCAST LIM)
-- ----------------------------------------------------------------------------
insert into public.impostazioni_evento (
  id, banner_attivo, banner_titolo, banner_testo, banner_livello,
  regolamento_pdf_url, giorno_evento, cineforum_drive_url, demo_abilitate, updated_by
) values (
  'evento',
  true,
  'Aggiornamento Campi Giorno 1',
  'Le sfide di Pallavolo del mattino si svolgono regolarmente in Palestra Centrale. Presentarsi 10 minuti prima al tavolo arbitri.',
  'urgente',
  'https://www.panettipitagora.edu.it/documenti/regolamento-tre-giorni-encore.pdf',
  1,
  'https://drive.google.com/drive/folders/1EfwH9-OzzN4CNyP3mF-sR1cLDyyxhVlP',
  0,
  'Staff Lista 1 EN-CORE'
) on conflict (id) do nothing;

insert into public.lim_broadcasts (
  id, target_scope, target_classes, suono_nonce, urgenza_attiva, urgenza_titolo, urgenza_testo, visibile, updated_by
) values (
  'corrente', 'all', '{}', 0, false, '', '', true, 'Staff Lista 1 EN-CORE'
) on conflict (id) do nothing;

insert into public.pre_roles (email, is_staff, arbitro_tornei, forced_role, updated_by) values
  ('diliso.danilo@panettipitagora.edu.it', true, '{}', '', 'system'),
  ('liseno.giulia@panettipitagora.edu.it', true, '{}', '', 'system'),
  ('lobefaro.fabiana@panettipitagora.edu.it', true, '{}', '', 'system'),
  ('chiapparino.davide@panettipitagora.edu.it', true, '{}', '', 'system'),
  ('naschetti.alessandro@panettipitagora.edu.it', true, '{}', '', 'system'),
  ('info@flowtarix.com', true, '{}', '', 'system')
on conflict (email) do update set is_staff = true;
