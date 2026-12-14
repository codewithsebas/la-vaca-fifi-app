# Google: subenlaces, nombre del sitio e indexación

## Qué decide Google y qué depende de nosotros

| Tema                                         | Quién decide | Qué hacemos                                                                                                                                           |
| -------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Subenlaces (sitelinks) bajo el resultado     | Google       | Páginas propias, títulos cortos y distintos, y enlaces internos con texto claro. No hay forma de pedirlos ni de elegirlos; se quita uno con `noindex` |
| Nombre del sitio («La Vaca Fifí»)            | Google       | `WebSite` con `name` y `alternateName` en la portada, el mismo nombre en `og:site_name` y al final de cada título. Puede tardar de días a semanas     |
| Título, descripción y foto de cada resultado | Google       | Título y descripción propios (`src/lib/site-pages.ts`); Google puede mostrar otros                                                                    |
| Qué se rastrea y qué se indexa               | Nosotros     | `robots.ts`, `sitemap.ts`, canónicas y `noindex`. Permitirlo no garantiza que Google la indexe                                                        |

Fuentes: [subenlaces](https://developers.google.com/search/docs/appearance/sitelinks),
[nombre del sitio](https://developers.google.com/search/docs/appearance/site-names),
[migas de pan](https://developers.google.com/search/docs/appearance/structured-data/breadcrumb) y
[pedir un nuevo rastreo](https://developers.google.com/search/docs/crawling-indexing/ask-google-to-recrawl) (consultadas el 14 de diciembre de 2026).

## Páginas

| Página                                          | En Google                                                                                       |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `/`, `/cabanas`, `/restaurante`, `/como-llegar` | Sí                                                                                              |
| `/que-hacer-en-murillo`                         | Sí, mientras haya lugares o experiencias publicados                                             |
| `/menu`                                         | Solo con platos publicados (Contenido del sitio → Menú). Sin platos da 404 y no se enlaza       |
| `/reservar`                                     | Sí. Las direcciones con fechas o cabaña tienen como canónica `/reservar`                        |
| `/politicas`                                    | Sí                                                                                              |
| `/privacidad`                                   | No, mientras tenga campos entre llaves (`{RAZON_SOCIAL}`, `{NIT}`…). Al completarlos entra sola |
| `/mi-reserva`                                   | No (consulta privada)                                                                           |

`www.lavacafifi.com` pasa de forma permanente (308) a `lavacafifi.com` en las páginas públicas (`src/proxy.ts`). El panel y la API no se redirigen.

## Después de publicar en producción

1. Comprobar `https://lavacafifi.com/sitemap.xml`, que cada página responda 200 sin `noindex` y que `https://www.lavacafifi.com/cabanas` redirija.
2. [Search Console](https://search.google.com/search-console): verificar la propiedad de dominio `lavacafifi.com` (registro TXT en el DNS).
3. Sitemaps → enviar `https://lavacafifi.com/sitemap.xml`.
4. Inspección de URLs → «Solicitar indexación», una vez por página: `/`, `/cabanas`, `/restaurante`, `/que-hacer-en-murillo`, `/como-llegar`, `/reservar` (y `/menu` cuando exista). Repetirla no la acelera.
5. A las dos o tres semanas, revisar Indexación → Páginas y buscar «La Vaca Fifí».

Si pasadas unas semanas del nuevo rastreo el nombre sigue siendo «lavacafifi.com», validar el `WebSite` en <https://validator.schema.org> (la prueba de
resultados enriquecidos no admite nombres de sitio).
