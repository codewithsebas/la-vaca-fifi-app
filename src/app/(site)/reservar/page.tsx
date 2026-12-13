import type { Metadata } from "next";
import { Suspense } from "react";
import { ReservationWizard } from "@/components/booking/wizard";
import { config } from "@/lib/config";
import { SHARE } from "@/lib/server/seo";

export const metadata: Metadata = {
  title: { absolute: `Reservar cabaña en Murillo, Tolima | ${config.name}` },
  description: "Reserva tu cabaña en La Vaca Fifí, a 5 minutos de Murillo, Tolima. Elige fechas y cabaña, aparta tus fechas y confirma con tu abono.",
  alternates: { canonical: "/reservar" },
  openGraph: {
    ...SHARE,
    title: `Reservar | ${config.name}`,
    description: "Elige fechas y cabaña, y reserva en Murillo, Tolima.",
  },
  robots: { index: false, follow: true },
};

export default function ReservePage() {
  return (
    <Suspense fallback={<div className="min-h-[70vh]" />}>
      <ReservationWizard />
    </Suspense>
  );
}
