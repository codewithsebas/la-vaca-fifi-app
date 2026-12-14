# Plan para PDN: ninguna estadía de Booking desaparece sin aviso

Estado: **hecho el 13 de diciembre (hora de Colombia), con autorización del responsable.**

- Inventario: última migración `20261214000000`; 184 reservas; 166 pagos por $25.847.800; 589 estadías de Booking (34 enlazadas).
- Respaldo: `~/respaldos-la-vaca-fifi/2026-12-14T00-58-48/` (184 reservas, 166 pagos y 589 estadías comprobados en el archivo).
- Migración `20261214010000` aplicada en una transacción, con su fila en el historial. Reservas, pagos y estadías iguales después.
- Código: merge `032e1cc` en `main`, publicado a las 20:03. Sitio y panel en 200.
- Primera lectura automática (20:05): 12 de 12 calendarios sin errores, sin avisos, y la Cabaña 7 sigue dividida.
- Por comprobar: la página de Booking con sesión.
- **VF-K23J3 no volvió (14 de diciembre).** Booking leyó el panel a las 3:44 y a las 6:19 a. m. y no la publicó. El código le abrió a Booking
  la Cabaña 9 el 21 y el 22 sin prueba suficiente: la estadía del 5 de diciembre duró 15 minutos, cuando la reserva aún estaba en otra cabaña.
  Corregido en `f2cdf3d`: `ownedByBooking` ya no cuenta las estadías sin enlace que Booking quitó. **Publicado en PDN el 14 de diciembre a
  las 8:34 a. m.** (merge `8cc8d43`, sin migración); 12 de 12 calendarios sin errores después.
- Por comprobar: que Booking vuelva a leer la Cabaña 9 y, en el extranet, que la 6858100539 siga activa y el 21 y el 22 no estén a la venta.

Corrige la lectura de Booking (`cb37bc5`). Lo más urgente: si Booking cambia las fechas de una estadía ya completada, el código actual
choca con `channel_stays_reservation_code_key` y la lectura de esa cabaña falla.

## Qué entra a `main`

- `986ae95`: documentación del paso anterior.
- `cb37bc5`: la corrección, con la migración `20261214010000_lecturas_de_booking`.
- `5a8afff`: tipos generados desde QA.

Sin dependencias ni variables nuevas.

## Ensayo (copia local del respaldo `2026-12-14T00-35-01`, ya borrada)

- Migración: 183 reservas, 166 pagos por $25.847.800 y 588 estadías, idénticas antes y después.
- Código actual con la migración aplicada: lee los 12 calendarios sin errores. El orden «migración y luego código» es seguro.
- Primera lectura del código nuevo, con Booking en vivo: 12 de 12 sin errores, sin avisos y sin cambios en las estadías.
- Noches que el panel le cierra a Booking: de 77 pasan a 71. Las 6 que deja de cerrar son de reservas que Booking ya publicó en esa misma
  cabaña con las mismas fechas:

| Reserva  | Cabaña | Noches      |
| -------- | ------ | ----------- |
| VF-J225G | 5      | 12 y 13 dic |
| VF-YDMCA | 8      | 12 y 13 dic |
| VF-K23J3 | 9      | 21 y 22 dic |

## Orden

1. **Antes de empezar:** confirmar en el extranet que la reserva 6858100539 (VF-K23J3) sigue activa en la **Cabaña 9**, del 21 al 23 de
   diciembre. Si no es así, parar: al publicar, Booking podría vender esas dos noches.
2. Entrar al CLI con la cuenta de Supabase de PDN y comprobar el ref `menpgghjhztsswnmpzjk`. Que ninguna otra sesión esté usando el CLI.
3. Inventario y respaldo (`docs/migraciones.md`).
4. Migración `20261214010000_lecturas_de_booking`, en una transacción con su fila en el historial.
5. Código: merge de `develop` en `main` y esperar a que Hostinger publique.
6. Validaciones.

La migración va **antes** del código: sin las columnas nuevas, la lectura de Booking fallaría.

### 20261214010000_lecturas_de_booking

**Objetivo:** guardar qué estadías hay que revisar en el extranet y el historial de lecturas.

**Objetos afectados:** columnas nuevas en `channel_stays` (`review_kind`, `review_note`, `reviewed_at`) y `channel_calendars`
(`last_events_key`); tabla nueva `channel_sync_runs` con RLS (solo la leen administradores); función `purge_channel_sync_runs` y cron
`limpiar-lecturas-de-booking` (diario, borra del historial lo de más de 180 días); la restricción `admin_notifications_kind_check` acepta
`channel_review`.

**Operaciones destructivas:** ninguna. La restricción se quita y se vuelve a crear en la misma transacción, con un tipo más.

**Riesgo para los datos:** ninguna fila existente cambia.

## Inventario (antes y después de la migración deben coincidir, salvo lo que entre entretanto)

```sql
select max(version) from supabase_migrations.schema_migrations; -- antes 20261214000000, después 20261214010000
select count(*) from public.reservations;
select count(*), sum(amount) from public.payments;
select count(*), count(*) filter (where removed_at is null), count(reservation_code) from public.channel_stays;
-- Tipos de aviso que la restricción nueva no conoce: debe dar 0 filas.
select distinct kind from public.admin_notifications where kind not in (
  'reservation_created', 'reservation_confirmed', 'reservation_cancelled', 'reservation_expired', 'proof_uploaded', 'proof_approved',
  'proof_rejected', 'payment_declined', 'payment_refund', 'balance_paid', 'balance_overdue', 'email_failed', 'channel_conflict',
  'channel_moved', 'channel_cancelled', 'channel_sync_failed', 'booking_pending', 'booking_modified', 'booking_cancelled',
  'booking_failed', 'checkout_pending', 'reservation_moved');
```

## Validaciones posteriores

```sql
select count(*) from public.channel_calendars where last_status = 'ok' and last_synced_at > now() - interval '10 minutes'; -- 12
select ran_at, ok, error, received, added, removed, linked, reviews from public.channel_sync_runs order by ran_at desc limit 20;
select jobname from cron.job where jobname = 'limpiar-lecturas-de-booking'; -- 1 fila
select has_table_privilege('anon', 'public.channel_sync_runs', 'select'); -- false
select check_in, check_out, reservation_code, review_kind from public.channel_stays
where external_uid like '%#%' and removed_at is null; -- la Cabaña 7 sigue dividida
```

- Portada, `/reservar`, `/login` y `/admin` en 200.
- Con sesión, en Booking: cargan las tarjetas, los calendarios y el historial.
- En las horas siguientes, cuando Booking lea el panel, VF-K23J3 debe volver a publicarse en la Cabaña 9 y enlazarse sola, con un aviso.
  Si en un día no aparece, revisarla en el extranet.

## Rollback

1. Revertir el merge en `main`. El código anterior funciona con la migración aplicada: no hace falta deshacerla.
2. Si además se quiere quitar: `select cron.unschedule('limpiar-lecturas-de-booking')`, borrar la función, la tabla y las columnas. Antes
   de devolver la restricción de avisos a su versión anterior hay que borrar los avisos `channel_review`. Se pierde el historial.

Al revertir, las estadías marcadas por revisar dejan de verse en el panel, pero las reservas y las noches ocupadas no cambian.

## Qué no resuelve

- No registra las reservas de Booking que hoy no tienen datos del huésped ni recupera las que se perdieron antes.
- El iCal sigue sin traer número de reserva ni huésped: lo marcado por revisar lo comprueba el equipo en el extranet.
