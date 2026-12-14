"use client";

// Lo de Booking que hay que mirar en el extranet. El calendario de Booking no trae número de reserva ni huésped, esconde las
// noches que el panel le cierra y une las reservas seguidas: aquí queda a la vista todo lo que el panel no puede saber solo.
//   · Por revisar: estadías que Booking quitó, a las que les sumó noches o que publica sobre algo del panel.
//   · Sin comprobar: reservas de Booking del panel que su calendario no muestra; si se cancelan allá, el panel no se entera.
import { useState } from "react";
import { BookingIcon, CheckIcon, WarningIcon } from "@/components/ui/icons";
import { bookingUnverified, staysToReview } from "@/lib/booking";
import { api } from "@/lib/client/api";
import { fmtDate, plural } from "@/lib/format";
import type { ChannelReview, ChannelStay } from "@/lib/types";
import { useAdmin } from "@/components/admin/context";
import { BookingStayDialog } from "@/components/admin/booking-stay";
import { useSyncStatus } from "@/components/admin/sync";
import { Badge, Button, Card, CardHeader, ModalPresence, type Tone } from "@/components/admin/ui";

const KIND: Record<ChannelReview, { label: string; tone: Tone }> = {
  hidden: { label: "Booking la escondió", tone: "danger" },
  overlap: { label: "Sobre algo del panel", tone: "danger" },
  grown: { label: "Se sumaron noches", tone: "warning" },
  vanished: { label: "Booking la quitó", tone: "neutral" },
};

export function BookingReviewCard() {
  const { data, today, cabinLabel, reload, toast, onAuthError, sync } = useAdmin();
  const offline = useSyncStatus(sync).network === "offline";
  const [busy, setBusy] = useState("");
  const [completing, setCompleting] = useState<ChannelStay | null>(null);
  const stays = staysToReview(data.channelStays ?? [], today);
  if (!stays.length && !completing) return null;

  const done = async (s: ChannelStay) => {
    setBusy(s.id);
    try {
      const r = await api.admin.channels.review(s.id);
      if (r.status === 401 || r.status === 403) return onAuthError();
      if (r.status !== 200 && r.status !== 404) throw 0;
      await reload();
    } catch {
      toast("No se pudo guardar. Inténtalo de nuevo.", "error");
    } finally {
      setBusy("");
    }
  };

  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-5">
      <CardHeader
        title="Por revisar en el extranet"
        subtitle={`${plural(stays.length, "estadía de Booking necesita", "estadías de Booking necesitan")} que alguien la${stays.length === 1 ? "" : "s"} busque en el extranet: el calendario de Booking no dice qué pasó.`}
        icon={<WarningIcon size={16} />}
        accent="pink"
      />
      <ul className="divide-y divide-line">
        {stays.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
            <div className="min-w-0 flex-1 basis-72">
              <p className="flex flex-wrap items-center gap-2 font-semibold text-ink">
                {cabinLabel(s.cabinTypeId, s.unit)} · {fmtDate(s.checkIn)} → {fmtDate(s.checkOut)}
                <Badge tone={KIND[s.reviewKind!].tone}>{KIND[s.reviewKind!].label}</Badge>
              </p>
              <p className="mt-0.5 text-[13px] text-ink-muted">{s.reviewNote}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!s.removedAt && !s.echo && (
                <Button size="sm" onClick={() => setCompleting(s)}>
                  Completar datos
                </Button>
              )}
              <Button size="sm" icon={<CheckIcon size={14} />} loading={busy === s.id} disabled={offline || !!busy} onClick={() => done(s)}>
                Ya la revisé
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <ModalPresence>{completing && <BookingStayDialog stay={completing} onClose={() => setCompleting(null)} />}</ModalPresence>
    </Card>
  );
}

export function BookingUnverifiedCard() {
  const { data, today, cabinLabel, openReservation } = useAdmin();
  const list = bookingUnverified(data.reservations, data.channelStays ?? [], today);
  if (!list.length) return null;
  return (
    <Card className="flex flex-col gap-4 p-4 sm:p-5">
      <CardHeader
        title="Reservas de Booking sin comprobar"
        subtitle={`${plural(list.length, "reserva está", "reservas están")} en el panel, pero el calendario de Booking no ${list.length === 1 ? "la" : "las"} muestra. Si se cancelan o cambian en Booking, el panel no se entera: compáralas con el extranet de vez en cuando.`}
        icon={<BookingIcon size={16} />}
        accent="yellow"
      />
      <ul className="grid gap-x-6 sm:grid-cols-2">
        {list.map((r) => (
          <li key={r.code} className="border-t border-line">
            <button type="button" className="w-full py-2.5 text-left" onClick={() => openReservation(r.code)}>
              <p className="text-[14px] font-semibold text-ink">
                {r.guest.fullName} <span className="font-normal text-ink-muted">· {r.code}</span>
              </p>
              <p className="text-[12.5px] text-ink-muted">{`${cabinLabel(r.cabinTypeId, r.unit)} · ${fmtDate(r.checkIn)} → ${fmtDate(r.checkOut)}`}</p>
            </button>
          </li>
        ))}
      </ul>
    </Card>
  );
}
