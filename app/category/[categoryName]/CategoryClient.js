"use client";

import { useState, useEffect, useCallback, Suspense, useMemo, useRef } from "react";
import { useParams, useSearchParams, useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import CategoryBar from "../../components/CategoryBar";
import { getAdsByCategory, searchAds, getNearbyAds, trackAdView, trackAdContactClick } from "../../lib/api/ads";;
import { useAuth } from "../../context/AuthContext";
import AuthRequiredModal from "../../components/AuthRequiredModal";

import {
    GraduationCap,
    Car,
    Home,
    Briefcase,
    Smartphone,
    Tv,
    HeartHandshake,
    Store,
    Moon,
    Search,
    Wrench,
    User,
    PawPrint,
    Plane,
    Armchair,
    Megaphone,
    Package,
    Folder,
    AlertTriangle
} from "lucide-react";

const chatButtonClass =
    "bg-[#157a4f] text-white font-semibold shadow-[0_10px_22px_rgba(21,122,79,0.26)] hover:bg-[#126542] transition-colors";

const callButtonClass =
    "bg-[#efb02e] text-[#1f2329] font-semibold shadow-[0_10px_22px_rgba(239,176,46,0.28)] hover:bg-[#d79d25] transition-colors";

const CATEGORY_ICONS = {
    "Education": GraduationCap,
    "Vehicle": Car,
    "Property": Home,
    "Employment": Briefcase,
    "Mobiles": Smartphone,
    "Electronics": Tv,
    "Electronics & Home appliances": Tv,
    "Matrimonial": HeartHandshake,
    "Business": Store,
    "Astrology": Moon,
    "Lost & Found": Search,
    "Service": Wrench,
    "Personal": User,
    "Pets": PawPrint,
    "Travel": Plane,
    "Furniture": Armchair,
    "Public Notice": Megaphone,
    "Other": Package,
};

const SORT_OPTIONS = [
    { label: "Newest First", value: "createdAt_desc" },
    { label: "Oldest First", value: "createdAt_asc" },
    { label: "Price: Low to High", value: "price_asc" },
    { label: "Price: High to Low", value: "price_desc" },
];

const normalizeListingType = (value) => {
    if (!value) return "";
    const lowered = String(value).trim().toLowerCase();
    if (["buy", "sell", "sale", "for sale", "purchase"].includes(lowered)) {
        return "sell";
    }
    if (["rent", "rental", "to rent", "lease"].includes(lowered)) {
        return "rent";
    }
    return lowered;
};

const getAdListingType = (ad) => {
    const candidates = [
        ad?.subCategory,
        ad?.sub_category,
        ad?.categorySpecificData?.listingType,
        ad?.categorySpecificData?.subCategory,
        ad?.categorySpecificData?.type,
        ad?.categorySpecificData?.tributeType,
        ad?.propertyData?.listingType,
        ad?.propertyData?.subCategory,
        ad?.vehicleData?.listingType,
        ad?.vehicleData?.subCategory,
        ad?.vehicleData?.type,
        ad?.listingType,
        ad?.type,
    ];

    for (const item of candidates) {
        if (typeof item === "string" && item.trim().length > 0) {
            const normalized = normalizeListingType(item);
            if (normalized) return normalized;
        }
    }

    if (String(ad?.category || "").toLowerCase() === "property") {
        if (ad?.propertyData?.rent || ad?.categorySpecificData?.rent) return "rent";
        if (ad?.propertyData?.askingPrice || ad?.categorySpecificData?.askingPrice || ad?.categorySpecificData?.bhk) return "sell";
    }

    if (String(ad?.category || "").toLowerCase() === "vehicle") {
        if (ad?.vehicleData?.rentAmount || ad?.categorySpecificData?.rentAmount) return "rent";
        if (ad?.vehicleData?.price || ad?.categorySpecificData?.price) return "sell";
    }

    return "";
};

const BIG_CARD_LAYOUT = {
    col: "col-span-12 lg:col-span-6",
    row: "row-span-2",
};

const SMALL_CARD_LAYOUT = {
    col: "col-span-12 sm:col-span-6 lg:col-span-3",
    row: "row-span-1",
};

function getAdTemplateType(ad) {
    if (ad?.templateId === 1) return "big";
    if (ad?.templateId === 3) return "text";
    return "small";
}

function assignBentoLayout(adsList) {
    return adsList.map((ad) => {
        const type = getAdTemplateType(ad);
        const layout = type === "big" ? BIG_CARD_LAYOUT : SMALL_CARD_LAYOUT;
        return { ...ad, ...layout, type };
    });
}

function getSafeImageSrc(value) {
    if (!value || typeof value !== "string") return "/images/placeholder.webp";
    const src = value.trim();
    if (!src) return "/images/placeholder.webp";
    if (src.startsWith("/")) return src;
    if (src.startsWith("http://") || src.startsWith("https://")) return src;
    return "/images/placeholder.webp";
}

function getDisplayPrice(ad) {
    if (String(ad?.category || "").trim().toLowerCase() === "employment") {
        return null;
    }
    const candidates = [
        ad?.price,
        ad?.categorySpecificData?.price,
        ad?.categorySpecificData?.rent,
        ad?.categorySpecificData?.askingPrice,
        ad?.categorySpecificData?.rentAmount,
        ad?.categorySpecificData?.fees,
        ad?.categorySpecificData?.pricePerPerson,
        ad?.categorySpecificData?.consultationFee,
        ad?.categorySpecificData?.charges,
    ];

    for (const value of candidates) {
        if (typeof value === "number" && Number.isFinite(value) && value > 0) return value;
        if (typeof value === "string") {
            const normalized = value.replace(/[^0-9.]/g, "");
            const parsed = Number(normalized);
            if (Number.isFinite(parsed) && parsed > 0) return parsed;
        }
    }

    return null;
}

function CategoryPageContent() {
    const params = useParams();
    const searchParams = useSearchParams();
    const router = useRouter();

    const categoryName = decodeURIComponent(params.categoryName || "");
    const subFromUrl = searchParams.get("sub") || "";
    const urlLocation = searchParams.get("location") || "";
    const q = searchParams.get("q") || "";
    const urlLat = searchParams.get("lat") || "";
    const urlLng = searchParams.get("lng") || "";

    const [ads, setAds] = useState([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [page, setPage] = useState(1);
    const [sortBy, setSortBy] = useState("createdAt");
    const [sortOrder, setSortOrder] = useState("desc");
    const [showAuthPrompt, setShowAuthPrompt] = useState(false);
    const [authPromptDescription, setAuthPromptDescription] = useState("Please log in or register to continue.");
    const [storedLocationLabel, setStoredLocationLabel] = useState("");
    const [gpsLocation, setGpsLocation] = useState(() => {
        if (typeof window !== "undefined") {
            try {
                const stored = localStorage.getItem("golo_current_location");
                if (stored) {
                    const parsed = JSON.parse(stored);
                    if (parsed?.coordinates?.lat && parsed?.coordinates?.lng) {
                        return {
                            lat: parsed.coordinates.lat,
                            lng: parsed.coordinates.lng,
                        };
                    }
                }
            } catch (e) {
                console.error("Error reading stored location:", e);
            }
        }
        return null;
    });
    const [gpsReady, setGpsReady] = useState(false);
    const LIMIT = 12;
    const { isAuthenticated } = useAuth();

    const location = urlLocation || storedLocationLabel || "";
    const lat = urlLat || (gpsLocation?.lat ? String(gpsLocation.lat) : "");
    const lng = urlLng || (gpsLocation?.lng ? String(gpsLocation.lng) : "");

    // Sync with global Navbar location bar changes
    useEffect(() => {
        if (typeof window === "undefined") return;
        const syncStoredLocation = () => {
            try {
                const stored = localStorage.getItem("golo_current_location");
                if (stored) {
                    const parsed = JSON.parse(stored);
                    const label = parsed?.city || (parsed?.label !== "Current Location" ? parsed?.label : "") || "";
                    setStoredLocationLabel(label);
                    if (parsed?.coordinates?.lat && parsed?.coordinates?.lng) {
                        setGpsLocation({
                            lat: Number(parsed.coordinates.lat),
                            lng: Number(parsed.coordinates.lng),
                        });
                    } else {
                        setGpsLocation(null);
                    }
                } else {
                    setStoredLocationLabel("");
                    setGpsLocation(null);
                }
                setPage(1);
                setGpsReady(true);
            } catch (e) {
                console.error("Error reading stored location:", e);
            }
        };

        syncStoredLocation();
        window.addEventListener("locationUpdated", syncStoredLocation);
        return () => window.removeEventListener("locationUpdated", syncStoredLocation);
    }, []);

    const requireAuth = (description, callback) => {
        if (!isAuthenticated) {
            setAuthPromptDescription(description);
            setShowAuthPrompt(true);
            return;
        }
        callback?.();
    };

    // Acquire GPS coordinates once on mount only if no stored/selected location exists
    useEffect(() => {
        if (typeof window !== "undefined") {
            try {
                if (localStorage.getItem("golo_current_location")) {
                    setGpsReady(true);
                    return;
                }
            } catch (e) {}
        }
        if ("geolocation" in navigator) {
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    try {
                        if (localStorage.getItem("golo_current_location")) {
                            setGpsReady(true);
                            return;
                        }
                    } catch (e) {}
                    setGpsLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
                    setGpsReady(true);
                },
                () => {
                    // Permission denied or unavailable — proceed without GPS
                    setGpsReady(true);
                },
                { timeout: 5000 }
            );
        } else {
            setGpsReady(true);
        }
    }, []);

    useEffect(() => {
        setPage(1);
        setAds([]);
    }, [categoryName]);

    const fetchAds = useCallback(async () => {
        // Wait until GPS determination is done to avoid double-fetch
        if (!gpsReady) return;
        setLoading(true);
        setError("");
        try {
            const shouldApplySubFilter = Boolean(subFromUrl);
            let response;

            if (location || q) {
                // Explicit location or text search — use searchAds with the given params
                response = await searchAds({
                    q,
                    category: categoryName,
                    location,
                    lat: lat ? parseFloat(lat) : undefined,
                    lng: lng ? parseFloat(lng) : undefined,
                    sortBy,
                    sortOrder,
                    page: shouldApplySubFilter ? 1 : page,
                    limit: shouldApplySubFilter ? 300 : LIMIT,
                });
                // Only fall back to global category listings when no explicit location or query filter is active
                if ((!response?.success || !(response.data?.ads?.length || response.data?.length)) && !q && !location) {
                    const fallbackRes = await getAdsByCategory(categoryName, {
                        page: shouldApplySubFilter ? 1 : page,
                        limit: shouldApplySubFilter ? 300 : LIMIT,
                        sortBy,
                        sortOrder,
                        sub: subFromUrl,
                    });
                    if (fallbackRes?.success && (fallbackRes.data?.ads?.length || fallbackRes.data?.length)) {
                        response = fallbackRes;
                    }
                }
            } else {
                // Normal category browsing — fetch all ads in this category
                response = await getAdsByCategory(categoryName, {
                    page: shouldApplySubFilter ? 1 : page,
                    limit: shouldApplySubFilter ? 300 : LIMIT,
                    sortBy,
                    sortOrder,
                    sub: subFromUrl,
                });
            }

            if (response?.success) {
                const adsList = response.data?.ads || response.data || [];
                setAds(Array.isArray(adsList) ? adsList : []);
                setTotal(response.data?.total || response.total || (Array.isArray(adsList) ? adsList.length : 0));
            } else {
                setError("Could not load ads.");
            }
        } catch {
            setError("Failed to fetch ads for this category.");
            setAds([]);
        } finally {
            setLoading(false);
        }
    }, [categoryName, page, sortBy, sortOrder, subFromUrl, location, q, lat, lng, gpsLocation, gpsReady]);

    useEffect(() => {
        if (!categoryName || !gpsReady) return;
        fetchAds();
    }, [categoryName, fetchAds, gpsReady]);

    const totalPages = subFromUrl ? 1 : Math.max(1, Math.ceil(total / LIMIT));
    const CategoryIcon = CATEGORY_ICONS[categoryName] || Folder;

    const handleSort = (val) => {
        const [by, order] = val.split("_");
        setSortBy(by);
        setSortOrder(order);
        setPage(1);
    };

    const subFilter = normalizeListingType(subFromUrl);
    const filteredAds = subFilter
        ? ads.filter((ad) => getAdListingType(ad) === subFilter)
        : ads;

    const layoutAds = assignBentoLayout(filteredAds);

    return (
        <section className="w-full pt-4 pb-10">

            {/* Compact sort + count bar */}
            <div className="w-full px-4 sm:px-6 lg:px-8 mb-6 flex items-center justify-between gap-3 flex-wrap">
                <div>
                    <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 tracking-tight">
                        {categoryName}{subFromUrl ? ` · ${subFromUrl}` : ""}
                    </h1>
                    <p className="text-xs sm:text-sm text-gray-500 font-medium mt-0.5">
                        {loading ? "Loading…" : filteredAds.length > 0
                            ? `${filteredAds.length} ad${filteredAds.length !== 1 ? "s" : ""} available`
                            : `No ads found`}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <label className="text-xs text-gray-400 font-semibold">Sort:</label>
                    <select
                        value={`${sortBy}_${sortOrder}`}
                        onChange={e => handleSort(e.target.value)}
                        className="border border-gray-200 rounded-xl px-3.5 py-2 text-xs font-semibold text-gray-700 bg-white cursor-pointer"
                    >
                        {SORT_OPTIONS.map(o => (
                            <option key={o.value} value={o.value}>{o.label}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Loading Skeleton */}
            {loading && (
                <div className="w-full px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-12 auto-rows-[220px] gap-6">
                        {Array.from({ length: 8 }).map((_, i) => (
                            <div
                                key={i}
                                className={`rounded-3xl bg-gray-100 animate-pulse ${i === 0
                                    ? "col-span-12 lg:col-span-6 row-span-2"
                                    : "col-span-12 sm:col-span-6 lg:col-span-3 row-span-1"
                                    }`}
                            />
                        ))}
                    </div>
                </div>
            )}

            {/* Error State */}
            {!loading && error && (
                <div className="text-center py-16 px-5 text-red-500 flex flex-col items-center justify-center">
                    <div className="mb-3">
                        <AlertTriangle size={48} className="text-red-500" />
                    </div>
                    <p>{error}</p>
                    <button
                        onClick={fetchAds}
                        className="mt-4 px-7 py-2.5 rounded-xl font-bold text-white border-none cursor-pointer bg-green-700"
                    >
                        Retry
                    </button>
                </div>
            )}

            {/* Empty State */}
            {!loading && !error && filteredAds.length === 0 && (
                <div className="text-center py-20 px-5 flex flex-col items-center justify-center">
                    <div className="mb-4 w-16 h-16 rounded-2xl bg-gray-100 flex items-center justify-center text-gray-500">
                        <CategoryIcon size={34} />
                    </div>
                    <h2 className="text-gray-700 font-bold text-xl">No matching ads in {categoryName} yet</h2>
                    <p className="text-gray-400 mb-6">Be the first to post an ad in this category!</p>
                    <button
                        onClick={() => {
                            const params = new URLSearchParams();
                            if (categoryName) params.set("cat", categoryName);
                            const subParam = searchParams.get("sub");
                            if (subParam) params.set("sub", subParam);
                            const qs = params.toString();
                            requireAuth("Please log in or register to post your ad.", () => router.push(`/post-ad${qs ? `?${qs}` : ''}`));
                        }}
                        className="px-8 py-3 rounded-2xl font-bold text-base text-white border-none cursor-pointer bg-green-700"
                    >
                        Post an Ad →
                    </button>
                </div>
            )}

            {/* Bento Grid — identical structure to RecentListings */}
            {!loading && !error && filteredAds.length > 0 && (
                <div className="w-full px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-12 auto-rows-[220px] gap-4 sm:gap-6">
                        {layoutAds.map((ad, index) => {
                            const cls = `${ad.col} ${ad.row}`;
                            if (ad.type === "big") {
                                return <MultiImageAd key={ad._id || ad.adId || index} ad={ad} className={cls} isAuthenticated={isAuthenticated} onRequireAuth={requireAuth} />;
                            } else if (ad.type === "small") {
                                return <SingleImageAd key={ad._id || ad.adId || index} ad={ad} className={cls} isAuthenticated={isAuthenticated} onRequireAuth={requireAuth} />;
                            } else {
                                return <TextAd key={ad._id || ad.adId || index} ad={ad} className={cls} isAuthenticated={isAuthenticated} onRequireAuth={requireAuth} />;
                            }
                        })}
                    </div>
                </div>
            )}

            {/* Pagination */}
            {!loading && !subFromUrl && totalPages > 1 && (
                <div className="flex justify-center items-center gap-2 mt-10">
                    <button
                        onClick={() => setPage(p => Math.max(1, p - 1))}
                        disabled={page === 1}
                        className="px-5 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        ← Prev
                    </button>
                    {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                        const p = i + 1;
                        return (
                            <button
                                key={p}
                                onClick={() => setPage(p)}
                                className="px-3.5 py-2 rounded-xl border font-bold cursor-pointer"
                                style={{
                                    borderColor: page === p ? "#157A4F" : "#e5e7eb",
                                    background: page === p ? "#157A4F" : "#fff",
                                    color: page === p ? "#fff" : "#374151",
                                }}
                            >
                                {p}
                            </button>
                        );
                    })}
                    <button
                        onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                        disabled={page === totalPages}
                        className="px-5 py-2 rounded-xl border border-gray-200 bg-white text-gray-700 font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        Next →
                    </button>
                </div>
            )}

            <AuthRequiredModal
                isOpen={showAuthPrompt}
                onClose={() => setShowAuthPrompt(false)}
                title="Login or Register"
                description={authPromptDescription}
                redirectTo={`/category/${encodeURIComponent(categoryName)}`}
            />

        </section>
    );
}

export default function CategoryClient() {
    return (
        <main className="relative min-h-screen bg-transparent overflow-x-hidden">
            <Navbar />
            <div className="relative z-10 w-full">
                <CategoryBar />
                <Suspense fallback={
                    <div className="w-full px-4 sm:px-6 lg:px-8 py-20 bg-gray-50 animate-pulse rounded-3xl mx-auto max-w-7xl mt-10 h-96" />
                }>
                    <CategoryPageContent />
                </Suspense>
            </div>
            <Footer />
        </main>
    );
}

// ============ AD TEMPLATES — exact copy from RecentListings ============

function MultiImageAd({ ad, className, isAuthenticated, onRequireAuth }) {
    const router = useRouter();
    const displayPrice = getDisplayPrice(ad);
    const images = ad.images && ad.images.length > 0
        ? ad.images.map(getSafeImageSrc)
        : ad.imageUrl ? [getSafeImageSrc(ad.imageUrl)] : ["/images/placeholder.webp", "/images/placeholder.webp", "/images/placeholder.webp"];
    const videoUrl = ad.videoUrl || null;
    
    // Create a combined media array
    const media = useMemo(() => {
        const m = images.map(url => ({ type: 'image', url }));
        if (videoUrl) {
            m.push({ type: 'video', url: videoUrl });
        }
        return m;
    }, [images, videoUrl]);

    const [current, setCurrent] = useState(0);
    const videoRef = useRef(null);

    useEffect(() => {
        let timeoutId;
        const currentMedia = media[current];

        if (currentMedia.type === 'video' && videoRef.current) {
            // Let the video play to completion
            const videoElement = videoRef.current;
            videoElement.currentTime = 0;
            videoElement.play().catch(e => console.log('Video auto-play blocked:', e));
            
            const handleEnded = () => {
                setCurrent(prev => (prev + 1) % media.length);
            };
            videoElement.addEventListener('ended', handleEnded);
            
            // Fallback just in case video fails to play or doesn't end properly
            // We use 30 seconds as the fallback since that's the max allowed
            timeoutId = setTimeout(() => {
                videoElement.removeEventListener('ended', handleEnded);
                setCurrent(prev => (prev + 1) % media.length);
            }, 30000);

            return () => {
                videoElement.removeEventListener('ended', handleEnded);
                clearTimeout(timeoutId);
            };
        } else {
            // It's an image, wait 4 seconds then switch
            timeoutId = setTimeout(() => {
                setCurrent(prev => (prev + 1) % media.length);
            }, 4000);
            return () => clearTimeout(timeoutId);
        }
    }, [current, media]);

    const targetId = ad.adId || ad._id;
    const targetUrl = targetId ? `/product/${targetId}` : "#";

    return (
        <Link
            href={targetUrl}
            onClick={() => {
                if (targetId) trackAdView(targetId);
            }}
            className={`relative block rounded-3xl overflow-hidden group cursor-pointer shadow-sm hover:shadow-2xl transition ${className}`}
        >
            {media.map((item, index) => {
                if (item.type === 'image') {
                    return (
                        <Image
                            key={index}
                            src={item.url}
                            alt={ad.title || "Ad"}
                            fill
                            unoptimized
                            className={`object-cover transition-opacity duration-1000 ${index === current ? "opacity-100 z-10" : "opacity-0 z-0"
                                }`}
                        />
                    );
                } else {
                    return (
                        <video
                            key={index}
                            ref={videoRef}
                            src={item.url}
                            muted
                            playsInline
                            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ${index === current ? "opacity-100 z-10" : "opacity-0 z-0"
                                }`}
                        />
                    );
                }
            })}

            <div className="absolute inset-0 bg-black/50 z-20" />

            <div className="absolute bottom-0 p-8 text-white w-full z-30">
                <h2 className="text-2xl font-bold leading-snug">{ad.title}</h2>
                <p className="mt-2 text-sm opacity-90">{ad.description}</p>
                {displayPrice !== null && (
                    <p className="mt-4 text-2xl font-bold text-yellow-400">₹{displayPrice.toLocaleString("en-IN")}</p>
                )}
                <div className="flex gap-3 mt-4">
                    <button
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (!isAuthenticated) {
                                onRequireAuth("Please log in or register to chat with the seller.");
                                return;
                            }
                            trackAdContactClick(ad.adId || ad._id);
                            router.push(`/chats?adId=${ad.adId || ad._id}&sellerId=${ad.userId || ''}`);
                        }}
                        className={`px-4 py-2 text-sm rounded-xl ${chatButtonClass}`}
                    >
                        Chat
                    </button>
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            if (!isAuthenticated) {
                                onRequireAuth("Please log in or register to call the seller.");
                                return;
                            }
                            trackAdContactClick(ad.adId || ad._id);
                            router.push(`/chats?adId=${ad.adId || ad._id}&sellerId=${ad.userId || ''}&autoCall=1`);
                        }}
                        className={`px-4 py-2 text-sm rounded-xl ${callButtonClass}`}
                    >
                        Call
                    </button>
                </div>
            </div>

            <div className="absolute bottom-6 right-6 flex gap-2">
                {images.map((_, index) => (
                    <div
                        key={index}
                        className={`h-2 w-2 rounded-full ${index === current ? "bg-white" : "bg-white/40"
                            }`}
                    />
                ))}
            </div>
        </Link>
    );
}

function SingleImageAd({ ad, className, isAuthenticated, onRequireAuth }) {
    const router = useRouter();
    const displayPrice = getDisplayPrice(ad);
    const image = ad.images && ad.images[0] ? getSafeImageSrc(ad.images[0]) : ad.imageUrl ? getSafeImageSrc(ad.imageUrl) : "/images/placeholder.webp";
    const videoUrl = ad.videoUrl || null;
    
    const media = useMemo(() => {
        const m = [{ type: 'image', url: image }];
        if (videoUrl) {
            m.push({ type: 'video', url: videoUrl });
        }
        return m;
    }, [image, videoUrl]);

    const [current, setCurrent] = useState(0);
    const videoRef = useRef(null);

    useEffect(() => {
        let timeoutId;
        const currentMedia = media[current];

        if (currentMedia.type === 'video' && videoRef.current) {
            const videoElement = videoRef.current;
            videoElement.currentTime = 0;
            videoElement.play().catch(e => console.log('Video auto-play blocked:', e));
            
            const handleEnded = () => {
                setCurrent(prev => (prev + 1) % media.length);
            };
            videoElement.addEventListener('ended', handleEnded);
            
            timeoutId = setTimeout(() => {
                videoElement.removeEventListener('ended', handleEnded);
                setCurrent(prev => (prev + 1) % media.length);
            }, 30000);

            return () => {
                videoElement.removeEventListener('ended', handleEnded);
                clearTimeout(timeoutId);
            };
        } else if (media.length > 1) {
            timeoutId = setTimeout(() => {
                setCurrent(prev => (prev + 1) % media.length);
            }, 4000);
            return () => clearTimeout(timeoutId);
        }
    }, [current, media]);

    const targetId = ad.adId || ad._id;
    const targetUrl = targetId ? `/product/${targetId}` : "#";

    return (
        <Link
            href={targetUrl}
            onClick={() => {
                if (targetId) trackAdView(targetId);
            }}
            className={`relative block rounded-3xl overflow-hidden group cursor-pointer shadow-sm hover:shadow-xl transition ${className}`}
        >
            {media.map((item, index) => {
                if (item.type === 'image') {
                    return (
                        <Image
                            key={index}
                            src={item.url}
                            alt={ad.title || "Ad"}
                            fill
                            unoptimized
                            className={`object-cover group-hover:scale-105 transition-all duration-1000 ${index === current ? "opacity-100 z-10" : "opacity-0 z-0"
                                }`}
                        />
                    );
                } else {
                    return (
                        <video
                            key={index}
                            ref={videoRef}
                            src={item.url}
                            muted
                            playsInline
                            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ${index === current ? "opacity-100 z-10" : "opacity-0 z-0"
                                }`}
                        />
                    );
                }
            })}

            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent z-20" />

            <div className="absolute bottom-0 p-4 text-white w-full z-30">
                <h3 className="text-sm font-semibold">{ad.title}</h3>
                {displayPrice !== null && (
                    <p className="text-lg font-bold text-yellow-400 mt-1">₹{displayPrice.toLocaleString("en-IN")}</p>
                )}
                <div className="flex gap-2 mt-3">
                    <button
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (!isAuthenticated) {
                                onRequireAuth("Please log in or register to chat with the seller.");
                                return;
                            }
                            trackAdContactClick(ad.adId || ad._id);
                            router.push(`/chats?adId=${ad.adId || ad._id}&sellerId=${ad.userId || ''}`);
                        }}
                        className={`flex-1 py-2 text-xs rounded-lg ${chatButtonClass}`}
                    >
                        Chat
                    </button>
                    <button
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            if (!isAuthenticated) {
                                onRequireAuth("Please log in or register to call the seller.");
                                return;
                            }
                            trackAdContactClick(ad.adId || ad._id);
                            router.push(`/chats?adId=${ad.adId || ad._id}&sellerId=${ad.userId || ''}&autoCall=1`);
                        }}
                        className={`flex-1 py-2 text-xs rounded-lg ${callButtonClass}`}
                    >
                        Call
                    </button>
                </div>
            </div>
        </Link>
    );
}

