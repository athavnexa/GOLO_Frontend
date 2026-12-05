"use client";

import { useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import ProfileSidebar from "../components/ProfileSidebar";
import { getWishlistAds, toggleWishlist } from "../lib/api/user";
import { useApiQuery } from "../lib/hooks/useApiQuery";
import { useAuth } from "../context/AuthContext";
import { LoadingScreen } from "../components/RoleBasedRedirect";
import { Heart, Trash2 } from "lucide-react";

export default function WishlistPage() {
  const { isAuthenticated, user, loading: authLoading } = useAuth();
  const canLoadWishlist = isAuthenticated === true && user?.accountType === "user";
  const cacheKey = canLoadWishlist ? ["wishlist_ads", user?._id || user?.id || "me"] : null;

  const { data: wishlistRes, isLoading, mutate } = useApiQuery(
    cacheKey,
    () => getWishlistAds("ad"),
    { dedupingInterval: 15000 }
  );

  const ads = useMemo(() => {
    const rawList = Array.isArray(wishlistRes?.data)
      ? wishlistRes.data
      : Array.isArray(wishlistRes)
      ? wishlistRes
      : [];
    const validAds = rawList.filter(Boolean);
    const uniqueAds = Array.from(
      new Map(validAds.map((ad) => [ad.adId || ad._id, ad])).values()
    );
    return uniqueAds.filter((ad) => ad._type !== "offer");
  }, [wishlistRes]);

  const loading = isLoading && !wishlistRes;

  if (authLoading && !user) {
    return <LoadingScreen />;
  }

  if (!user || user.accountType !== "user") {
    return null;
  }

  const handleRemove = async (wishlistId) => {
    const previousData = wishlistRes;
    mutate(
      (current) => {
        if (!current) return current;
        if (Array.isArray(current?.data)) {
          return {
            ...current,
            data: current.data.filter((ad) => (ad.adId || ad._id) !== wishlistId),
          };
        }
        if (Array.isArray(current)) {
          return current.filter((ad) => (ad.adId || ad._id) !== wishlistId);
        }
        return current;
      },
      { revalidate: false }
    );
    try {
      const res = await toggleWishlist(wishlistId);
      if (!res?.success) {
        mutate(previousData, { revalidate: false });
      }
    } catch (err) {
      console.error("Failed to remove from wishlist", err);
      mutate(previousData, { revalidate: false });
    }
  };

  const getSafeImageSrc = (ad) => {
    if (ad?.images && ad.images.length > 0) {
      const src = ad.images[0].trim();
      if (src.startsWith("/") || src.startsWith("http")) return src;
    }
    return "/images/placeholder.webp";
  };

  return (
    <>
      <Navbar />

      <div className="relative z-10 min-h-screen bg-transparent px-3 pt-20 pb-5 sm:px-6 sm:pt-24 sm:pb-14">
        <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-4 lg:gap-10">
          
          {/* SIDEBAR */}
          <ProfileSidebar />

          {/* CONTENT */}
          <div className="lg:col-span-3">
            <div className="min-h-[420px] rounded-2xl bg-white p-4 shadow-sm sm:min-h-[500px] sm:rounded-3xl sm:p-10">
              <div className="mb-5 flex items-center justify-between sm:mb-10">
                <h2 className="text-2xl font-semibold text-black sm:text-3xl">
                  My Wishlist
                </h2>
                <span className="text-gray-500 text-sm">
                  {ads.length} {ads.length === 1 ? 'Item' : 'Items'}
                </span>
              </div>

              {loading ? (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-8">
                  {Array.from({ length: 4 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-2xl border border-gray-200 bg-white p-4 animate-pulse"
                    >
                      <div className="h-48 w-full rounded-xl bg-gray-100 sm:h-64" />
                      <div className="mt-4 h-5 w-3/4 rounded bg-gray-100" />
                      <div className="mt-2 h-6 w-1/3 rounded bg-gray-100" />
                      <div className="mt-4 h-10 w-full rounded-xl bg-gray-100" />
                    </div>
                  ))}
                </div>
              ) : ads.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-20 text-center">
                  <div className="w-24 h-24 bg-gray-50 rounded-full flex items-center justify-center mb-6">
                    <Heart size={40} className="text-gray-300" />
                  </div>
                  <h3 className="text-xl font-semibold text-gray-800 mb-2">Your wishlist is empty</h3>
                  <p className="text-gray-500 mb-8 max-w-md">
                    You haven't added any Choja ads to your wishlist yet. Discover listings and save them for later!
                  </p>
                  <Link href="/choja">
                    <button className="bg-[#157A4F] text-white px-8 py-3 rounded-full font-medium hover:bg-[#0f5c3a] transition-colors">
                      Browse Ads
                    </button>
                  </Link>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-8">
                  {ads.map((ad, index) => {
                    // wishlistId: the UUID stored in the wishlist array (for backend toggle & filter)
                    // linkId: used in the URL — prefer UUID, fallback to _id
                    const wishlistId = ad.adId || ad._id;
                    const linkId = ad.adId || ad._id;
                    const isEmploymentAd = String(ad?.category || "").trim().toLowerCase() === "employment";
                    const numericPrice = Number(ad?.price);
                    const showPrice = !isEmploymentAd && Number.isFinite(numericPrice) && numericPrice > 0;
                    const price = showPrice ? numericPrice.toLocaleString("en-IN") : null;
                    const isExternalImage = ad?.images?.length > 0;
                    const isTextOnly = ad?.templateId === 3 || !ad?.images?.length;
                    
                    return (
                      <div key={`${linkId}-${index}`} className="group flex flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white pt-1 transition-all duration-300 hover:-translate-y-1 hover:shadow-xl">
                        
                        {isTextOnly ? (
                          <div className="relative px-4 pt-4 pb-2">
                            <button
                              onClick={(e) => { e.preventDefault(); handleRemove(wishlistId); }}
                              className="absolute right-5 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white text-red-500 shadow-md transition-colors hover:bg-red-50 sm:h-10 sm:w-10"
                              title="Remove from wishlist"
                            >
                              <Trash2 size={18} />
                            </button>
                            <Link href={`/product/${linkId}`}>
                              <div className="rounded-xl bg-[#FFF3D6] p-5 min-h-[120px] flex flex-col justify-center">
                                <span className="text-xs font-semibold text-[#157A4F] bg-[#EAF6F0] px-2 py-0.5 rounded-full self-start mb-2">Text Only Ad</span>
                                <p className="text-sm font-semibold text-gray-800 line-clamp-3 leading-relaxed">{ad.description || ad.title || "Text ad"}</p>
                              </div>
                            </Link>
                          </div>
                        ) : (
                          <div className="relative h-48 overflow-hidden px-3 pt-3 sm:h-64 sm:px-4 sm:pt-4">
                            <button 
                              onClick={(e) => {
                                e.preventDefault();
                                handleRemove(wishlistId);
                              }}
                              className="absolute right-5 top-5 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white text-red-500 shadow-md transition-colors hover:bg-red-50 sm:right-6 sm:top-6 sm:h-10 sm:w-10"
                              title="Remove from wishlist"
                            >
                              <Trash2 size={18} />
                            </button>
                            <Link href={`/product/${linkId}`}>
                              <Image
                                src={getSafeImageSrc(ad)}
                                alt={ad.title || "Product Image"}
                                width={500}
                                height={300}
                                className="w-full h-full object-cover rounded-xl group-hover:scale-105 transition duration-500"
                                unoptimized={isExternalImage}
                              />
                            </Link>
                          </div>
                        )}


                        <div className="flex flex-1 flex-col p-4 sm:p-6">
                          <Link href={`/product/${linkId}`} className="block flex-1">
                            <h3 className="line-clamp-2 text-base font-semibold text-black transition group-hover:text-[#F5B849] sm:text-lg">
                              {ad.title || "Product Name"}
                            </h3>
                            {price !== null && (
                              <p className="mt-2 text-lg font-bold text-[#157A4F] sm:text-xl">
                                ₹{price}
                              </p>
                            )}
                            <div className="mt-2 flex min-w-0 items-center gap-2 text-xs text-gray-500 sm:text-sm">
                              <span className="truncate">{ad.location || ad.city || "Location not specified"}</span>
                              <span>•</span>
                              <span>{ad.category || "General"}</span>
                            </div>
                          </Link>

                          <Link href={`/product/${linkId}`} className="mt-4 block sm:mt-6">
                            <button className="w-full rounded-xl bg-[#F5B849] py-2.5 font-medium text-black shadow-sm transition-all duration-300 hover:bg-[#e0a631] hover:shadow-md sm:py-3">
                              View Details
                            </button>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

        </div>
      </div>

      <Footer />
    </>
  );
}
