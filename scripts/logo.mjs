// Genera el logo redondo, el favicon y el logo de los correos a partir del letrero (public/letrero-la-vaca-fifi.png,
// exportado del PDF del diseñador a 2000 px de ancho):
//   node scripts/logo.mjs
// Recorta la cabeza de Fifí con su arete en un círculo con el borde de tinta y escribe public/logo-la-vaca-fifi.png
// (768 px: sitio, panel e íconos de la app), src/app/favicon.ico (16, 32 y 48 px) y src/lib/server/email-logo.ts (112 px).
import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const root = new URL("../", import.meta.url);
const sign = await readFile(new URL("public/letrero-la-vaca-fifi.png", root));
const { width } = await sharp(sign).metadata();
// Encuadre de la cabeza en fracciones del ancho del letrero (medido sobre el PDF).
const k = width / 1600;
const crop = { left: Math.round(120 * k), top: 0, width: Math.round(800 * k), height: Math.round(800 * k) };

async function round(size) {
  const S = crop.width;
  const r = S / 2;
  const border = Math.round(S * 0.035);
  const mask = Buffer.from(`<svg width="${S}" height="${S}"><circle cx="${r}" cy="${r}" r="${r}" fill="#fff"/></svg>`);
  const ring = Buffer.from(
    `<svg width="${S}" height="${S}"><circle cx="${r}" cy="${r}" r="${r - border / 2}" fill="none" stroke="#221A16" stroke-width="${border}"/></svg>`,
  );
  const full = await sharp(sign)
    .extract(crop)
    .composite([{ input: mask, blend: "dest-in" }, { input: ring }])
    .png()
    .toBuffer();
  return sharp(full).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
}

await writeFile(new URL("public/logo-la-vaca-fifi.png", root), await round(768));

// favicon.ico: cabecera ICO con PNG incrustados.
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map(round));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  head.writeUInt8(s, e);
  head.writeUInt8(s, e + 1);
  head.writeUInt16LE(1, e + 4);
  head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(pngs[i].length, e + 8);
  head.writeUInt32LE(offset, e + 12);
  offset += pngs[i].length;
});
await writeFile(new URL("src/app/favicon.ico", root), Buffer.concat([head, ...pngs]));

const email = (await round(112)).toString("base64");
const path = new URL("src/lib/server/email-logo.ts", root);
const src = await readFile(path, "utf8");
await writeFile(path, src.replace(/EMAIL_LOGO_PNG_BASE64 =\n\s*"[^"]*"/, `EMAIL_LOGO_PNG_BASE64 =\n  "${email}"`));
console.log("Logo, favicon y logo de correos generados.");
