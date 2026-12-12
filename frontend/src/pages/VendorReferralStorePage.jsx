import { useEffect, useMemo, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import axios from "axios";
import { Search, ShoppingBag, Store, Sparkles, Tag } from "lucide-react";

const getProductImage = (product) => {
  if (!product) return "";
  if (Array.isArray(product.images) && product.images.length > 0) {
    const primary = product.images.find((img) => img?.isPrimary);
    return (primary?.url || product.images[0]?.url || product.images[0] || "").toString();
  }
  return product.image || "";
};

const buildProductPath = (item, vendorId) => {
  const product = item?.product || {};
  const productId = product._id || item?.productId || "";
  if (!productId) return "/";

  const params = new URLSearchParams();
  if (vendorId) params.set("vendorId", vendorId);
  const assignmentId = item?.assignedProductId || item?.assignmentId || item?._id;
  if (assignmentId) params.set("assignedProductId", String(assignmentId));
  if (item?.shareCode) params.set("ref", String(item.shareCode));

  return `/product/${productId}?${params.toString()}`;
};

export default function VendorReferralStorePage() {
  const { vendorId: paramVendorId } = useParams();
  const [searchParams] = useSearchParams();
  const vendorId = (paramVendorId || searchParams.get("vendorId") || "").trim();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");

  useEffect(() => {
    if (!vendorId) {
      setLoading(false);
      setError("Vendor ID missing in link.");
      return;
    }

    let cancelled = false;
    const fetchAssignedProducts = async () => {
      try {
        setLoading(true);
        setError("");
        const baseUrl = (import.meta.env.VITE_BACKEND_URL || "").replace(/\/+$/, "");
        const res = await axios.get(`${baseUrl}/api/vendor/assigned-products`, {
          params: { vendorId },
        });
        const list = res.data?.assignedProducts || res.data?.products || res.data?.data || [];
        if (!cancelled) {
          setItems(Array.isArray(list) ? list.filter((entry) => entry?.product?._id) : []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.response?.data?.message || "Failed to load referral products.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchAssignedProducts();
    return () => {
      cancelled = true;
    };
  }, [vendorId]);

  const categories = useMemo(() => {
    return Array.from(
      new Set(items.map((item) => item?.product?.category).filter(Boolean))
    );
  }, [items]);

  const filteredItems = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const product = item?.product || {};
      const matchesSearch =
        !query ||
        (product.name || "").toLowerCase().includes(query) ||
        (product.brand || "").toLowerCase().includes(query) ||
        (product.category || "").toLowerCase().includes(query);
      const matchesCategory =
        !selectedCategory || product.category === selectedCategory;
      return matchesSearch && matchesCategory;
    });
  }, [items, searchQuery, selectedCategory]);

  return (
    <div className="min-h-[75vh] bg-gradient-to-b from-emerald-50/40 via-white to-slate-50/60 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="rounded-3xl border border-emerald-100 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 border border-emerald-200/70">
                <Store className="w-3.5 h-3.5" />
                Partner Referral Store
              </div>
              <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Recommended Wellness Products
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Browse curated products shared through your partner&apos;s QR store.
              </p>
            </div>
            <div className="inline-flex items-center gap-2 self-start md:self-auto rounded-2xl bg-emerald-600 px-4 py-2.5 text-white shadow-sm">
              <Sparkles className="w-4 h-4" />
              <span className="text-sm font-semibold">
                {items.length} Referral Products
              </span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative sm:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search referral products by name, brand, or category..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/60 pl-10 pr-4 py-2.5 text-sm text-slate-800 placeholder:text-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-sm text-slate-800 focus:border-emerald-500 focus:bg-white focus:outline-none"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div
                key={idx}
                className="rounded-2xl border border-slate-100 bg-white p-3 animate-pulse space-y-3"
              >
                <div className="aspect-square rounded-xl bg-slate-100" />
                <div className="h-4 w-3/4 rounded bg-slate-100" />
                <div className="h-4 w-1/2 rounded bg-slate-100" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center text-rose-700 text-sm font-medium">
            {error}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center space-y-3">
            <ShoppingBag className="w-10 h-10 text-slate-300 mx-auto" />
            <h2 className="text-lg font-semibold text-slate-800">No referral products found</h2>
            <p className="text-sm text-slate-500">
              {searchQuery || selectedCategory
                ? "Try clearing your search or category filter."
                : "This partner does not have any assigned referral products yet."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {filteredItems.map((item) => {
              const product = item.product;
              const imgUrl = getProductImage(product);
              const salePrice = Number(product.discountPrice || product.price || 0);
              const mrpPrice = Number(product.price || 0);
              const hasDiscount = mrpPrice > salePrice && salePrice > 0;

              return (
                <Link
                  key={item._id || product._id}
                  to={buildProductPath(item, vendorId)}
                  className="group rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md flex flex-col"
                >
                  <div className="relative aspect-square bg-slate-50 overflow-hidden">
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={product.name}
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        loading="lazy"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-slate-300">
                        <ShoppingBag className="w-10 h-10" />
                      </div>
                    )}
                    {product.category && (
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-slate-700 shadow-sm">
                        <Tag className="w-2.5 h-2.5 text-emerald-600" />
                        {product.category}
                      </span>
                    )}
                  </div>

                  <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      {product.brand && (
                        <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700">
                          {product.brand}
                        </p>
                      )}
                      <h3 className="mt-0.5 text-sm font-semibold text-slate-900 line-clamp-2 group-hover:text-emerald-700 transition-colors">
                        {product.name}
                      </h3>
                    </div>

                    <div className="pt-2 border-t border-slate-100 flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-base font-bold text-slate-900">
                          ₹{salePrice}
                        </span>
                        {hasDiscount && (
                          <span className="text-xs text-slate-400 line-through">
                            ₹{mrpPrice}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-semibold text-emerald-700 group-hover:underline">
                        View →
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
