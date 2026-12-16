import { useEffect, useState } from "react";
import { vendorApiService } from "../services/vendorApi";

const money = (paise = 0) =>
  `₹${(Number(paise || 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`;

export default function VendorPayoutPanel() {
  const [data, setData] = useState(null);
  const [amount, setAmount] = useState("");
  const [status, setStatus] = useState("");
  const [requestId, setRequestId] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = async () => {
    const params = {};
    if (status) params.status = status;
    if (requestId) params.requestId = requestId;
    if (from) params.from = from;
    if (to) params.to = to;
    const result = await vendorApiService.getVendorPayouts(params);
    setData(result);
  };

  useEffect(() => {
    load().catch((err) => setError(err?.message || "Unable to load payout history"));
  }, [status, requestId, from, to]);

  const submit = async () => {
    if (busy || !amount) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await vendorApiService.requestVendorPayout(Number(amount));
      setAmount("");
      setMessage("Withdrawal request submitted for Admin review.");
      await load();
    } catch (err) {
      setError(err?.message || "Unable to submit withdrawal request");
    } finally {
      setBusy(false);
    }
  };

  const filtered = (data?.payouts || []).filter((p) => !status || p.status === status);

  return (
    <section className="mt-6 space-y-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
      <header>
        <h2 className="text-lg font-bold text-gray-900">Payouts &amp; Withdrawals</h2>
        <p className="text-sm text-gray-500">Request a withdrawal and track verified bank payout status.</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div className="rounded-lg bg-indigo-50 p-3">
          <small className="text-xs text-gray-600">Total earnings</small>
          <div className="text-lg font-bold text-gray-900">{money(data?.totalEarningsPaise)}</div>
        </div>
        <div className="rounded-lg bg-cyan-50 p-3">
          <small className="text-xs text-gray-600">Available balance</small>
          <div className="text-lg font-bold text-gray-900">{money(data?.availableBalancePaise)}</div>
        </div>
        <div className="rounded-lg bg-amber-50 p-3">
          <small className="text-xs text-gray-600">Pending payout</small>
          <div className="text-lg font-bold text-gray-900">{money(data?.pendingPayoutPaise)}</div>
        </div>
        <div className="rounded-lg bg-emerald-50 p-3">
          <small className="text-xs text-gray-600">Total paid</small>
          <div className="text-lg font-bold text-gray-900">{money(data?.totalPaidPaise)}</div>
        </div>
        <div className="rounded-lg bg-gray-50 p-3">
          <small className="text-xs text-gray-600">Commission deductions</small>
          <div className="text-lg font-bold text-gray-900">{money(data?.totalCommissionPaise)}</div>
        </div>
        <div className="rounded-lg bg-gray-50 p-3">
          <small className="text-xs text-gray-600">Commission rate</small>
          <div className="text-lg font-bold text-gray-900">{data?.commissionRate ?? 10}%</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <input
          type="number"
          min="1"
          step="0.01"
          max={(data?.availableBalancePaise || 0) / 100}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Withdrawal amount (₹)"
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <button
          type="button"
          disabled={busy || !amount}
          onClick={submit}
          className="rounded-lg bg-cyan-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {busy ? "Submitting…" : "Withdraw"}
        </button>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="processing">Processing</option>
          <option value="processed">Paid</option>
          <option value="failed">Failed</option>
          <option value="reversed">Reversed</option>
          <option value="rejected">Rejected</option>
        </select>
        <input
          value={requestId}
          onChange={(e) => setRequestId(e.target.value)}
          placeholder="Request ID"
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm"
        />
      </div>

      {message && <p className="text-sm text-emerald-700">{message}</p>}
      {error && <p className="text-sm text-rose-700">{error}</p>}

      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-xs text-gray-500">
              <th className="py-2">Request ID</th>
              <th>Amount</th>
              <th>Status</th>
              <th>Request date</th>
              <th>Payment date</th>
              <th>UTR</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((p) => (
              <tr key={p.id} className="border-b last:border-0">
                <td className="py-2 font-mono">{p.requestId}</td>
                <td>{money(p.amountPaise)}</td>
                <td className="capitalize">{p.status}</td>
                <td>{new Date(p.createdAt).toLocaleDateString("en-IN")}</td>
                <td>{p.completedAt ? new Date(p.completedAt).toLocaleDateString("en-IN") : "—"}</td>
                <td>{p.utr || "—"}</td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="py-5 text-center text-gray-500">
                  No payout requests found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
