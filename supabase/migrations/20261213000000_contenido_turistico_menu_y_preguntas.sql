-- Contenido de la portada que se administra desde el panel: naturaleza, experiencias y lugares de Murillo, galería de fotos,
-- menú del restaurante y preguntas frecuentes. Solo agrega tablas: nada existente cambia.
--
-- · photo / path: ruta en el bucket site-images («content/…») o, si empieza por «/», una foto del repositorio (public/fotos).
-- · visible: apagado, queda guardado en el panel y no se muestra en el sitio.
-- · Cambian con el contenido del sitio: sincronización del panel (log_sync_change 'site') y registro de actividad.

-- Tarjetas con foto. section: natural (atractivos naturales) · experience (qué vivir en Murillo) · place (lugares que visitar).
create table public.site_highlights (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('natural', 'experience', 'place')),
  title text not null check (length(title) between 1 and 70),
  description text not null default '' check (length(description) <= 400),
  photo text check (length(photo) <= 300),
  photo_alt text not null default '' check (length(photo_alt) <= 160),
  visible boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index site_highlights_sort_idx on public.site_highlights (section, sort);

-- Galería «Aquí se descansa en familia». alt: lo que se ve en la foto (pie de foto y texto alternativo).
create table public.site_gallery (
  id uuid primary key default gen_random_uuid(),
  path text not null check (length(path) between 1 and 300),
  alt text not null default '' check (length(alt) <= 160),
  visible boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index site_gallery_sort_idx on public.site_gallery (sort);

create table public.site_menu_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 50),
  description text not null default '' check (length(description) <= 160),
  visible boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index site_menu_categories_sort_idx on public.site_menu_categories (sort);

-- Una categoría con platos no se borra (restrict): primero se mueven o se eliminan sus platos.
create table public.site_menu_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.site_menu_categories (id) on delete restrict,
  name text not null check (length(name) between 1 and 80),
  description text not null default '' check (length(description) <= 300),
  price integer not null check (price between 1 and 10000000),
  photo text check (length(photo) <= 300),
  visible boolean not null default true,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index site_menu_items_category_idx on public.site_menu_items (category_id, sort);

-- Sin respuesta no se publica: queda «por responder» en el panel.
create table public.site_faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null check (length(question) between 1 and 160),
  answer text not null default '' check (length(answer) <= 1200),
  visible boolean not null default false,
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint site_faqs_answer_to_publish check (not visible or length(btrim(answer)) > 0)
);
create index site_faqs_sort_idx on public.site_faqs (sort);

-- ───────────── Permisos, sincronización y actividad (igual en las cinco tablas) ─────────────
do $$
declare
  t text;
  label_column text;
begin
  foreach t in array array['site_highlights', 'site_gallery', 'site_menu_categories', 'site_menu_items', 'site_faqs'] loop
    label_column := case t when 'site_highlights' then 'title' when 'site_gallery' then 'alt' when 'site_faqs' then 'question' else 'name' end;
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "Administradores gestionan el contenido" on public.%I for all to authenticated using ((select public.is_admin())) with check ((select public.is_admin()))', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated, service_role', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.log_sync_change(''site'', ''id'', ''parent'')', t || '_sync', t);
    execute format(
      'create trigger %I after insert or update or delete on public.%I for each row execute function public.log_activity_change(''id'', %L)', t || '_activity', t, label_column);
  end loop;
end;
$$;

