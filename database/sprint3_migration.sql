-- =====================================================================
-- BugaReport - Migracion Sprint 3
-- Ejecutar UNA vez en Supabase > SQL Editor. Es idempotente.
-- Si no se ejecuta, el panel admin sigue funcionando con localStorage
-- (modo respaldo), pero la app movil no podra guardar calificaciones,
-- reaperturas, solicitudes ni leer comunicados/intervenciones.
-- =====================================================================

-- ---------- HU1: resultados de analisis IA ----------
create table if not exists public.ai_analyses (
  id               uuid primary key default gen_random_uuid(),
  incident_id      uuid references public.incidents(id) on delete cascade,
  label            text not null,                 -- hueco | grieta | deterioro | sin_dano
  confidence       numeric(5,2) not null,         -- 0-100
  severity_suggested text not null,               -- baja | media | alta | critico
  detections       jsonb default '[]'::jsonb,
  decision         text not null default 'pendiente', -- pendiente | aceptada | modificada | rechazada
  final_label      text,
  final_severity   text,
  decided_by       text,
  decided_at       timestamptz,
  created_at       timestamptz not null default now()
);

-- ---------- HU5 / HU11: logs de sistema y anomalias ----------
create table if not exists public.system_logs (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  source     text not null,          -- mobile | admin | ai-service
  component  text,
  operation  text,                   -- sync | auth | realtime | upload | backup | render ...
  level      text not null default 'error', -- info | warn | error
  message    text,
  meta       jsonb default '{}'::jsonb   -- NUNCA tokens, contrasenas ni datos personales
);

create table if not exists public.anomaly_events (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind       text not null,          -- spike_reportes | auth_fallida | solicitudes_anormales
  severity   text not null default 'media',
  detail     jsonb default '{}'::jsonb,
  reviewed   boolean not null default false
);

-- ---------- HU7: satisfaccion ----------
create table if not exists public.incident_ratings (
  id          uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  user_id     uuid not null,
  rating      smallint not null check (rating between 1 and 5),
  comment     text,
  created_at  timestamptz not null default now(),
  unique (incident_id, user_id)       -- evita evaluaciones duplicadas
);

-- ---------- HU8: reapertura ----------
create table if not exists public.reopen_requests (
  id            uuid primary key default gen_random_uuid(),
  incident_id   uuid not null references public.incidents(id) on delete cascade,
  user_id       uuid not null,
  justification text not null,
  evidence_urls text[] default '{}',
  status        text not null default 'pendiente', -- pendiente | aprobada | rechazada
  admin_note    text,
  decided_by    text,
  decided_at    timestamptz,
  created_at    timestamptz not null default now()
);
create unique index if not exists uq_reopen_pendiente
  on public.reopen_requests (incident_id) where status = 'pendiente';

-- ---------- HU9: intervenciones urbanas ----------
create table if not exists public.interventions (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  description text,
  kind        text not null default 'mantenimiento', -- mantenimiento | cierre_vial | obra | otro
  sector      text not null,                         -- cuadrante o barrio (ej. Q-03)
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  published   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------- HU10: comunicados ----------
create table if not exists public.announcements (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  body        text not null,
  featured    boolean not null default false,
  publish_at  timestamptz not null default now(),
  expires_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- ---------- HU12: solicitudes y reclamaciones ----------
create table if not exists public.citizen_requests (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid,
  kind       text not null default 'peticion', -- peticion | queja | reclamo | sugerencia
  subject    text not null,
  body       text not null,
  status     text not null default 'recibida', -- recibida | en_revision | respondida | cerrada
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.citizen_request_events (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.citizen_requests(id) on delete cascade,
  kind       text not null,                    -- respuesta | observacion | estado
  note       text,
  status     text,
  author     text,
  created_at timestamptz not null default now()
);

-- ---------- Historial de incidentes (si no fue creada en Sprint 2) ----------
create table if not exists public.incident_history (
  id          uuid primary key default gen_random_uuid(),
  incident_id uuid not null references public.incidents(id) on delete cascade,
  action      text not null,
  old_value   text,
  new_value   text,
  admin_name  text,
  notes       text,
  created_at  timestamptz not null default now()
);

-- ---------- HU4: indices para consultas frecuentes ----------
create index if not exists idx_incidents_created_at on public.incidents (created_at desc);
create index if not exists idx_incidents_status     on public.incidents (status);
create index if not exists idx_incidents_category   on public.incidents (category);
create index if not exists idx_incidents_quadrant   on public.incidents (quadrant);
create index if not exists idx_incidents_severity   on public.incidents (severity);
create index if not exists idx_incidents_user       on public.incidents (user_id);
create index if not exists idx_incidents_status_created on public.incidents (status, created_at desc);
create index if not exists idx_history_incident     on public.incident_history (incident_id, created_at desc);
create index if not exists idx_logs_created         on public.system_logs (created_at desc);
create index if not exists idx_logs_component       on public.system_logs (component, operation);
create index if not exists idx_ai_incident          on public.ai_analyses (incident_id);
create index if not exists idx_ratings_incident     on public.incident_ratings (incident_id);
create index if not exists idx_reopen_status        on public.reopen_requests (status);
create index if not exists idx_requests_status      on public.citizen_requests (status, created_at desc);

-- ---------- RLS (nivel demo del proyecto: el panel admin usa la anon key) ----------
do $$
declare t text;
begin
  foreach t in array array[
    'incident_history','ai_analyses','system_logs','anomaly_events','incident_ratings',
    'reopen_requests','interventions','announcements','citizen_requests','citizen_request_events'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "sprint3_all_%1$s" on public.%1$I', t);
    execute format(
      'create policy "sprint3_all_%1$s" on public.%1$I for all to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;
