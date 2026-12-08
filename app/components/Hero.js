"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { API_ORIGIN_URL } from "../lib/api/core";
import { getActiveHomepageBanners } from "../lib/api/merchant";
import { sanitizeHref } from "../lib/url";

const MAX_SLIDES = 10;

const DEFAULT_PLATFORM_BANNERS = [
  { url: "/images/platform-banners/platform_banner_1.png", href: null, isFallback: true, id: "fallback_0" },
  { url: "/images/platform-banners/platform_banner_2.png", href: null, isFallback: true, id: "fallback_1" },
  { url: "/images/platform-banners/platform_banner_3.jpg", href: null, isFallback: true, id: "fallback_2" },
  { url: "/images/platform-banners/platform_banner_4.png", href: null, isFallback: true, id: "fallback_3" },
];

function isRemoteUrl(url) {
  const normalized = String(url || "").trim();
  if (!normalized) return false;
  return /^(https?:\/\/|data:|blob:)/i.test(normalized);
}

function extractBannerImageUrl(item) {
  if (!item) return null;
  if (typeof item === "string") return item;
  return (
    item.imageUrl ||
    item.imageURL ||
    item.bannerImageUrl ||
    item.bannerImageURL ||
    item.bannerImage ||
    item.image ||
    null
  );
}

function normalizeImageUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return null;
  if (/^(data:|blob:)/i.test(url)) return url;
  if (isRemoteUrl(url) || url.startsWith("/")) return url;

  // If backend stored a relative path, prefer prefixing with configured API URL.
  const apiBase = API_ORIGIN_URL;
  if (apiBase) {
    const base = apiBase.replace(/\/$/, "");
    const path = url.replace(/\\/g, "/").replace(/^\//, "");
    return `${base}/${path}`;
  }

  return url.replace(/\\/g, "/");
}

function extractMerchantId(item) {
  const raw = String(item?.merchantId || "").trim();
  if (raw && !raw.startsWith("shop-")) {
    return raw;
  }
  return "";
}

