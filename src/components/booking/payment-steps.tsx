"use client";

// Cómo pagar la reserva, paso a paso: cuánto, a dónde y el comprobante por WhatsApp. La usan el último paso de la reserva (antes
// de confirmar, sin código) y «Mi reserva». El número sale de Contenido del sitio → Contacto y los datos de la cuenta, de
// Condiciones de pago; mientras no estén, se piden por WhatsApp.
import { WhatsAppIcon } from "@/components/ui/icons";
import { useSite } from "@/components/site/site-provider";
import { cop, wa } from "@/lib/format";

export function PaymentSteps({ deposit, total, pct, code }: { deposit: number; total: number; pct: number; code?: string }) {
  const { c } = useSite();
  const account = c.datosPagoAbono && !c.datosPagoAbono.includes("{") ? c.datosPagoAbono : "";
  const partial = deposit > 0 && deposit < total;
  const amount = partial ? `el abono de ${cop(deposit)} o el total de ${cop(total)}` : `el total de ${cop(total)}`;
  const message = code
    ? `Hola, quiero pagar mi reserva ${code} (${partial ? `abono ${cop(deposit)} o total ${cop(total)}` : `total ${cop(total)}`}). ${account ? "Les envío el comprobante por aquí." : "¿Me envían los datos para transferir?"}`
    : `Hola, voy a hacer una reserva en ${c.name} por ${cop(total)} y quiero saber cómo pagar ${partial ? `el abono de ${cop(deposit)}` : "el total"}.`;
  const steps = [
    {
      title: partial ? "Elige cuánto pagar" : "Paga el total",
      text: partial ? `El abono del ${pct} % (${cop(deposit)}) o el valor completo (${cop(total)}).` : `Son ${cop(total)}.`,
    },
    {
      title: "Haz la transferencia",
      text: account || "Escríbenos por WhatsApp y te enviamos los datos de la cuenta.",
    },
    {
      title: "Envíanos el comprobante por WhatsApp",
      text: code
        ? `Dinos que es de la reserva ${code}: registramos tu pago y te avisamos.`
        : "Con el código que recibes al confirmar. Registramos tu pago y te avisamos.",
    },
  ];
  return (
    <section aria-labelledby="pay-steps" className="flex flex-col gap-4 rounded-ui border border-(--line) bg-card p-5 text-on-light">
      <div>
        <h3 id="pay-steps" className="text-[1.08rem] font-extrabold">
          {code ? "Cómo pagar" : "Así pagas tu reserva"}
        </h3>
        <p className="mt-0.5 text-[.92rem] text-on-light-muted">{`Aquí no se cobra nada: pagas ${amount} por transferencia y lo coordinamos por WhatsApp.`}</p>
      </div>
      <ol className="flex flex-col gap-3.5">
        {steps.map((s, i) => (
          <li key={s.title} className="flex gap-3.5">
            <span aria-hidden="true" className="grid size-7 flex-none place-items-center rounded-full bg-[#1f6fc4] text-[.85rem] font-extrabold text-white">
              {i + 1}
            </span>
            <span className="min-w-0">
              <strong className="block leading-snug font-extrabold">{s.title}</strong>
              <span className="block text-[.93rem] leading-relaxed break-words whitespace-pre-line">{s.text}</span>
            </span>
          </li>
        ))}
      </ol>
      <a
        href={wa(c.whatsapp, message)}
        target="_blank"
        rel="noopener"
        className="btn min-h-12 gap-2 self-start bg-[#127a41] px-5 text-white hover:bg-[#0f6635] max-sm:w-full"
      >
        <WhatsAppIcon />
        {code ? (account ? "Enviar comprobante por WhatsApp" : "Pagar por WhatsApp") : "Preguntar por el pago"}
      </a>
      <p className="text-[.86rem] text-on-light-muted">
        {partial
          ? "El abono no es reembolsable. El saldo lo pagas por transferencia antes de llegar, o en efectivo o transferencia en recepción."
          : "Lo pagado para confirmar no es reembolsable."}
      </p>
    </section>
  );
}
