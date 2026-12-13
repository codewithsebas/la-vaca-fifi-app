-- Llegada hasta la 1:00 a. m.: la ventana del check-in puede pasar de la medianoche.
--
-- · check_in_end menor que check_in_start significa la madrugada del día siguiente (hasta las 6:00 a. m.).
-- · EN PRODUCCIÓN VA DESPUÉS DE PUBLICAR EL CÓDIGO: la versión anterior del sitio no entiende una ventana que pasa de la
--   medianoche y dejaría vacía la lista de horas de llegada.
alter table public.site_settings drop constraint site_settings_check_in_window;
alter table public.site_settings add constraint site_settings_check_in_window
  check (check_in_end > check_in_start or (check_in_end < check_in_start and check_in_end <= time '06:00'));

update public.site_settings set check_in_end = time '01:00' where check_in_end > check_in_start;