function parseDateValue(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function getBannerDisplayStatus(item) {
  const rawStatus = String(item?.status || "").trim().toLowerCase();
  if (rawStatus === "rejected") return "rejected";
  if (rawStatus === "under_review" || rawStatus === "pending") return "under_review";

  const startDate = parseDateValue(item?.startDate || item?.start || item?.start_date);
  const endDate = parseDateValue(item?.endDate || item?.end || item?.end_date);
  const now = new Date();

  if (startDate && now < startDate) return "upcoming";
  if (endDate && now > endDate) return "expired";
  if (rawStatus === "active" || rawStatus === "approved") return "active";
  if (!startDate && !endDate) return rawStatus || "active";
  return "active";
}

export default function Hero() {
  const [slides, setSlides] = useState(DEFAULT_PLATFORM_BANNERS);
  const [current, setCurrent] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [loading, setLoading] = useState(false);
  const failedUrlsRef = useRef(new Set());

  const searchParams = useSearchParams();
  const urlLocation = searchParams ? searchParams.get("location") : "";

  useEffect(() => {
    let isMounted = true;

    async function loadHomepageBanners() {
      try {
        if (isMounted && slides.length === 0) {
          setLoading(true);
        }

        let city = "";
        let fullLocation = "";
        let labelStr = urlLocation || "";

        try {
          const stored = localStorage.getItem("golo_current_location");
          if (stored) {
            const parsed = JSON.parse(stored);
            if (parsed?.city) {
              // Use the exact city provided by the GPS/Location API
              city = parsed.city;
            }
            if (parsed?.fullLocation) {
              fullLocation = parsed.fullLocation;
            } else if (parsed?.label) {
              fullLocation = parsed.label;
            }
            if (!labelStr) {
              labelStr = parsed?.label || "";
            }
          }
        } catch (e) {
          console.warn("Failed to parse city location from localStorage", e);
        }

        // If no explicit city was found in storage, fallback to parsing the label
        if (!city && labelStr) {
          // Extract the most significant area (usually at the start of the short label)
          const parts = labelStr.split(",");
          city = parts[0].trim();
        }

        // Always pass the most complete string we have as fullLocation
        const locationToSend = fullLocation || labelStr || city;

        const res = await getActiveHomepageBanners(MAX_SLIDES, city, locationToSend);

        const bannerCandidate =
          res?.data?.data ??
          res?.data?.rows ??
          res?.data ??
          res?.rows ??
          res;

        const rows = Array.isArray(bannerCandidate)
          ? bannerCandidate
          : Array.isArray(bannerCandidate?.rows)
            ? bannerCandidate.rows
            : [];

        if (process.env.NODE_ENV !== "production") {
          // Helps quickly confirm if backend is returning data at all.
          console.log("[Hero] Active banners response:", res);
          console.log("[Hero] Active banners rows:", rows);
        }

        const dynamicSlides = rows
          .filter((item) => getBannerDisplayStatus(item) === "active")
          .map((item) => {
            const imageUrl = normalizeImageUrl(extractBannerImageUrl(item));
            if (!imageUrl) return null;

            const merchantId = extractMerchantId(item);
            const href = merchantId
              ? `/nearby-deals/store?merchantId=${encodeURIComponent(merchantId)}`
              : null;

            return {
              url: imageUrl,
              href,
              id: item._id || item.id,
              rawTitle: item.bannerTitle || "",
            };
          })
          .filter(Boolean);

        const platformBanners = [
          { url: "/images/platform-banners/platform_banner_1.png", href: null },
          { url: "/images/platform-banners/platform_banner_2.png", href: null },
          { url: "/images/platform-banners/platform_banner_3.jpg", href: null },
          { url: "/images/platform-banners/platform_banner_4.png", href: null },
        ];

        let finalSlides = [];
        const D = dynamicSlides.length;

        // 1. If no dynamic banners, just fill with 4 globals (slider size 4)
        if (D === 0) {
          finalSlides = platformBanners.map((p, idx) => ({
            ...p,
            isFallback: true,
            id: `fallback_${idx}`,
          }));
        } 
        // 2. If 10 or more dynamic banners, just take the first 10
        else if (D >= MAX_SLIDES) {
          finalSlides = dynamicSlides.slice(0, MAX_SLIDES);
        } 
        // 3. If 1 to 9 dynamic banners, fill exactly 10 slots
        else {
          // User requirement: 10 slots total. Pad with global platform banners.
          // Do not repeat merchant banners. Only use the D dynamic banners, and (10 - D) global banners.
          const globalPaddingCount = MAX_SLIDES - D;
          const globalPadding = [];
          
          for (let i = 0; i < globalPaddingCount; i++) {
            globalPadding.push({
              ...platformBanners[i % platformBanners.length],
              isFallback: true,
              id: `fallback_pad_${i}`
            });
          }

          // Interleave to maximize distance between banners
          // We have exactly 10 slots. We place the D dynamic banners at evenly spaced indices.
          const slots = new Array(MAX_SLIDES).fill(null);
          
          for (let i = 0; i < D; i++) {
            // Calculate a spaced index for the dynamic banner
            const idx = Math.round(i * (MAX_SLIDES / D));
            // In case of rounding collisions (should not happen for D < 10, but to be safe)
            let placeIdx = idx % MAX_SLIDES;
            while (slots[placeIdx] !== null) {
              placeIdx = (placeIdx + 1) % MAX_SLIDES;
            }
            slots[placeIdx] = dynamicSlides[i];
          }

          // Fill the remaining null slots with the global padding banners
          let pIdx = 0;
          for (let i = 0; i < MAX_SLIDES; i++) {
            if (slots[i] === null) {
              slots[i] = globalPadding[pIdx++];
            }
          }

          finalSlides = slots;
        }


        if (isMounted) {
          const clamped = finalSlides.slice(0, MAX_SLIDES);
          setSlides(clamped);
          setCurrent(0);
        }
      } catch {
        if (isMounted) {
          // Gracefully fallback to default platform banners if backend is temporarily unreachable
          const defaultPlatformBanners = [
            { url: "/images/platform-banners/platform_banner_1.png", href: null, isFallback: true, id: "fallback_0" },
            { url: "/images/platform-banners/platform_banner_2.png", href: null, isFallback: true, id: "fallback_1" },
            { url: "/images/platform-banners/platform_banner_3.jpg", href: null, isFallback: true, id: "fallback_2" },
            { url: "/images/platform-banners/platform_banner_4.png", href: null, isFallback: true, id: "fallback_3" },
          ];
          setSlides(defaultPlatformBanners);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadHomepageBanners();

    window.addEventListener('locationUpdated', loadHomepageBanners);

    return () => {
      isMounted = false;
      window.removeEventListener('locationUpdated', loadHomepageBanners);
    };
  }, [urlLocation]);

  // Auto slide
  useEffect(() => {
    if (!slides.length || isHovered) return;
    if (current >= slides.length) {
      setCurrent(0);
      return;
    }

    const interval = setInterval(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, 4000);

    return () => clearInterval(interval);
  }, [slides, isHovered, current]);

  const handleNext = () => {
    if (slides.length <= 1) return;
    setCurrent((prev) => (prev + 1) % slides.length);
  };

  const handlePrev = () => {
    if (slides.length <= 1) return;
    setCurrent((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const getSlideClasses = (index, current, length) => {
    if (length <= 1) return "opacity-100 z-30 scale-100 translate-x-0 rounded-[20px] sm:rounded-[32px] shadow-[0_20px_50px_rgba(0,0,0,0.22)] ring-1 ring-black/5";

    const diff = (index - current + length) % length;
    
    if (diff === 0) {
      // Active slide (Center)
      return "opacity-100 z-30 scale-100 translate-x-0 rounded-[20px] sm:rounded-[32px] shadow-[0_20px_50px_rgba(0,0,0,0.22)] ring-1 ring-black/5";
    } else if (diff === 1) {
      // Next slide (Right)
      return "opacity-60 z-20 scale-[0.80] translate-x-[94%] blur-[2px] rounded-[20px] sm:rounded-[32px] shadow-[0_12px_30px_rgba(0,0,0,0.14)] cursor-pointer hover:opacity-80";
    } else if (diff === length - 1) {
      // Prev slide (Left)
      return "opacity-60 z-20 scale-[0.80] -translate-x-[94%] blur-[2px] rounded-[20px] sm:rounded-[32px] shadow-[0_12px_30px_rgba(0,0,0,0.14)] cursor-pointer hover:opacity-80";
    } else {
      // Hidden slides
      return "opacity-0 z-10 scale-50 translate-x-0 rounded-[20px] sm:rounded-[32px] pointer-events-none";
    }
  };

  const handleImageError = (url) => {
    const normalized = String(url || "");
    if (!normalized) return;
    if (failedUrlsRef.current.has(normalized)) return;
    failedUrlsRef.current.add(normalized);

    if (process.env.NODE_ENV !== "production") {
      console.warn("[Hero] Failed to load banner image:", normalized);
    }

    setSlides((prev) => {
      const next = prev.filter((slide) => slide.url !== normalized);
      return next;
    });
  };

  const imageClassName =
    "absolute inset-0 h-full w-full object-fill object-center rounded-[20px] sm:rounded-[32px]";

  if (loading) {
    return (
      <section className="relative w-full overflow-hidden bg-transparent">
        <div className="relative h-[170px] w-full bg-[#ece9e1]/60 sm:h-[360px] sm:aspect-auto md:h-[450px] lg:h-[530px]" />
      </section>
    );
  }

  if (!slides.length) {
    return null;
  }

  return (
    <section className="relative w-full overflow-hidden bg-transparent">

      {/* Carousel Wrapper */}
      <div 
        className="relative flex items-center justify-center w-full h-[200px] sm:h-[380px] md:h-[450px] lg:h-[550px] overflow-hidden px-4 sm:px-10 py-6"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        <div className="relative w-full max-w-[1400px] h-full flex items-center justify-center">
          {slides.map((slide, index) => {
            const isActive = index === current;
            const diff = (index - current + slides.length) % slides.length;
            const isClickableSide = diff === 1 || diff === slides.length - 1;

            return (
              <div
                key={index}
                onClick={isClickableSide ? () => setCurrent(index) : undefined}
                className={`absolute w-[90%] sm:w-[90%] max-w-[1250px] h-full transition-all duration-700 ease-in-out ${getSlideClasses(index, current, slides.length)}`}
              >
                {/* Dark Overlay for non-active slides */}
                {!isActive && (
                  <div className="absolute inset-0 bg-black/30 rounded-[20px] sm:rounded-[32px] z-10 pointer-events-none transition-opacity duration-700"></div>
                )}
                
                {sanitizeHref(slide.href) ? (
                  <Link
                    href={isActive ? sanitizeHref(slide.href) : '#'}
                    className={`absolute inset-0 block ${isActive ? 'cursor-pointer' : 'cursor-default'}`}
                    aria-label={`Open merchant store for banner ${index + 1}`}
                    onClick={(e) => {
                      if (!isActive) e.preventDefault(); // Prevent navigating if clicking side slide
                    }}
                  >
                    {isRemoteUrl(slide.url) ? (
                      <img
                        src={slide.url}
                        alt={`Slide ${index + 1}`}
                        className={imageClassName}
                        loading={index === 0 ? "eager" : "lazy"}
                        fetchPriority={index === 0 ? "high" : "auto"}
                        referrerPolicy="no-referrer"
                        onError={() => handleImageError(slide.url)}
                      />
                    ) : (
                      <Image
                        src={slide.url}
                        alt={`Slide ${index + 1}`}
                        fill
                        unoptimized={!isRemoteUrl(slide.url)}
                        priority={index === 0}
                        sizes="100vw"
                        className="object-fill object-center rounded-[20px] sm:rounded-[32px]"
                        onError={() => handleImageError(slide.url)}
                      />
                    )}
                  </Link>
                ) : (
                  <div className="absolute inset-0 block">
                    {isRemoteUrl(slide.url) ? (
                      <img
                        src={slide.url}
                        alt={`Slide ${index + 1}`}
                        className={imageClassName}
                        loading={index === 0 ? "eager" : "lazy"}
                        fetchPriority={index === 0 ? "high" : "auto"}
                        referrerPolicy="no-referrer"
                        onError={() => handleImageError(slide.url)}
                      />
                    ) : (
                      <Image
                        src={slide.url}
                        alt={`Slide ${index + 1}`}
                        fill
                        unoptimized={!isRemoteUrl(slide.url)}
                        priority={index === 0}
                        sizes="100vw"
                        className="object-fill object-center rounded-[20px] sm:rounded-[32px]"
                        onError={() => handleImageError(slide.url)}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* Navigation Arrows */}
          {slides.length > 1 && (
            <>
              <button 
                onClick={handlePrev}
                className="absolute left-2 sm:left-4 md:left-6 lg:left-8 z-40 bg-white/80 hover:bg-white text-gray-800 p-2 sm:p-3 rounded-full shadow-lg backdrop-blur-sm transition-all transform hover:scale-110 active:scale-95"
                aria-label="Previous Slide"
              >
                <ChevronLeft size={24} className="sm:w-8 sm:h-8" strokeWidth={2.5} />
              </button>
              <button 
                onClick={handleNext}
                className="absolute right-2 sm:right-4 md:right-6 lg:right-8 z-40 bg-white/80 hover:bg-white text-gray-800 p-2 sm:p-3 rounded-full shadow-lg backdrop-blur-sm transition-all transform hover:scale-110 active:scale-95"
                aria-label="Next Slide"
              >
                <ChevronRight size={24} className="sm:w-8 sm:h-8" strokeWidth={2.5} />
              </button>
            </>
          )}

        </div>
      </div>
    </section>
  );
}
