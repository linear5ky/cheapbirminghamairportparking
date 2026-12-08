import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function formatLegacyBookingDateTime(value) {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return `${pad2(d.getDate())}-${MONTHS[d.getMonth()]}-${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

function bookingStatusLabel(status) {
  const s = String(status || "").toLowerCase();
  if (s === "new") return "Pending";
  if (s === "completed") return "Completed";
  if (s === "confirmed") return "Confirmed";
  if (s === "cancelled") return "Cancelled";
  if (s === "no_show") return "No Show";
  if (s === "refunded") return "Refund";
  return status || "—";
}

function formatAmount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return "—";
  return n.toFixed(2);
}

function customerDisplayName(b) {
  const fn = String(b.firstName || "").trim();
  const sn = String(b.surname || "").trim();
  const joined = [fn, sn].filter(Boolean).join(" ").trim();
  if (joined) return joined;
  return String(b.customerName || "").trim() || "—";
}

function toDatetimeLocalValue(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * Legacy-style “View booking” dialog (reference `Booking::get_view_booking`).
 * @param {{ open: boolean; bookingId: string | null; token: string; canStaffWrite: boolean; onClose: () => void; onUpdated?: () => void }} props
 */
export function ViewBookingModal({ open, bookingId, token, canStaffWrite, onClose, onUpdated }) {
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [actionMsg, setActionMsg] = useState("");
  const [actionErr, setActionErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [subDialog, setSubDialog] = useState(null);
  const [cancelFee, setCancelFee] = useState("");
  const [cancelReason, setCancelReason] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [moveOptions, setMoveOptions] = useState([]);
  const [moveLoading, setMoveLoading] = useState(false);
  const [moveError, setMoveError] = useState("");
  const [amendForm, setAmendForm] = useState(null);
  const [smsMessage, setSmsMessage] = useState("");
  const [amendErr, setAmendErr] = useState("");

  const load = useCallback(async () => {
    if (!bookingId || !token) return;
    setLoading(true);
    setLoadError("");
    try {
      const res = await api.request(`/bookings/${bookingId}`, {}, token);
      const d = res?.data;
      setDetail(d || null);
      setNoteDraft(String(d?.notes || ""));
    } catch (e) {
      setDetail(null);
      setLoadError(e?.message || "Could not load booking");
    } finally {
      setLoading(false);
    }
  }, [bookingId, token]);

  useEffect(() => {
    if (!open || !bookingId) return;
    load();
  }, [open, bookingId, load]);

  useEffect(() => {
    if (!open) {
      setActionMsg("");
      setActionErr("");
      setSubDialog(null);
      setMoveOptions([]);
      setMoveError("");
      setAmendForm(null);
      setSmsMessage("");
    }
  }, [open]);

  useEffect(() => {
    if (subDialog !== "move" || !bookingId || !token) return;
    let cancelled = false;
    (async () => {
      setMoveLoading(true);
      setMoveError("");
      try {
        const res = await api.request(`/bookings/${bookingId}/move-options`, {}, token);
        if (!cancelled) setMoveOptions(Array.isArray(res.data) ? res.data : []);
      } catch (e) {
        if (!cancelled) {
          setMoveOptions([]);
          setMoveError(e?.message || "Could not load move options");
        }
      } finally {
        if (!cancelled) setMoveLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [subDialog, bookingId, token]);

  const refreshDetail = async () => {
    await load();
    onUpdated?.();
  };

  const patchBooking = async (body) => {
    setBusy(true);
    setActionErr("");
    setActionMsg("");
    try {
      await api.request(`/bookings/${bookingId}`, { method: "PATCH", body: JSON.stringify(body) }, token);
      setActionMsg("Saved.");
      await refreshDetail();
    } catch (e) {
      setActionErr(e?.message || "Update failed");
    } finally {
      setBusy(false);
    }
  };

  const saveNotes = async () => {
    await patchBooking({ notes: noteDraft });
  };

  const submitCancel = async () => {
    const fee = String(cancelFee || "").trim();
    const reason = String(cancelReason || "").trim();
    if (!fee || !reason) {
      setActionErr("Cancellation fee and reason are required.");
      return;
    }
    await patchBooking({
      status: "cancelled",
      cancellationFee: fee,
      cancellationReason: reason
    });
    setSubDialog(null);
    setCancelFee("");
    setCancelReason("");
  };

  const submitRefund = async () => {
    const reason = String(refundReason || "").trim();
    await patchBooking({
      status: "refunded",
      paymentStatus: "refunded",
      ...(reason ? { cancellationReason: reason } : {})
    });
    setSubDialog(null);
    setRefundReason("");
  };

  const resendEmail = async () => {
    setBusy(true);
    setActionErr("");
    setActionMsg("");
    try {
      const res = await api.request(`/bookings/${bookingId}/resend-confirmation`, { method: "POST" }, token);
      const d = res?.data;
      if (d?.skipped) {
        setActionMsg(d.reason ? `Email skipped: ${d.reason}` : "Email skipped (SMTP or settings).");
      } else {
        setActionMsg("Confirmation email sent.");
      }
    } catch (e) {
      setActionErr(e?.message || "Could not send email");
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = async () => {
    setBusy(true);
    setActionErr("");
    try {
      const blob = await api.downloadBlob(`/bookings/${bookingId}/pdf`, token);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `booking-${detail?.bookingRef || bookingId}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      setActionMsg("PDF downloaded.");
    } catch (e) {
      setActionErr(e?.message || "PDF download failed");
    } finally {
      setBusy(false);
    }
  };

  const openAmendDialog = () => {
    if (!detail) return;
    setAmendErr("");
    setAmendForm({
      bookingRef: String(detail.bookingRef || ""),
      firstName: String(detail.firstName || "").trim(),
      surname: String(detail.surname || "").trim(),
      email: String(detail.email || ""),
      phone: String(detail.phone || ""),
      vehicleReg: String(detail.vehicleReg || ""),
      vehicleMake: String(detail.vehicleMake || ""),
      vehicleModel: String(detail.vehicleModel || ""),
      vehicleColour: String(detail.vehicleColour || ""),
      departureTerminal: String(detail.departureTerminal || ""),
      returnTerminal: String(detail.returnTerminal || ""),
      departureFlightNumber: String(detail.flightDeparture || ""),
      returnFlightNumber: String(detail.flightReturn || ""),
      departureAt: toDatetimeLocalValue(detail.departureAt),
      returnAt: toDatetimeLocalValue(detail.returnAt),
      source: String(detail.source || ""),
      totalPrice: String(detail.totalPrice ?? ""),
      bookingType: String(detail.bookingType || "Online")
    });
    setSubDialog("amend");
  };

  const submitAmend = async () => {
    if (!amendForm) return;
    setAmendErr("");
    const depart = new Date(amendForm.departureAt);
    const ret = new Date(amendForm.returnAt);
    if (Number.isNaN(depart.getTime()) || Number.isNaN(ret.getTime())) {
      setAmendErr("Please set valid arrival and departure dates.");
      return;
    }
    const tp = Number(amendForm.totalPrice);
    if (!Number.isFinite(tp) || tp < 0) {
      setAmendErr("Enter a valid amount.");
      return;
    }
    setBusy(true);
    try {
      await api.request(
        `/bookings/${bookingId}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            bookingRef: amendForm.bookingRef.trim(),
            firstName: amendForm.firstName.trim(),
            surname: amendForm.surname.trim(),
            email: amendForm.email.trim(),
            phone: amendForm.phone.trim(),
            vehicleReg: amendForm.vehicleReg.trim(),
            vehicleMake: amendForm.vehicleMake.trim(),
            vehicleModel: amendForm.vehicleModel.trim(),
            vehicleColour: amendForm.vehicleColour.trim(),
            departureTerminal: amendForm.departureTerminal.trim(),
            returnTerminal: amendForm.returnTerminal.trim(),
            departureFlightNumber: amendForm.departureFlightNumber.trim(),
            returnFlightNumber: amendForm.returnFlightNumber.trim(),
            departureAt: depart.toISOString(),
            returnAt: ret.toISOString(),
            source: amendForm.source.trim(),
            totalPrice: tp,
            bookingType: amendForm.bookingType.trim()
          })
        },
        token
      );
      setActionMsg("Saved.");
      setSubDialog(null);
      setAmendForm(null);
      await refreshDetail();
    } catch (e) {
      setAmendErr(e?.message || "Update failed");
    } finally {
      setBusy(false);
    }
  };

  const submitMove = async (productId, totalPrice) => {
    setBusy(true);
    setActionErr("");
    setActionMsg("");
    try {
      await api.request(
        `/bookings/${bookingId}/move`,
        { method: "POST", body: JSON.stringify({ productId, totalPrice: Number(totalPrice) }) },
        token
      );
      setActionMsg("Booking moved to the selected product.");
      setSubDialog(null);
      await refreshDetail();
    } catch (e) {
      setActionErr(e?.message || "Move failed");
    } finally {
      setBusy(false);
    }
  };

  const sendSms = async () => {
    setBusy(true);
    setActionErr("");
    setActionMsg("");
    try {
      const trimmed = smsMessage.trim();
      const res = await api.request(
        `/bookings/${bookingId}/sms`,
        { method: "POST", body: JSON.stringify(trimmed ? { message: trimmed } : {}) },
        token
      );
      const d = res?.data;
      if (d?.skipped) {
        setActionMsg(d.reason ? `SMS skipped: ${d.reason}` : "SMS skipped (ClickSend not configured).");
      } else {
        setActionMsg("SMS sent.");
      }
      setSubDialog(null);
      setSmsMessage("");
    } catch (e) {
      setActionErr(e?.message || "SMS failed");
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  const cruise = Boolean(detail?.viewLayout?.isCruisePortLayout);
  const st = String(detail?.status || "").toLowerCase();

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="view-booking-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="card flex max-h-[92vh] w-full min-w-0 max-w-[min(100rem,calc(100vw-2rem))] flex-col overflow-hidden shadow-xl">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <h2 id="view-booking-title" className="text-xl font-bold tracking-tight text-slate-900">
            View Booking
          </h2>
          <button type="button" className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-100" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {loading ? <p className="text-sm text-slate-600">Loading…</p> : null}
          {loadError ? (
            <p className="text-sm text-rose-600" role="alert">
              {loadError}
            </p>
          ) : null}
          {actionErr ? (
            <p className="mb-2 text-sm text-rose-600" role="alert">
              {actionErr}
            </p>
          ) : null}
          {actionMsg ? (
            <p className="mb-2 text-sm text-emerald-700" role="status">
              {actionMsg}
            </p>
          ) : null}

          {!loading && detail ? (
            <div className="grid gap-8 md:grid-cols-3 md:gap-10">
              <div className="min-w-0">
                <h3 className="mb-4 border-b border-slate-200 pb-2 text-base font-bold tracking-tight text-slate-900">
                  Booking details
                </h3>
                <dl className="space-y-2.5 text-sm [&_dd]:text-slate-900">
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Reference</dt>
                    <dd className="font-medium text-slate-900">{detail.bookingRef}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Arrival</dt>
                    <dd>{formatLegacyBookingDateTime(detail.departureAt)}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Departure</dt>
                    <dd>{formatLegacyBookingDateTime(detail.returnAt)}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Operator</dt>
                    <dd>
                      {detail.operatorName ? (
                        <span className="inline-flex rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold uppercase text-amber-900">
                          {detail.operatorName}
                        </span>
                      ) : (
                        "—"
                      )}
                    </dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Booked on</dt>
                    <dd>{formatLegacyBookingDateTime(detail.createdAt)}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Car park</dt>
                    <dd>
                      <span className="inline-flex rounded-md bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-900">
                        {[detail.airport, detail.product?.name].filter(Boolean).join(" ").trim() || "—"}
                      </span>
                    </dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Transaction ID</dt>
                    <dd className="break-all">{detail.transactionId || "—"}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Amount</dt>
                    <dd className="font-medium">{formatAmount(detail.totalPrice)}</dd>
                  </div>
                </dl>

                <div className="mt-4 border-t border-slate-100 pt-4 text-sm">
                  {cruise ? (
                    <>
                      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Cruise</p>
                      <dl className="space-y-2.5 text-sm [&_dd]:text-slate-900">
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                          <dt className="text-sm font-semibold text-slate-600">Cruise terminal</dt>
                          <dd>{detail.departureTerminal || "—"}</dd>
                        </div>
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                          <dt className="text-sm font-semibold text-slate-600">Name of cruise ship</dt>
                          <dd>{detail.returnTerminal || "—"}</dd>
                        </div>
                      </dl>
                    </>
                  ) : (
                    <>
                      <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">Flights & terminals</p>
                      <dl className="space-y-2.5 text-sm [&_dd]:text-slate-900">
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                          <dt className="text-sm font-semibold text-slate-600">Return terminal</dt>
                          <dd>{detail.returnTerminal || "—"}</dd>
                        </div>
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                          <dt className="text-sm font-semibold text-slate-600">Departure terminal</dt>
                          <dd>{detail.departureTerminal || "—"}</dd>
                        </div>
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                          <dt className="text-sm font-semibold text-slate-600">Return flight number</dt>
                          <dd>{detail.flightReturn || "—"}</dd>
                        </div>
                        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                          <dt className="text-sm font-semibold text-slate-600">Departure flight number</dt>
                          <dd>{detail.flightDeparture || "—"}</dd>
                        </div>
                      </dl>
                    </>
                  )}
                </div>
              </div>

              <div className="min-w-0">
                <h3 className="mb-4 border-b border-slate-200 pb-2 text-base font-bold tracking-tight text-slate-900">
                  Customer detail
                </h3>
                <dl className="space-y-2.5 text-sm [&_dd]:text-slate-900">
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Customer</dt>
                    <dd>{customerDisplayName(detail)}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Email</dt>
                    <dd className="break-all">{detail.email || "—"}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Telephone</dt>
                    <dd>{detail.phone || "—"}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Location</dt>
                    <dd>
                      <span className="inline-flex rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold uppercase text-amber-900">
                        United Kingdom
                      </span>
                    </dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Passenger</dt>
                    <dd>{detail.passengers ?? "—"}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Show status</dt>
                    <dd>{detail.showCheckIn ? "Show" : "No Show"}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Booking status</dt>
                    <dd>{bookingStatusLabel(detail.status)}</dd>
                  </div>
                </dl>
              </div>

              <div className="min-w-0">
                <h3 className="mb-4 border-b border-slate-200 pb-2 text-base font-bold tracking-tight text-slate-900">
                  Vehicle detail
                </h3>
                <dl className="space-y-2.5 text-sm [&_dd]:text-slate-900">
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Car manufacturer</dt>
                    <dd>{detail.vehicleMake || "—"}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Car model</dt>
                    <dd>{detail.vehicleModel || "—"}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Car colour</dt>
                    <dd>{detail.vehicleColour || "—"}</dd>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-x-3 gap-y-1">
                    <dt className="text-sm font-semibold text-slate-600">Vehicle reg</dt>
                    <dd className="font-mono">{detail.vehicleReg || "—"}</dd>
                  </div>
                </dl>

                <div className="mt-4 border-t border-slate-100 pt-4">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-slate-900">Internal note</span>
                    {canStaffWrite ? (
                      <button type="button" className="btn-primary text-xs" disabled={busy} onClick={() => saveNotes()}>
                        Save note
                      </button>
                    ) : null}
                  </div>
                  <textarea
                    className="input min-h-[88px] w-full text-sm"
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    readOnly={!canStaffWrite}
                    placeholder={canStaffWrite ? "Staff notes…" : ""}
                  />
                </div>

                <div className="mt-4 text-sm">
                  <p className="font-bold text-slate-900">Reason of cancellation / refund</p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-700">{detail.cancellationReason || "—"}</p>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-slate-50 px-4 py-3 sm:px-5">
          <div className="flex flex-nowrap items-center gap-2 overflow-x-auto pb-0.5 [-webkit-overflow-scrolling:touch]">
            <button
              type="button"
              className="btn-secondary shrink-0 whitespace-nowrap px-3 py-2 text-sm"
              disabled={!canStaffWrite || busy || !detail || st === "cancelled" || st === "refunded"}
              title={!canStaffWrite ? "Admin or operator only" : undefined}
              onClick={() => setSubDialog("cancel")}
            >
              Cancel booking
            </button>
            <button
              type="button"
              className="btn-secondary shrink-0 whitespace-nowrap px-3 py-2 text-sm"
              disabled={!canStaffWrite || busy || !detail || st === "refunded"}
              title={!canStaffWrite ? "Admin or operator only" : undefined}
              onClick={() => setSubDialog("refund")}
            >
              Make a refund
            </button>
            <button
              type="button"
              className="btn-secondary shrink-0 whitespace-nowrap px-3 py-2 text-sm"
              disabled={!canStaffWrite || busy || !detail || st === "cancelled" || st === "refunded"}
              title={!canStaffWrite ? "Admin or operator only" : undefined}
              onClick={() => setSubDialog("move")}
            >
              Move booking
            </button>
            <button
              type="button"
              className="btn-secondary shrink-0 whitespace-nowrap px-3 py-2 text-sm"
              disabled={!canStaffWrite || busy || !detail}
              title={!canStaffWrite ? "Admin or operator only" : undefined}
              onClick={() => openAmendDialog()}
            >
              Amend booking
            </button>
            <button
              type="button"
              className="btn-secondary shrink-0 whitespace-nowrap px-3 py-2 text-sm"
              disabled={!canStaffWrite || busy || !detail}
              title={!canStaffWrite ? "Admin or operator only" : undefined}
              onClick={() => resendEmail()}
            >
              Resend booking confirmation
            </button>
            <button
              type="button"
              className="btn-secondary shrink-0 whitespace-nowrap px-3 py-2 text-sm"
              disabled={busy || !detail}
              onClick={() => downloadPdf()}
            >
              Booking PDF
            </button>
            <button
              type="button"
              className="btn-secondary shrink-0 whitespace-nowrap px-3 py-2 text-sm"
              disabled={!canStaffWrite || busy || !detail || st === "no_show"}
              title={!canStaffWrite ? "Admin or operator only" : undefined}
              onClick={() => patchBooking({ status: "no_show" })}
            >
              No show
            </button>
            <button
              type="button"
              className="btn-secondary shrink-0 whitespace-nowrap px-3 py-2 text-sm"
              disabled={!canStaffWrite || busy || !detail}
              title={
                !canStaffWrite
                  ? "Admin or operator only"
                  : "Uses ClickSend when CLICKSEND_USERNAME and CLICKSEND_API_KEY are set."
              }
              onClick={() => setSubDialog("sms")}
            >
              SMS
            </button>
          </div>
        </div>
      </div>

      {subDialog === "cancel" ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cancel booking"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSubDialog(null);
          }}
        >
          <div className="card w-full max-w-md p-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Cancel booking</h3>
            <p className="mt-1 text-sm text-slate-600">Enter cancellation fee and reason (legacy parity).</p>
            <label className="mt-3 block text-sm">
              <span className="font-medium text-slate-700">Cancellation fee</span>
              <input className="input mt-1" value={cancelFee} onChange={(e) => setCancelFee(e.target.value)} placeholder="e.g. 10" />
            </label>
            <label className="mt-3 block text-sm">
              <span className="font-medium text-slate-700">Reason</span>
              <textarea className="input mt-1 min-h-[72px]" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary text-sm" onClick={() => setSubDialog(null)}>
                Close
              </button>
              <button type="button" className="btn-primary text-sm" disabled={busy} onClick={() => submitCancel()}>
                Confirm cancel
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {subDialog === "refund" ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Make a refund"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSubDialog(null);
          }}
        >
          <div className="card w-full max-w-md p-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">Make a refund</h3>
            <p className="mt-1 text-sm text-slate-600">Marks the booking as refunded and payment as refunded.</p>
            <label className="mt-3 block text-sm">
              <span className="font-medium text-slate-700">Reason (optional)</span>
              <textarea className="input mt-1 min-h-[72px]" value={refundReason} onChange={(e) => setRefundReason(e.target.value)} />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary text-sm" onClick={() => setSubDialog(null)}>
                Close
              </button>
              <button type="button" className="btn-primary text-sm" disabled={busy} onClick={() => submitRefund()}>
                Confirm refund
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {subDialog === "move" ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Move booking"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSubDialog(null);
          }}
        >
          <div className="card max-h-[85vh] w-full max-w-3xl overflow-hidden shadow-xl">
            <div className="border-b border-slate-200 px-4 py-3">
              <h3 className="text-base font-semibold text-slate-900">Move booking</h3>
              <p className="mt-1 text-sm text-slate-600">
                Same supplier and stay dates as this booking; pick another product and quoted price (legacy move).
              </p>
            </div>
            <div className="max-h-[60vh] overflow-y-auto px-4 py-3">
              {moveLoading ? <p className="text-sm text-slate-600">Loading alternatives…</p> : null}
              {moveError ? (
                <p className="text-sm text-rose-600" role="alert">
                  {moveError}
                </p>
              ) : null}
              {!moveLoading && !moveOptions.length && !moveError ? (
                <p className="text-sm text-slate-600">No alternative products quoted for these dates.</p>
              ) : null}
              {moveOptions.length ? (
                <table className="min-w-full text-sm">
                  <thead className="text-left text-slate-500">
                    <tr>
                      <th className="py-2 pr-2">Product</th>
                      <th className="py-2 pr-2">Code</th>
                      <th className="py-2 pr-2">Price</th>
                      <th className="py-2"> </th>
                    </tr>
                  </thead>
                  <tbody>
                    {moveOptions.map((row) => (
                      <tr key={row.productId} className="border-t border-slate-100">
                        <td className="py-2 pr-2 font-medium">{row.name}</td>
                        <td className="py-2 pr-2 font-mono text-xs">{row.code}</td>
                        <td className="py-2 pr-2">{formatAmount(row.price)}</td>
                        <td className="py-2">
                          <button
                            type="button"
                            className="btn-primary text-xs"
                            disabled={busy}
                            onClick={() => submitMove(row.productId, row.price)}
                          >
                            Move now
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
            </div>
            <div className="flex justify-end border-t border-slate-200 px-4 py-3">
              <button type="button" className="btn-secondary text-sm" onClick={() => setSubDialog(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {subDialog === "amend" && amendForm ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Amend booking"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSubDialog(null);
          }}
        >
          <div className="card max-h-[90vh] w-full max-w-3xl overflow-hidden shadow-xl">
            <div className="border-b border-slate-200 px-4 py-3">
              <h3 className="text-base font-semibold text-slate-900">Amend booking</h3>
              <p className="mt-1 text-sm text-slate-600">Update core fields (legacy edit booking).</p>
            </div>
            {amendErr ? (
              <p className="border-b border-rose-100 bg-rose-50 px-4 py-2 text-sm text-rose-700" role="alert">
                {amendErr}
              </p>
            ) : null}
            <div className="max-h-[70vh] space-y-4 overflow-y-auto px-4 py-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Reference</span>
                  <input
                    className="input mt-1"
                    value={amendForm.bookingRef}
                    onChange={(e) => setAmendForm((f) => ({ ...f, bookingRef: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Source / website</span>
                  <input
                    className="input mt-1"
                    value={amendForm.source}
                    onChange={(e) => setAmendForm((f) => ({ ...f, source: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">First name</span>
                  <input
                    className="input mt-1"
                    value={amendForm.firstName}
                    onChange={(e) => setAmendForm((f) => ({ ...f, firstName: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Surname</span>
                  <input
                    className="input mt-1"
                    value={amendForm.surname}
                    onChange={(e) => setAmendForm((f) => ({ ...f, surname: e.target.value }))}
                  />
                </label>
                <label className="block text-sm sm:col-span-2">
                  <span className="font-medium text-slate-700">Email</span>
                  <input
                    className="input mt-1"
                    type="email"
                    value={amendForm.email}
                    onChange={(e) => setAmendForm((f) => ({ ...f, email: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Telephone</span>
                  <input
                    className="input mt-1"
                    value={amendForm.phone}
                    onChange={(e) => setAmendForm((f) => ({ ...f, phone: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Amount</span>
                  <input
                    className="input mt-1"
                    value={amendForm.totalPrice}
                    onChange={(e) => setAmendForm((f) => ({ ...f, totalPrice: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Booking type</span>
                  <input
                    className="input mt-1"
                    value={amendForm.bookingType}
                    onChange={(e) => setAmendForm((f) => ({ ...f, bookingType: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Arrival at car park</span>
                  <input
                    className="input mt-1"
                    type="datetime-local"
                    value={amendForm.departureAt}
                    onChange={(e) => setAmendForm((f) => ({ ...f, departureAt: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Return from car park</span>
                  <input
                    className="input mt-1"
                    type="datetime-local"
                    value={amendForm.returnAt}
                    onChange={(e) => setAmendForm((f) => ({ ...f, returnAt: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Vehicle reg</span>
                  <input
                    className="input mt-1"
                    value={amendForm.vehicleReg}
                    onChange={(e) => setAmendForm((f) => ({ ...f, vehicleReg: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Make</span>
                  <input
                    className="input mt-1"
                    value={amendForm.vehicleMake}
                    onChange={(e) => setAmendForm((f) => ({ ...f, vehicleMake: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Model</span>
                  <input
                    className="input mt-1"
                    value={amendForm.vehicleModel}
                    onChange={(e) => setAmendForm((f) => ({ ...f, vehicleModel: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Colour</span>
                  <input
                    className="input mt-1"
                    value={amendForm.vehicleColour}
                    onChange={(e) => setAmendForm((f) => ({ ...f, vehicleColour: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Departure terminal</span>
                  <input
                    className="input mt-1"
                    value={amendForm.departureTerminal}
                    onChange={(e) => setAmendForm((f) => ({ ...f, departureTerminal: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Return terminal</span>
                  <input
                    className="input mt-1"
                    value={amendForm.returnTerminal}
                    onChange={(e) => setAmendForm((f) => ({ ...f, returnTerminal: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Departure flight no.</span>
                  <input
                    className="input mt-1"
                    value={amendForm.departureFlightNumber}
                    onChange={(e) => setAmendForm((f) => ({ ...f, departureFlightNumber: e.target.value }))}
                  />
                </label>
                <label className="block text-sm">
                  <span className="font-medium text-slate-700">Return flight no.</span>
                  <input
                    className="input mt-1"
                    value={amendForm.returnFlightNumber}
                    onChange={(e) => setAmendForm((f) => ({ ...f, returnFlightNumber: e.target.value }))}
                  />
                </label>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 px-4 py-3">
              <button type="button" className="btn-secondary text-sm" onClick={() => setSubDialog(null)}>
                Close
              </button>
              <button type="button" className="btn-primary text-sm" disabled={busy} onClick={() => submitAmend()}>
                Save changes
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {subDialog === "sms" ? (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Send SMS"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSubDialog(null);
          }}
        >
          <div className="card w-full max-w-md p-4 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">SMS</h3>
            <p className="mt-1 text-sm text-slate-600">
              Sends to the booking phone via ClickSend when <code className="text-xs">CLICKSEND_USERNAME</code> and{" "}
              <code className="text-xs">CLICKSEND_API_KEY</code> are set. Leave blank for a default message.
            </p>
            <label className="mt-3 block text-sm">
              <span className="font-medium text-slate-700">Message</span>
              <textarea
                className="input mt-1 min-h-[100px]"
                value={smsMessage}
                onChange={(e) => setSmsMessage(e.target.value)}
                placeholder="Optional — default includes booking reference."
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary text-sm" onClick={() => setSubDialog(null)}>
                Close
              </button>
              <button type="button" className="btn-primary text-sm" disabled={busy} onClick={() => sendSms()}>
                Send SMS
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
