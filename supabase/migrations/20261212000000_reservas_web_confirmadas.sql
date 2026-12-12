-- Reservas de la web confirmadas desde que se crean.
--
-- · Antes, una reserva de la web nacía pendiente de abono (pending_deposit) y no apartaba las fechas: otra persona podía
--   reservar la misma cabaña en las mismas noches, y al pagar una de las dos la otra se corría de fechas.
-- · Ahora nace confirmada, como las del panel (migración 20261205010000): toma su cabaña de una vez y la restricción
--   reservations_no_overlap impide que otra reserva activa la tome en esas noches. Los pagos se registran cuando lleguen
--   (el abono y luego el saldo) con register_manual_payment, que ya acepta reservas confirmadas.
-- · Correo: al crearla se encola la confirmación (enqueue_reservation_emails ya lo hace para cualquier reserva que nazca
--   confirmada); ya no sale «Reserva recibida».
-- · No vence sola: el cron de plazos solo vence las pendientes de abono. Si el huésped no paga, el equipo la cancela.
-- · Las pendientes de abono que ya existen no cambian: siguen sin apartar y se corren como siempre (bump_unpaid).
-- · Solo cambia una función; no toca datos ni la estructura de las tablas.
-- · Rollback: volver a crear reservation_payment_rules como está en 20261205010000 (la web vuelve a nacer pendiente;
--   la app también debe volver a enviar pending_deposit). Las reservas creadas confirmadas mientras tanto siguen válidas.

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
    -- Las reservas de la web y del panel nacen confirmadas (apartan las fechas aunque no hayan pagado); pending_deposit
    -- se sigue aceptando para no romper clientes que aún lo envíen. Ninguna nace con pagos: se registran después con
    -- register_manual_payment.
    if new.status not in ('pending_deposit', 'confirmed') or new.deposit_paid_at is not null or new.paid_amount <> 0 then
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
