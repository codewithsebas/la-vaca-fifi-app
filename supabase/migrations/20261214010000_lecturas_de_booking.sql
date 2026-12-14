-- Ninguna estadía de Booking desaparece sin explicación.
-- Booking quita de su calendario las noches que el panel le cierra, aunque tengan una reserva suya, y une las reservas
-- seguidas de una cabaña. Hasta ahora, si la estadía no estaba enlazada a una reserva, se quitaba sin avisar.
-- · channel_stays.review_kind: por qué el equipo debe mirar esa estadía en el extranet. review_note: la explicación.
--   reviewed_at: alguien ya la revisó. Reglas en src/lib/channel-links.ts y src/lib/server/channels.ts.
--     hidden: Booking dejó de publicarla y el panel cierra esas noches (puede seguir activa).
--     vanished: Booking dejó de publicarla y esas noches están libres (casi siempre, una cancelación).
--     grown: a una estadía se le sumaron noches (otra reserva pegada, o el huésped amplió).
--     overlap: Booking la publica sobre noches que el panel ya tenía ocupadas.
-- · channel_sync_runs: historial de lecturas. Una fila cuando cambia lo que Booking publica, cuando una lectura falla o se
--   recupera, o cuando la lectura cambia algo en el panel. Sin datos de huéspedes (el iCal no los trae). Se guarda 180 días.
-- · Aviso nuevo: channel_review.
-- Solo agrega: no cambia ni borra filas existentes.

alter table public.channel_stays
  add column review_kind text check (review_kind in ('hidden', 'vanished', 'grown', 'overlap')),
  add column review_note text not null default '' check (length(review_note) <= 400),
  add column reviewed_at timestamptz;

alter table public.channel_calendars add column last_events_key text;

create table public.channel_sync_runs (
  id bigint generated always as identity primary key,
  calendar_id uuid not null references public.channel_calendars (id) on delete cascade,
  ran_at timestamptz not null default now(),
  ok boolean not null,
  error text not null default '' check (length(error) <= 500),
  received integer not null default 0, -- eventos que mandó Booking
  discarded integer not null default 0, -- eventos fuera del rango de fechas que se guarda
  added integer not null default 0,
  removed integer not null default 0,
  linked integer not null default 0, -- estadías enlazadas solas a su reserva
  reviews integer not null default 0, -- estadías que quedaron por revisar
  events jsonb not null default '[]'::jsonb -- lo que mandó Booking: [{uid, checkIn, checkOut}]
);
create index channel_sync_runs_recent_idx on public.channel_sync_runs (ran_at desc);
create index channel_sync_runs_calendar_idx on public.channel_sync_runs (calendar_id, ran_at desc);
alter table public.channel_sync_runs enable row level security;
create policy "Administradores leen el historial de Booking" on public.channel_sync_runs
  for select to authenticated
  using ((select public.is_admin()));
revoke all on public.channel_sync_runs from anon;
revoke insert, update, delete, truncate on public.channel_sync_runs from authenticated;

create function public.purge_channel_sync_runs() returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.channel_sync_runs where ran_at < now() - interval '180 days';
$$;
revoke execute on function public.purge_channel_sync_runs() from public, anon, authenticated;
select cron.schedule('limpiar-lecturas-de-booking', '40 8 * * *', $$select public.purge_channel_sync_runs()$$);

alter table public.admin_notifications drop constraint admin_notifications_kind_check;
alter table public.admin_notifications add constraint admin_notifications_kind_check check (kind in (
  'reservation_created', 'reservation_confirmed', 'reservation_cancelled', 'reservation_expired',
  'proof_uploaded', 'proof_approved', 'proof_rejected',
  'payment_declined', 'payment_refund', 'balance_paid', 'balance_overdue', 'email_failed',
  'channel_conflict', 'channel_moved', 'channel_cancelled', 'channel_sync_failed', 'channel_review',
  'booking_pending', 'booking_modified', 'booking_cancelled', 'booking_failed',
  'checkout_pending', 'reservation_moved'
));
