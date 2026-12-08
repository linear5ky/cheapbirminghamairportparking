import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { EmptyState } from "../../components/EmptyState.jsx";
import { Spinner } from "../../components/Spinner.jsx";
import { TableRowActionsMenu } from "../../components/TableRowActionsMenu.jsx";
import { useAuth } from "../../context/AuthContext.jsx";
import { api, productLogoUrl } from "../../services/api.js";
import { ProductCreateWizard } from "./ProductCreateWizard.jsx";

const PAGE_SIZE = 10;

/** Match reference `products/view.php` + `Products::get()` (`d-m-Y`). */
function formatProductCreatedAt(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

/** Single string to match against (case-insensitive substring search in the browser). */
function adminProductSearchHaystack(item) {
  const parts = [
    item.code,
    item.name,
    item.supplierCode,
    item.airport,
    item.linkedProductCode,
    item.commission,
    item.logo,
    item.telephone,
    item.createdAt != null ? String(item.createdAt) : "",
    item.createdAt != null ? formatProductCreatedAt(item.createdAt) : ""
  ];
  return parts
    .filter((v) => v != null && String(v).trim() !== "")
    .map((v) => String(v).toLowerCase())
    .join(" ");
}

function adminProductsMatchSearch(item, rawQuery) {
  const q = String(rawQuery ?? "").trim().toLowerCase();
  if (!q) return true;
  return adminProductSearchHaystack(item).includes(q);
}

export const ProductsPage = () => {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const canWrite = user?.permissions?.includes("products:write");

  const [allProducts, setAllProducts] = useState([]);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [searchInput, setSearchInput] = useState("");

  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [duplicateBusyId, setDuplicateBusyId] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.request("/products", {}, token);
      setAllProducts(Array.isArray(response.data) ? response.data : []);
      setError("");
    } catch (err) {
      setError(err.message);
      setAllProducts([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  const searchTrimmed = useMemo(() => searchInput.trim(), [searchInput]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  useEffect(() => {
    setPage(1);
  }, [searchTrimmed]);

  const filteredProducts = useMemo(
    () => allProducts.filter((item) => adminProductsMatchSearch(item, searchInput)),
    [allProducts, searchInput]
  );

  const pagedProducts = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, page]);

  const totalFiltered = filteredProducts.length;

  const runDuplicate = async (id) => {
    if (!canWrite) return;
    setDuplicateBusyId(id);
    setActionError("");
    try {
      const res = await api.request(`/products/${id}/duplicate`, { method: "POST" }, token);
      const newId = res.data?._id;
      if (newId) navigate(`/admin/products/${newId}/range`);
      else await fetchProducts();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setDuplicateBusyId(null);
    }
  };

  const runDelete = async () => {
    if (!deleteConfirmId || !canWrite) return;
    setDeleteBusy(true);
    setActionError("");
    try {
      await api.request(`/products/${deleteConfirmId}`, { method: "DELETE" }, token);
      setDeleteConfirmId(null);
      await fetchProducts();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setDeleteBusy(false);
    }
  };

  const noRows = !loading && totalFiltered === 0;
  const noProductsAtAll = noRows && allProducts.length === 0;
  const noSearchMatches = noRows && allProducts.length > 0 && searchTrimmed !== "";

  return (
    <div className="space-y-6">
      <section className="card">
        <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-slate-900">Products</h2>
            <p className="text-sm text-slate-600">
              Your parking products. Use <strong>Edit product</strong> for details and add-ons, and{" "}
              <strong>Manage range</strong> for rates, date rules, close-outs, and extra pricing.
            </p>
          </div>
          {canWrite ? (
            <div className="flex w-full shrink-0 justify-end sm:w-auto">
              <button type="button" className="btn-primary shrink-0" onClick={() => setCreateOpen(true)}>
                Add product
              </button>
            </div>
          ) : null}
        </div>

        {loading ? <Spinner label="Loading products..." /> : null}
        {error ? (
          <p className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {error}
          </p>
        ) : null}
        {actionError ? (
          <p className="mb-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700" role="alert">
            {actionError}
          </p>
        ) : null}

        {!loading ? (
          <div className="mb-4 max-w-md">
            <label htmlFor="products-search" className="mb-1 block text-xs font-medium text-slate-600">
              Filter products
            </label>
            <input
              id="products-search"
              type="search"
              autoComplete="off"
              placeholder="Substring in code, name, parent, airport…"
              className="input w-full text-sm"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
          </div>
        ) : null}

        {noProductsAtAll ? (
          <EmptyState
            title="No products found"
            subtitle={canWrite ? "Use Add product to run through the creation wizard." : "No products available."}
          />
        ) : null}

        {noSearchMatches ? (
          <EmptyState
            title="No matching products"
            subtitle="Clear the filter or try another substring from code, name, airport, etc."
          />
        ) : null}

        {!loading && !pagedProducts.length && totalFiltered > 0 ? (
          <p className="text-sm text-slate-600">
            No products on this page.{" "}
            <button type="button" className="font-medium text-brand-800 underline" onClick={() => setPage(1)}>
              Go to first page
            </button>
          </p>
        ) : null}

        {!loading && pagedProducts.length ? (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-slate-500">
                  <tr>
                    <th className="px-3 py-2">Created at</th>
                    <th className="px-3 py-2">Logo</th>
                    <th className="px-3 py-2">Code</th>
                    <th className="px-3 py-2">Name</th>
                    <th className="px-3 py-2">Airport</th>
                    <th className="px-3 py-2">Linked</th>
                    <th className="px-3 py-2">Commission</th>
                    <th className="px-3 py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedProducts.map((item) => (
                    <tr key={item._id} className="border-t border-slate-100">
                      <td className="whitespace-nowrap px-3 py-2 text-slate-700">
                        {formatProductCreatedAt(item.createdAt)}
                      </td>
                      <td className="px-3 py-2">
                        {productLogoUrl(item.logo) ? (
                          <img
                            src={productLogoUrl(item.logo)}
                            alt=""
                            width={30}
                            height={30}
                            className="h-[30px] w-[30px] rounded object-contain"
                            loading="lazy"
                          />
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs font-semibold text-slate-900">{item.code}</td>
                      <td className="px-3 py-2 font-medium text-slate-900">{item.name}</td>
                      <td
                        className="px-3 py-2 font-mono text-xs text-slate-800"
                        title={item.airport ? `IATA / site: ${item.airport}` : undefined}
                      >
                        {item.supplierCode || "—"}
                      </td>
                      <td className="px-3 py-2 font-mono text-xs text-slate-700">{item.linkedProductCode || "—"}</td>
                      <td className="px-3 py-2 text-slate-700">
                        {item.commission !== "" && item.commission != null ? item.commission : "—"}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <TableRowActionsMenu
                          align="right"
                          items={[
                            { label: "Manage range", to: `/admin/products/${item._id}/range` },
                            { label: "Edit product", to: `/admin/products/${item._id}/edit` },
                            ...(canWrite
                              ? [
                                  {
                                    label: duplicateBusyId === item._id ? "Duplicating…" : "Duplicate",
                                    disabled: duplicateBusyId === item._id,
                                    onClick: () => runDuplicate(item._id)
                                  },
                                  { type: "divider" },
                                  {
                                    label: "Delete",
                                    danger: true,
                                    onClick: () => setDeleteConfirmId(item._id)
                                  }
                                ]
                              : [])
                          ]}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-end gap-3">
              <p className="text-xs text-slate-500">
                Showing {pagedProducts.length} of {totalFiltered}
                {searchTrimmed ? ` (filtered from ${allProducts.length})` : ""} — page {page} of{" "}
                {Math.max(1, Math.ceil(totalFiltered / PAGE_SIZE))}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  className="btn-secondary text-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="btn-secondary text-sm"
                  disabled={page * PAGE_SIZE >= totalFiltered}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            </div>
          </>
        ) : null}
      </section>

      {deleteConfirmId && canWrite ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="card w-full max-w-md">
            <h3 className="text-lg font-semibold text-slate-900">Delete product?</h3>
            <p className="mt-2 text-sm text-slate-600">
              The product is soft-deleted: it will no longer appear here or in active booking flows.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" className="btn-secondary" onClick={() => setDeleteConfirmId(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary bg-rose-600 hover:bg-rose-700"
                disabled={deleteBusy}
                onClick={runDelete}
              >
                {deleteBusy ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <ProductCreateWizard
        open={createOpen}
        token={token}
        onClose={() => setCreateOpen(false)}
        onCreated={() => {
          setPage(1);
          setSearchInput("");
          fetchProducts();
        }}
      />
    </div>
  );
};
