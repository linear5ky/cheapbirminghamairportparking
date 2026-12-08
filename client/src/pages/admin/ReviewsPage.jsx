import { useEffect, useState } from "react";
import { useAuth } from "../../context/AuthContext.jsx";
import { api } from "../../services/api.js";
import { Spinner } from "../../components/Spinner.jsx";
import { StatusPill } from "../../components/StatusPill.jsx";
import { TableRowActionsMenu } from "../../components/TableRowActionsMenu.jsx";

export const ReviewsPage = () => {
  const { token } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reviews, setReviews] = useState([]);
  const [stats, setStats] = useState([]);

  const load = async () => {
    setLoading(true);
    try {
      const [reviewRes, statsRes] = await Promise.all([
        api.request("/reviews", {}, token),
        api.request("/reviews/stats", {}, token)
      ]);
      setReviews(reviewRes.data);
      setStats(statsRes.data);
      setError("");
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const updateStatus = async (id, status) => {
    try {
      await api.request(
        `/reviews/${id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status })
        },
        token
      );
      await load();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {error ? (
        <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
          {error}
        </p>
      ) : null}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {stats.map((row) => (
          <article className="card" key={row.airport}>
            <p className="text-sm text-slate-500">{row.airport}</p>
            <h2 className="mt-1 text-2xl font-bold">{row.average.toFixed(2)} / 5</h2>
            <p className="text-sm text-slate-600">{row.total} reviews</p>
            <p className="mt-2 text-xs text-slate-500">
              5*: {row.stars[5]} | 4*: {row.stars[4]} | 3*: {row.stars[3]} | 2*: {row.stars[2]} | 1*: {row.stars[1]}
            </p>
          </article>
        ))}
      </section>

      <section className="card">
        <h3 className="text-lg font-semibold text-slate-900">Moderate reviews</h3>
        {loading ? <Spinner label="Loading reviews..." /> : null}
        {!loading ? (
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="text-left text-slate-500">
                <tr>
                  <th className="px-3 py-2">Reference</th>
                  <th className="px-3 py-2">Rating</th>
                  <th className="px-3 py-2">Comment</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((item) => (
                  <tr key={item._id} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      <p className="font-medium text-slate-900">{item.reference}</p>
                      <p className="text-xs text-slate-500">{item.airport || "Unknown airport"}</p>
                    </td>
                    <td className="px-3 py-2">{item.rating}/5</td>
                    <td className="px-3 py-2">
                      <p className="max-w-xl truncate">{item.description}</p>
                    </td>
                    <td className="px-3 py-2">
                      <StatusPill value={item.status} />
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      <TableRowActionsMenu
                        align="right"
                        items={[
                          { label: "Publish", onClick: () => updateStatus(item._id, "published") },
                          { label: "Hide", onClick: () => updateStatus(item._id, "hidden") },
                          { type: "divider" },
                          { label: "Delete", danger: true, onClick: () => updateStatus(item._id, "deleted") }
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
};
