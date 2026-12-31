import { useEffect, useState } from "react";
import axios from "axios";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

const getProductImage = (product) => {
  const firstVariant =
    Array.isArray(product?.variants) && product.variants.length > 0
      ? product.variants[0]
      : null;
  const raw =
    (Array.isArray(product?.images) &&
      product.images.length > 0 &&
      (typeof product.images[0] === "string"
        ? product.images[0]
        : product.images[0]?.url)) ||
    firstVariant?.image ||
    product?.thumbnail ||
    "https://cdn-icons-png.flaticon.com/512/4076/4076504.png";
  return raw;
};

const DealStyleCard = ({ product }) => {
  const firstVariant =
    Array.isArray(product?.variants) && product.variants.length > 0
      ? product.variants[0]
      : null;
  const mrp = Number(firstVariant?.price ?? product?.price ?? 0);
  const selling = Number(
    firstVariant?.discountPrice ?? product?.discountPrice ?? mrp
  );
  const hasDiscount = mrp > 0 && selling > 0 && mrp > selling;
  const pct = hasDiscount ? Math.round(((mrp - selling) / mrp) * 100) : 0;
  const imgSrc = getProductImage(product);
  const url = `/product/${product?.slug || product?._id}`;

  return (
    <Link
      to={url}
      className="group shrink-0 w-[160px] sm:w-[190px] snap-start flex flex-col"
    >
      <div className="relative aspect-square w-full rounded-2xl overflow-hidden bg-white border border-herb-ink/5">
        <img
          src={imgSrc}
          alt={product?.name || "Product"}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        {pct > 0 && (
          <span className="absolute top-2.5 left-2.5 rounded-full bg-herb-ink text-herb-background text-[10px] font-bold px-2 py-0.5 leading-tight">
            {pct}% off
          </span>
        )}
      </div>
      <div className="mt-2.5 space-y-0.5 px-0.5">
        {product?.brand && (
          <p className="text-[10px] font-semibold uppercase tracking-wider text-herb-muted-foreground truncate">
            {product.brand}
          </p>
        )}
        <h3 className="text-xs sm:text-sm font-medium text-herb-ink line-clamp-1">
          {product?.name}
        </h3>
        <div className="flex items-baseline gap-1.5 pt-0.5">
          <span className="text-xs sm:text-sm font-bold text-herb-ink">
            ₹{selling.toLocaleString("en-IN")}
          </span>
          {hasDiscount && (
            <span className="text-[11px] text-herb-muted-foreground line-through">
              ₹{mrp.toLocaleString("en-IN")}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
};

const DynamicProductSection = () => {
  const [sections, setSections] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const loadSections = async () => {
      try {
        const res = await axios.get(
          `${import.meta.env.VITE_BACKEND_URL}/api/home-sections`
        );
        if (active && res.data?.success && Array.isArray(res.data.sections)) {
          setSections(res.data.sections);
        }
      } catch {
        // Silently hide on error; never fall back to automatic products
      } finally {
        if (active) setLoading(false);
      }
    };
    loadSections();
    return () => {
      active = false;
    };
  }, []);

  if (loading || sections.length === 0) return null;

  const nonEmptySections = sections.filter(
    (s) => Array.isArray(s.products) && s.products.length > 0
  );

  if (nonEmptySections.length === 0) return null;

  return (
    <>
      {nonEmptySections.map((section) => (
        <section key={section._id || section.slug} className="scroll-mt-32">
          <div className="flex items-end justify-between mb-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-herb-ink">
                {section.title}
              </h2>
              {section.subtitle && (
                <p className="text-sm text-herb-muted-foreground mt-1">
                  {section.subtitle}
                </p>
              )}
            </div>
            <Link
              to="/collections/all"
              className="inline-flex items-center gap-1 text-xs sm:text-sm font-semibold text-herb-wood-dark hover:text-herb-ink transition-colors shrink-0"
            >
              View all
              <ChevronRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </Link>
          </div>

          <div className="flex gap-4 overflow-x-auto no-scrollbar pb-2 snap-x snap-mandatory">
            {section.products.map((product) => (
              <DealStyleCard key={product._id} product={product} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
};

export default DynamicProductSection;