-- ───────────── Contenido inicial ─────────────
-- Se edita todo desde el panel (Contenido del sitio). Sin foto real del lugar queda en blanco (el sitio muestra un
-- paisaje dibujado) hasta que se suba una desde el panel.
insert into public.site_highlights (section, title, description, photo, photo_alt, sort) values
  ('natural', 'Vista al Nevado del Ruiz', 'Cuando el cielo se despeja, el Ruiz se deja ver entre las montañas. Madruga: las primeras horas de la mañana suelen ser las más claras.', null, 'Vista al Nevado del Ruiz desde Murillo, Tolima', 1),
  ('natural', 'Avistamiento de aves', 'Colibríes, tángaras y otras aves de montaña viven entre el bosque, los potreros y el páramo. Trae binoculares y deja que el canto te despierte.', null, 'Avistamiento de aves en Murillo, Tolima', 2),
  ('natural', 'Paisajes de montaña', 'Potreros verdes, neblina y cordillera hasta donde alcanza la vista. Aquí el plan puede ser un café caliente en el balcón y nada más.', '/fotos/balcon-vista-montanas.jpg', 'Paisaje de montañas desde el balcón de una cabaña de La Vaca Fifí en Murillo, Tolima', 3),
  ('experience', 'Ecoturismo', 'Caminatas entre bosque de niebla, cascadas y páramo, al ritmo de cada quien. Murillo es una de las puertas de entrada al Parque Nacional Natural Los Nevados.', null, 'Caminata de ecoturismo en las montañas de Murillo, Tolima', 1),
  ('experience', 'Agroturismo', 'Conoce cómo se vive y se trabaja el campo en el norte del Tolima: los cultivos de tierra fría, el ganado y la comida recién hecha.', '/fotos/jardin-flores.jpg', 'Jardines y flores en la finca La Vaca Fifí, en Murillo, Tolima', 2),
  ('experience', 'Contacto con los animales', 'Vacas, caballos y aves hacen parte del paisaje de la vereda. Un plan sencillo que los niños recuerdan.', null, 'Animales de finca en la vereda Pajonales, Murillo, Tolima', 3),
  ('experience', 'Paisajes y vistas de las montañas del Ruiz', 'Carreteras con miradores, frailejones en la parte alta y atardeceres sobre la cordillera Central. Lleva cámara y ropa abrigada.', null, 'Montañas del Nevado del Ruiz vistas desde la vía de Murillo, Tolima', 4),
  ('place', 'Murillo', 'El pueblo queda a 5 minutos de las cabañas. Recorre sus calles de casas de colores con balcones, siéntate en el parque y prueba la comida de tierra fría. En 2025 ONU Turismo lo reconoció entre los mejores pueblos turísticos del mundo.', null, 'Casas de colores en el pueblo de Murillo, Tolima', 1),
  ('place', 'Nevado del Ruiz', 'La vía que sube desde Murillo lleva al páramo y al volcán nevado más famoso de Colombia, a cerca de una hora en carro de las cabañas. El ingreso depende de la actividad volcánica y del clima: pregunta por el estado de la vía antes de subir.', null, 'Nevado del Ruiz visto desde la vía de Murillo, Tolima', 2),
  ('place', 'Cascada del Silencio', 'Una caída de agua rodeada de vegetación, a corta distancia del pueblo. Es una de las caminatas más conocidas de Murillo: lleva zapatos con buen agarre.', null, 'Cascada del Silencio en Murillo, Tolima', 3),
  ('place', 'Valle de las Tumbas', 'Un paisaje de arena volcánica en la parte alta del Nevado del Ruiz, de los más sobrecogedores de la ruta. Está en alta montaña: ve con guía, abrigo y tiempo para aclimatarte.', null, 'Valle de las Tumbas en el Nevado del Ruiz, Tolima', 4),
  ('place', 'Laguna del Escondite', 'Un espejo de agua en medio de la montaña, cerca del pueblo. Un buen plan de tarde para caminar, descansar y mirar el paisaje.', null, 'Laguna del Escondite en Murillo, Tolima', 5);

-- La galería empieza con las fotos de «La finca» que ya se ven en el sitio: la subida desde el panel o, si no hay, la del diseño.
insert into public.site_gallery (path, alt, sort)
select coalesce(p.path, d.fallback), d.alt, d.sort
from (values
  ('exp-desayuno', '/fotos/balcon-vista-montanas.jpg', 'Balcón con vista a las montañas de Murillo, Tolima', 1),
  ('exp-parque', '/fotos/parque-infantil.jpg', 'Parque infantil de La Vaca Fifí', 2),
  ('exp-jardines', '/fotos/jardin-flores.jpg', 'Jardines y flores de la finca', 3),
  ('exp-finca', '/fotos/escaleras-parque.jpg', 'Caminos y zonas verdes de la finca', 4)
) as d (slot, fallback, alt, sort)
left join public.site_photos p on p.slot = d.slot;

insert into public.site_gallery (path, alt, sort) values
  ('/fotos/cabana-fachada-roja.jpg', 'Cabaña de fachada roja de La Vaca Fifí', 5),
  ('/fotos/cabanas-corredor.jpg', 'Corredor de las cabañas de colores', 6),
  ('/fotos/restaurante-musica-en-vivo.jpg', 'Música en vivo en el restaurante de La Vaca Fifí', 7),
  ('/fotos/restaurante-techo-colores.jpg', 'Restaurante de La Vaca Fifí por fuera', 8);

-- Los platos los carga el equipo desde el panel: una categoría sin platos no aparece en el sitio.
insert into public.site_menu_categories (name, sort) values ('Desayunos', 1), ('Almuerzos', 2), ('Cenas', 3), ('Café y bebidas', 4);

-- Respuestas con datos que el negocio ya publica. La de la carretera la responde el equipo desde el panel.
insert into public.site_faqs (question, answer, visible, sort) values
  ('¿Hay desayuno?', 'Sí. La estadía incluye desayuno americano para los huéspedes. Al lado de las cabañas está nuestro restaurante y café, con desayunos, almuerzos y cenas de comida casera.', true, 1),
  ('¿Hay parqueadero?', 'Sí, tenemos parqueadero privado y gratis para los huéspedes.', true, 2),
  ('¿Se permiten mascotas?', 'Sí, tu mascota es bienvenida y no tiene costo adicional. Cuéntanos de ella al reservar.', true, 3),
  ('¿Qué tan lejos estamos del pueblo?', 'Estamos a 5 minutos de Murillo, Tolima, por la vía Líbano – Murillo, en la vereda Pajonales.', true, 4),
  ('¿Cómo está la carretera para llegar?', '', false, 5);