function TextAd({ ad, className, isAuthenticated, onRequireAuth }) {
    const router = useRouter();
    const displayPrice = getDisplayPrice(ad);

    const targetId = ad.adId || ad._id;
    const targetUrl = targetId ? `/product/${targetId}` : "#";

    return (
        <Link
            href={targetUrl}
            onClick={() => {
                if (targetId) trackAdView(targetId);
            }}
            className={`bg-white rounded-3xl p-6 shadow-sm hover:shadow-xl transition cursor-pointer flex flex-col justify-between block ${className}`}
        >
            <div>
                <span className="text-xs uppercase tracking-wide text-gray-400">Sponsored</span>
                <h3 className="mt-3 font-semibold text-gray-900 leading-snug">{ad.title}</h3>
                {displayPrice !== null && (
                    <p className="mt-2 text-lg font-bold text-[var(--accent-500)]">₹{displayPrice.toLocaleString("en-IN")}</p>
                )}
            </div>
            <div className="flex gap-2 mt-4">
                <button
                    onClick={(e) => {
                        e.stopPropagation();
                        if (!isAuthenticated) {
                            onRequireAuth("Please log in or register to chat with the seller.");
                            return;
                        }
                        trackAdContactClick(ad.adId || ad._id);
                        router.push(`/chats?adId=${ad.adId || ad._id}&sellerId=${ad.userId || ''}`);
                    }}
                    className={`flex-1 py-2 text-xs rounded-lg ${chatButtonClass}`}
                >
                    Chat
                </button>
                <button
                    onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        if (!isAuthenticated) {
                            onRequireAuth("Please log in or register to call the seller.");
                            return;
                        }
                        trackAdContactClick(ad.adId || ad._id);
                        router.push(`/chats?adId=${ad.adId || ad._id}&sellerId=${ad.userId || ''}&autoCall=1`);
                    }}
                    className={`flex-1 py-2 text-xs rounded-lg ${callButtonClass}`}
                >
                    Call
                </button>
            </div>
        </Link>
    );
}
