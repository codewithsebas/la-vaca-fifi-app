-- Reservas del panel confirmadas desde que se crean.
--
-- · Antes, una reserva tomada por el equipo nacía pendiente de abono (pending_deposit): no apartaba las fechas y se
--   confirmaba al registrar el primer pago. Ahora nace confirmada, aparta su cabaña de una vez (la restricción
--   reservations_no_overlap la cuida) y el pago se registra cuando llegue, como saldo.
-- · Las reservas de la web no cambian: siguen naciendo pendientes de abono.
-- · Las pendientes de abono que ya existen no cambian. Si una reserva nueva del panel ocupa sus fechas, se corren como
--   siempre (bump_unpaid, migración 20261107000000).
-- · Correo: al crearla se encola la confirmación (antes salía «Reserva recibida»). El correo calcula lo pagado al
--   enviarse; sin pagos, muestra todo el valor por pagar.
-- · Rollback: volver a crear las dos funciones como estaban en 20261101120000 (reservation_payment_rules) y
--   20261120010000 (enqueue_reservation_emails). Las reservas creadas confirmadas mientras tanto siguen válidas.

-- 1. Una reserva del panel puede nacer confirmada (sin pagos).
create or replace function public.reservation_payment_rules() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  total integer := (new.quote ->> 'total')::integer;
begin
  if tg_op = 'INSERT' then
    if new.source = 'import' then
      if new.status not in ('confirmed', 'completed', 'cancelled') or new.deposit_paid_at is not null or new.paid_amount <> 0 then
        raise exception 'INVALID_IMPORT' using errcode = 'P0001';
      end if;
      return new;
    end if;
    -- El equipo crea sus reservas ya confirmadas (apartan las fechas aunque no hayan pagado). La web sigue naciendo
    -- pendiente de abono. Ninguna nace con pagos: se registran después con register_manual_payment.
    if new.status not in ('pending_deposit', 'confirmed')
       or (new.status = 'confirmed' and new.source <> 'panel')
       or new.deposit_paid_at is not null or new.paid_amount <> 0 then
      raise exception 'NEW_RESERVATION_MUST_BE_PENDING' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.status is distinct from old.status then
    if new.status = 'confirmed' and old.status in ('pending_deposit', 'expired') and new.deposit_paid_at is null then
      raise exception 'DEPOSIT_REQUIRED' using errcode = 'P0001';
    end if;
    if new.status = 'checked_in' then
      new.checked_in_at := now();
    end if;
    if new.status = 'completed' and new.balance_paid_at is null and new.paid_amount < total then
      raise exception 'BALANCE_PENDING' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

-- 2. Confirmación por correo al crear una reserva del panel ya confirmada.
create or replace function public.enqueue_reservation_emails() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  has_email boolean := position('@' in coalesce(new.guest_email, '')) > 1 and length(new.guest_email) between 3 and 160;
  -- En un grupo solo escribe la principal; el pago total del grupo lo encola register_manual_payment.
  in_group boolean := new.group_code is not null;
  principal boolean := new.group_code is null or new.group_code = new.code;
begin
  if new.source = 'import' or not has_email then return null; end if;
  if tg_op = 'INSERT' then
    if new.status = 'pending_deposit' and principal then
      insert into public.email_outbox (dedupe_key, kind, reservation_code, to_email)
      values ('reserva-recibida:' || new.code, 'reservation_received', new.code, new.guest_email)
      on conflict (dedupe_key) do nothing;
    elsif new.status = 'confirmed' and principal then
      -- Reserva del panel, confirmada al crearla: la confirmación sale de una vez (con lo pagado al momento de enviarla).
      insert into public.email_outbox (dedupe_key, kind, reservation_code, to_email)
      values ('reserva-confirmada:' || new.code, 'reservation_confirmed', new.code, new.guest_email)
      on conflict (dedupe_key) do nothing;
    end if;
    return null;
  end if;

  if new.status is distinct from old.status and new.status in ('cancelled', 'expired') and principal then
    insert into public.email_outbox (dedupe_key, kind, reservation_code, to_email)
    values (
      case new.status when 'cancelled' then 'reserva-cancelada:' else 'reserva-vencida:' end || new.code,
      case new.status when 'cancelled' then 'reservation_cancelled' else 'reservation_expired' end,
      new.code,
      new.guest_email
    )
    on conflict (dedupe_key) do nothing;
  end if;

  if new.balance_paid_at is not null and old.balance_paid_at is null and old.deposit_paid_at is not null and not in_group then
    insert into public.email_outbox (dedupe_key, kind, reservation_code, to_email)
    values ('pago-total:' || new.code || ':' || new.paid_amount, 'balance_paid', new.code, new.guest_email)
    on conflict (dedupe_key) do nothing;
  end if;

  -- now() es fijo en la transacción: un cambio de fechas de todo el grupo deja un solo correo, con el código principal.
  if (new.check_in, new.check_out) is distinct from (old.check_in, old.check_out) then
    insert into public.email_outbox (dedupe_key, kind, reservation_code, to_email, payload)
    values (
      'reprogramada:' || coalesce(new.group_code, new.code) || ':' || extract(epoch from now()),
      'reservation_rescheduled',
      coalesce(new.group_code, new.code),
      new.guest_email,
      jsonb_build_object('checkInAnterior', old.check_in, 'checkOutAnterior', old.check_out, 'checkIn', new.check_in, 'checkOut', new.check_out)
    )
    on conflict (dedupe_key) do nothing;
  end if;
  return null;
end;
$$;
revoke execute on function public.enqueue_reservation_emails() from public, anon, authenticated;
