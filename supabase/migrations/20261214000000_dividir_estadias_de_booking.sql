-- Dividir una estadía de Booking al completarla.
-- Booking une en su calendario las reservas seguidas de una cabaña (una del 30/12 al 01/01 y otra del 01/01 al 02/01 llegan
-- como una sola del 30/12 al 02/01). complete_channel_stay() acepta ahora las noches del huésped (p_check_in y p_check_out):
-- · Sin ellas, o con la estadía completa, todo sigue igual.
-- · Con una parte, la fila queda con esas noches y enlazada a su reserva; lo que sobra antes o después queda en filas nuevas
--   sin enlazar, que siguen ocupando la cabaña y aparecen por completar. Nunca queda una noche sin dueño.
-- · Las partes llevan «UID#primera noche» en su clave. Así la lectura de Booking, que sigue mandando la estadía unida, las
--   reconoce (src/lib/channel-links.ts, expandParts).
-- No cambia tablas ni datos: solo la función.

drop function public.complete_channel_stay(uuid, text, text, integer, integer, text, jsonb, text, jsonb);

create function public.complete_channel_stay(
  p_stay uuid,
  p_code text,
  p_ref text,
  p_adults integer,
  p_children integer,
  p_arrival text,
  p_guest jsonb,
  p_notes text,
  p_quote jsonb,
  p_check_in date default null,
  p_check_out date default null
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.channel_stays;
  ci date;
  co date;
  base text;
  part record;
begin
  select * into s from public.channel_stays where id = p_stay for update;
  if not found or s.removed_at is not null or s.echo or s.reservation_code is not null then
    raise exception 'STAY_UNAVAILABLE' using errcode = 'P0001';
  end if;
  ci := coalesce(p_check_in, s.check_in);
  co := coalesce(p_check_out, s.check_out);
  if ci < s.check_in or co > s.check_out or co <= ci then
    raise exception 'INVALID_DATES' using errcode = 'P0001';
  end if;

  insert into public.reservations (
    code, source, external_ref, channel, commission, status, cabin_type_id, unit, check_in, check_out, adults, children,
    pet, decoration, estimated_arrival, guest_full_name, guest_doc_type, guest_doc_number, guest_email, guest_phone,
    guest_city, special_requests, consents, quote, deposit_due_at
  ) values (
    p_code, 'import', nullif(trim(p_ref), ''), 'Booking.com', 0,
    (case when co <= (now() at time zone 'America/Bogota')::date then 'completed' else 'confirmed' end)::public.reservation_status,
    s.cabin_type_id, s.unit, ci, co, p_adults, p_children,
    '{"hasPet": false, "smallBreedConfirmed": false}'::jsonb, '{"requested": false, "occasion": "", "notes": ""}'::jsonb, p_arrival,
    p_guest ->> 'fullName', p_guest ->> 'docType', p_guest ->> 'docNumber', p_guest ->> 'email', p_guest ->> 'phone',
    p_guest ->> 'city', p_notes, '{"policies": false, "dataProcessing": false, "marketing": false}'::jsonb, p_quote, now()
  );

  if (ci, co) = (s.check_in, s.check_out) then
    update public.channel_stays set reservation_code = p_code where id = p_stay;
    return p_code;
  end if;

  -- El UID de Booking, sin las fechas ni la marca de una división anterior.
  base := regexp_replace(split_part(s.external_uid, '|', 1), '#\d{4}-\d{2}-\d{2}$', '');
  -- Partes iguales de una división anterior que Booking ya había quitado: dejan libre su clave.
  delete from public.channel_stays d
  where d.calendar_id = s.calendar_id and d.id <> s.id and d.removed_at is not null and d.reservation_code is null
    and d.external_uid in (
      base || '#' || ci || '|' || ci || '|' || co,
      base || '#' || s.check_in || '|' || s.check_in || '|' || ci,
      base || '#' || co || '|' || co || '|' || s.check_out);
  update public.channel_stays
  set check_in = ci, check_out = co, external_uid = base || '#' || ci || '|' || ci || '|' || co, reservation_code = p_code
  where id = s.id;
  for part in
    select f, t from (values (s.check_in, ci), (co, s.check_out)) v (f, t) where f < t
  loop
    insert into public.channel_stays (calendar_id, cabin_type_id, unit, check_in, check_out, external_uid, summary, first_seen_at)
    values (s.calendar_id, s.cabin_type_id, s.unit, part.f, part.t, base || '#' || part.f || '|' || part.f || '|' || part.t, s.summary, s.first_seen_at);
  end loop;
  return p_code;
end;
$$;
revoke execute on function public.complete_channel_stay(uuid, text, text, integer, integer, text, jsonb, text, jsonb, date, date) from public, anon, authenticated;
grant execute on function public.complete_channel_stay(uuid, text, text, integer, integer, text, jsonb, text, jsonb, date, date) to service_role;
