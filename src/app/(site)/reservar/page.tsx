import type { Metadata } from "next";
import { Suspense } from "react";
import { ReservationWizard, WizardTitle } from "@/components/booking/wizard";
import { JsonLd } from "@/components/site/json-ld";
import { pageLd, pageMetadata } from "@/lib/server/seo";
import { PAGES } from "@/lib/site-pages";

// Los enlaces con fechas o cabaña (/reservar?type=…) son la misma página: la canónica va sin parámetros.
export const metadata: Metadata = pageMetadata(PAGES.booking);

export default function ReservePage() {
  return (
    <>
      <JsonLd data={pageLd(PAGES.booking, "alojamiento")} />
      {/* El asistente lee la dirección en el navegador: el servidor entrega el título mientras carga. */}
      <Suspense
        fallback={
          <main className="min-h-[70vh] gutter-1240 pt-4 pb-16">
            <WizardTitle />
          </main>
        }
      >
        <ReservationWizard />
      </Suspense>
    </>
  );
}
