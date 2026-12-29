"use client";

import { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import ProfileSidebar from "../components/ProfileSidebar";
import AdCard from "../components/AdCard";
import PostAdForm from "../components/PostAdForm";
import Link from "next/link";
import { useAuth } from "../context/AuthContext";
import { useRoleProtection, LoadingScreen } from "../components/RoleBasedRedirect";
import { updateAd } from "../lib/api/ads";
import { getMyAds } from "../lib/api/user";
import { listAdDrafts, deleteAdDraft } from "../lib/adDrafts";
import { FileEdit, Trash2, MapPin, Clock } from "lucide-react";

const TEMPLATE_LABELS = {
  1: "Multi-Image Ad",
  2: "Single-Image Ad",
  3: "Text-Only Ad",
};

function formatDraftTime(ts) {
  if (!ts) return "Just now";
  const diffMin = Math.floor((Date.now() - Number(ts)) / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(Number(ts)).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
  });
}

function MyAdsContent() {
  const { isAuthenticated, user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [activeTab, setActiveTab] = useState(
    searchParams.get("tab") === "drafts" ? "drafts" : "posted"
  );
  const [drafts, setDrafts] = useState([]);
  const draftUserKey = user?._id || user?.id || user?.email || "guest";
  const { isLoading, isAuthorized } = useRoleProtection("user");
  const [ads, setAds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [editingAd, setEditingAd] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editCities, setEditCities] = useState([]);
  const [editUploadedImages, setEditUploadedImages] = useState([]);
  const [editPrimaryContact, setEditPrimaryContact] = useState("");
  const [editSelectedCategory, setEditSelectedCategory] = useState(null);
  const [editSelectedDates, setEditSelectedDates] = useState([]);
  const [editMobilePrice, setEditMobilePrice] = useState("");
  const [editMonthlyRent, setEditMonthlyRent] = useState("");
  const [editPropertyTypeRent, setEditPropertyTypeRent] = useState("");
  const [editTemplateId, setEditTemplateId] = useState(1);
  const [editCategoryDetails, setEditCategoryDetails] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState("");
  const limit = 9;

  useEffect(() => {
    setActiveTab(searchParams.get("tab") === "drafts" ? "drafts" : "posted");
  }, [searchParams]);

  useEffect(() => {
    const loadDrafts = () => setDrafts(listAdDrafts(draftUserKey));
    loadDrafts();
    window.addEventListener("chojaDraftsUpdated", loadDrafts);
    return () => window.removeEventListener("chojaDraftsUpdated", loadDrafts);
  }, [draftUserKey]);

  const handleDeleteDraft = (draftId) => {
    setDrafts(deleteAdDraft(draftUserKey, draftId));
  };

  useEffect(() => {
    if (!isAuthenticated) return;

    async function fetchMyAds() {
      setLoading(true);
      try {
        const response = await getMyAds({ page, limit });
        if (response.success) {
          setAds(response.data || []);
          setTotalPages(response.pagination?.pages || 1);
        }
      } catch {
        setAds([]);
      } finally {
        setLoading(false);
      }
    }
    fetchMyAds();
  }, [isAuthenticated, page]);

  if (isLoading) return <LoadingScreen />;

  if (!isAuthorized) {
    return null;
  }

  return (
    <>
      <Navbar />

      <div className="relative z-10 min-h-screen bg-transparent px-3 pt-20 pb-5 sm:px-6 sm:pt-24 sm:pb-14">
        <div className="mx-auto grid max-w-7xl gap-5 lg:grid-cols-4 lg:gap-10">

          {/* LEFT SIDEBAR */}
          <ProfileSidebar />

          {/* RIGHT CONTENT */}
          <div className="lg:col-span-3">

            <div className="rounded-2xl bg-white p-4 shadow-sm sm:rounded-3xl sm:p-10">

              {/* Header */}
              <div className="mb-6 flex flex-col gap-4 md:mb-8 md:flex-row md:items-center md:justify-between md:gap-6">
                <div>
                  <h1 className="text-2xl font-semibold text-black sm:text-3xl">
                    My Ads
                  </h1>
                  <p className="text-gray-500 mt-1">
                    Manage your posted ads and saved drafts
                  </p>
                </div>
                <Link
                  href="/post-ad"
                  className="inline-flex w-fit items-center justify-center rounded-full bg-[#157A4F] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0f5c3a]"
                >
                  + Post New Ad
                </Link>
              </div>

              {/* Tabs */}
              <div className="mb-6 flex items-center gap-2 border-b border-gray-100 pb-4">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("posted");
                    router.replace("/my-ads", { scroll: false });
                  }}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                    activeTab === "posted"
                      ? "bg-[#157A4F] text-white shadow-sm"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  Posted Ads ({ads.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("drafts");
                    router.replace("/my-ads?tab=drafts", { scroll: false });
                  }}
                  className={`flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${
                    activeTab === "drafts"
                      ? "bg-[#157A4F] text-white shadow-sm"
                      : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                  }`}
                >
                  <span>Drafts</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                      activeTab === "drafts"
                        ? "bg-white/25 text-white"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {drafts.length}
                  </span>
                </button>
              </div>

              {/* DRAFTS TAB */}
              {activeTab === "drafts" && (
                <>
                  {drafts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-gray-200 bg-gray-50/70 py-16 px-4 text-center">
                      <FileEdit size={36} className="mb-3 text-gray-400" />
                      <p className="text-base font-semibold text-gray-700">
                        No saved drafts yet
                      </p>
                      <p className="mt-1 text-sm text-gray-500">
                        Use the &ldquo;Save Draft&rdquo; button while creating an ad to pick up right where you left off.
                      </p>
                      <Link
                        href="/post-ad"
                        className="mt-5 rounded-full bg-[#157A4F] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#0f5c3a]"
                      >
                        Create an Ad
                      </Link>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
                      {drafts.map((draft) => {
                        const previewImg =
                          Array.isArray(draft.uploadedImages) && draft.uploadedImages.length > 0
                            ? draft.uploadedImages[0]
                            : null;
                        const categoryLabel =
                          typeof draft.selectedCategory === "object"
                            ? draft.selectedCategory?.name || draft.selectedCategory?.category || ""
                            : draft.selectedCategory || "";

                        return (
                          <div
                            key={draft.id}
                            className="flex flex-col justify-between overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xs transition hover:border-[#157A4F]/50 hover:shadow-md"
                          >
                            <div>
                              <div className="relative h-36 w-full bg-gradient-to-br from-emerald-50 to-amber-50/60 flex items-center justify-center overflow-hidden">
                                {previewImg ? (
                                  <img
                                    src={previewImg}
                                    alt={draft.title || "Draft preview"}
                                    className="h-full w-full object-cover"
                                  />
                                ) : (
                                  <FileEdit size={28} className="text-[#157A4F]/50" />
                                )}
                                <span className="absolute left-3 top-3 rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 shadow-xs">
                                  Draft
                                </span>
                                <span className="absolute right-3 top-3 rounded-full bg-white/95 px-2.5 py-0.5 text-[10px] font-semibold text-gray-700 shadow-xs">
                                  {TEMPLATE_LABELS[draft.templateId] || `Template ${draft.templateId}`}
                                </span>
                              </div>

                              <div className="p-4">
                                <h3 className="line-clamp-1 text-base font-semibold text-gray-900">
                                  {draft.title || "Untitled Draft"}
                                </h3>
                                {categoryLabel && (
                                  <p className="mt-1 text-xs font-medium text-[#157A4F]">
                                    {categoryLabel}
                                  </p>
                                )}
                                <p className="mt-1.5 line-clamp-2 text-xs text-gray-500">
                                  {draft.description || "No description added yet."}
                                </p>
                                <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-gray-400">
                                  <span className="inline-flex items-center gap-1">
                                    <Clock size={12} />
                                    Saved {formatDraftTime(draft.updatedAt)}
                                  </span>
                                  {Array.isArray(draft.cities) && draft.cities.length > 0 && (
                                    <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                                      <MapPin size={12} />
                                      {draft.cities[0]}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 border-t border-gray-100 bg-gray-50/70 p-3">
                              <Link
                                href={`/post-ad/form?template=${draft.templateId || 1}&draftId=${encodeURIComponent(draft.id)}`}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#157A4F] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#0f5c3a]"
                              >
                                <FileEdit size={13} />
                                Continue Editing
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleDeleteDraft(draft.id)}
                                className="inline-flex items-center justify-center rounded-xl border border-gray-200 bg-white p-2 text-gray-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                                title="Delete draft"
                                aria-label="Delete draft"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* Loading State */}
              {activeTab === "posted" && loading && (
                <div className="flex justify-center py-20">
                  <p className="text-gray-500">Loading your ads...</p>
                </div>
              )}

              {/* Empty State */}
              {activeTab === "posted" && !loading && ads.length === 0 && (
                <div className="flex flex-col items-center justify-center py-20">
                  <p className="text-gray-500 text-lg mb-4">You haven&apos;t posted any ads yet</p>
                  <Link
                    href="/post-ad"
                    className="px-6 py-3 rounded-full bg-[#157A4F] text-white font-semibold transition hover:bg-[#0f5c3a]"
                  >
                    Post Your First Ad
                  </Link>
                </div>
              )}

              {/* Ads Grid */}
              {activeTab === "posted" && !loading && ads.length > 0 && (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-8 xl:grid-cols-3">
                  {ads.map((ad) => (
                    <AdCard
                      key={ad._id}
                      ad={ad}
                      onDelete={(deletedId) => {
                        setAds(prev => prev.filter(a => (a.adId || a._id) !== deletedId));
                      }}
                      onEdit={(ad) => {
                        setEditingAd(ad);
                        setEditTitle("");
                        setEditDescription("");
                        setEditCities([]);
                        setEditUploadedImages([]);
                        setEditPrimaryContact("");
                        setEditSelectedCategory(null);
                        setEditSelectedDates([]);
                        setEditMobilePrice("");
                        setEditMonthlyRent("");
                        setEditPropertyTypeRent("");
                        setEditTemplateId(1);
                        setEditCategoryDetails(true);
                        setEditError("");
                      }}
                    />
                  ))}
                </div>
              )}

              {/* Pagination */}
              {activeTab === "posted" && !loading && totalPages > 1 && (
                <div className="mt-10 flex flex-wrap items-center justify-center gap-2 sm:mt-16 sm:gap-3">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm transition hover:border-[#157A4F] hover:text-[#157A4F] disabled:opacity-50 sm:px-4"
                  >
                    Previous
                  </button>

                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                    <button
                      key={p}
                      onClick={() => setPage(p)}
                      className={`rounded-lg px-3 py-2 text-sm sm:px-4 ${p === page
                        ? "bg-[#157A4F] text-white font-semibold shadow-sm"
                        : "border border-gray-300 bg-white hover:border-[#157A4F] hover:text-[#157A4F] transition"
                        }`}
                    >
                      {p}
                    </button>
                  ))}

                  <button
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page === totalPages}
                    className="rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm transition hover:border-[#157A4F] hover:text-[#157A4F] disabled:opacity-50 sm:px-4"
                  >
                    Next
                  </button>
                </div>
              )}

            </div>

          </div>

        </div>
      </div>

      <Footer />

      {editingAd && (
        <div className="fixed inset-0 z-[10000] bg-black/50 flex items-center justify-center px-4 py-6">
          <div className="w-full max-w-7xl max-h-[calc(100vh-4rem)] overflow-hidden rounded-[28px] bg-white shadow-2xl border border-gray-200 flex flex-col">
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-200">
              <div>
                <h2 className="text-xl font-semibold text-slate-900">Edit Ad</h2>
                <p className="text-sm text-slate-500">Edit every field for this ad. The update can be saved only once.</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingAd(null)}
                className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
              >
                ✕
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto">
              <div className="px-6 py-6">
                {editError && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
                    {editError}
                  </div>
                )}
              </div>
              <div className="px-6 pb-6">
                <PostAdForm
                  adTitleState={editTitle}
                  setAdTitleState={setEditTitle}
                  adDescriptionState={editDescription}
                  setAdDescriptionState={setEditDescription}
                  cities={editCities}
                  setCities={setEditCities}
                  uploadedImages={editUploadedImages}
                  setUploadedImages={setEditUploadedImages}
                  primaryContact={editPrimaryContact}
                  setPrimaryContact={setEditPrimaryContact}
                  selectedCategory={editSelectedCategory}
                  setSelectedCategory={setEditSelectedCategory}
                  selectedDates={editSelectedDates}
                  setSelectedDates={setEditSelectedDates}
                  mobilePrice={editMobilePrice}
                  setMobilePrice={setEditMobilePrice}
                  monthlyRent={editMonthlyRent}
                  setMonthlyRent={setEditMonthlyRent}
                  propertyTypeRent={editPropertyTypeRent}
                  setPropertyTypeRent={setEditPropertyTypeRent}
                  onCategoryDetailsChange={setEditCategoryDetails}
                  templateId={editTemplateId}
                  setTemplateId={setEditTemplateId}
                  initialAd={editingAd}
                />
              </div>
            </div>
            <div className="sticky bottom-0 z-20 border-t border-gray-200 bg-white px-6 py-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-2">
                  <p className="text-sm text-slate-600">Category: <span className="font-semibold text-slate-900">{editSelectedCategory?.name || editingAd.category || "Unknown"}</span></p>
                  <p className="text-sm text-slate-600">Subcategory: <span className="font-semibold text-slate-900">{editSelectedCategory?.sub ? (editingAd.subCategory || editSelectedCategory?.sub?.[0]) : editingAd.subCategory || "General"}</span></p>
                  <p className="text-sm text-slate-600">Fields complete: <span className="font-semibold text-slate-900">{editCategoryDetails ? "Yes" : "No"}</span></p>
                </div>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAd(null);
                      setEditCategoryDetails(false);
                    }}
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 sm:w-auto"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={editSaving || !editCategoryDetails}
                    onClick={async () => {
                      if (!editingAd) return;
                      if (!editCategoryDetails) {
                        setEditError("Please complete all category details before saving.");
                        return;
                      }

                      setEditSaving(true);
                      setEditError("");

                      const normalizePhone = (value) => {
                        const digits = String(value || "").replace(/\D/g, "");
                        if (!digits) return "";
                        if (digits.startsWith("91") && digits.length === 12) return `+${digits}`;
                        if (digits.length === 10) return `+91${digits}`;
                        return value;
                      };

                      const rawCategoryName = typeof editSelectedCategory === "string"
                        ? editSelectedCategory
                        : editSelectedCategory?.name || editingAd.category || "";

                      const categoryNameMap = {
                        Electronics: "Electronics & Home appliances",
                        "Vehicle Rent": "Vehicle",
                        "Vehicle Sell": "Vehicle"
                      };

                      const normalizedCategory = categoryNameMap[rawCategoryName] || rawCategoryName;
                      const normalizedPhone = normalizePhone(editPrimaryContact);
                      const resolvedPrice = Number(
                        editCategoryDetails?.price ??
                        editCategoryDetails?.rent ??
                        editCategoryDetails?.askingPrice ??
                        editCategoryDetails?.rentAmount ??
                        editCategoryDetails?.fees ??
                        editCategoryDetails?.pricePerPerson ??
                        editCategoryDetails?.consultationFee ??
                        editCategoryDetails?.charges ??
                        editMobilePrice ??
                        editMonthlyRent ??
                        0
                      ) || 0;

                      const uploadedUrls = [];
                      try {
                        const { uploadToCloudinary } = await import("../services/cloudinaryConfig");
                        for (const img of editUploadedImages || []) {
                          if (img?.file) {
                            const uploadedData = await uploadToCloudinary(img.file);
                            uploadedUrls.push(uploadedData.url);
                          } else if (typeof img === "string") {
                            uploadedUrls.push(img);
                          } else if (img?.url) {
                            uploadedUrls.push(img.url);
                          }
                        }
                      } catch (uploadError) {
                        setEditError(uploadError?.message || "Image upload failed. Please try again.");
                        setEditSaving(false);
                        return;
                      }

                      const updateData = {
                        title: editTitle.trim(),
                        description: editDescription.trim(),
                        category: normalizedCategory,
                        subCategory:
                          editCategoryDetails?.subCategory ||
                          editCategoryDetails?.listingType ||
                          editCategoryDetails?.type ||
                          editCategoryDetails?.tributeType ||
                          (typeof editSelectedCategory === "string"
                            ? editSelectedCategory
                            : editSelectedCategory?.name || "General"),
                        images: uploadedUrls.filter((u) => typeof u === 'string' && (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('/'))),
                        price: resolvedPrice,
                        location: editCities?.[0] || "India",
                        city: editCities?.[0] || "",
                        cities: editCities || [],
                        primaryContact: normalizedPhone,
                        contactInfo: {
                          name: user?.name || "User",
                          phone: normalizedPhone || "",
                          email: user?.email || "",
                          preferredContactMethod: "phone",
                        },
                        templateId: editTemplateId,
                        selectedDates: editSelectedDates || [],
                        negotiable: Boolean(editCategoryDetails?.negotiable),
                        tags: [normalizedCategory].filter(Boolean),
                        categorySpecificData: editCategoryDetails,
                      };

                      if (normalizedCategory === "Property" && editPropertyTypeRent) {
                        updateData.propertyData = { propertyType: editPropertyTypeRent, rent: editMonthlyRent };
                      }
                      if (normalizedCategory === "Mobiles" && editMobilePrice) {
                        updateData.mobileData = { price: editMobilePrice };
                      }

                      const categoryKeyMap = {
                        Education: "educationData",
                        Matrimonial: "matrimonialData",
                        Vehicle: "vehicleData",
                        Business: "businessData",
                        Travel: "travelData",
                        Astrology: "astrologyData",
                        Property: "propertyData",
                        "Public Notice": "publicNoticeData",
                        "Lost & Found": "lostFoundData",
                        Service: "serviceData",
                        Personal: "personalData",
                        Employment: "employmentData",
                        Pets: "petsData",
                        Mobiles: "mobileData",
                        Electronics: "electronicsData",
                        "Electronics & Home appliances": "electronicsData",
                        Furniture: "furnitureData",
                        "Greetings & Tributes": "greetingsData",
                        Other: "otherData",
                      };

                      const categoryKey = categoryKeyMap[normalizedCategory];
                      if (categoryKey) {
                        updateData[categoryKey] = editCategoryDetails;
                      }

                      try {
                        const apiId = editingAd.adId || editingAd._id;
                        const response = await updateAd(apiId, updateData);
                        if (response?.success) {
                          setAds((prevAds) => prevAds.map((ad) => {
                            const id = ad.adId || ad._id;
                            if (id !== apiId) return ad;
                            return {
                              ...ad,
                              ...updateData,
                              editCount: Math.max(Number(ad.editCount || 0), 0) + 1,
                              hasUsedEdit: true,
                            };
                          }));
                          setEditingAd(null);
                        } else {
                          setEditError(response?.message || "Unable to save changes. Please try again.");
                        }
                      } catch (error) {
                        setEditError(error?.data?.message || error?.message || "Update failed. Please try again.");
                      } finally {
                        setEditSaving(false);
                      }
                    }}
                    className="w-full rounded-2xl bg-[#157A4F] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#13673a] disabled:cursor-not-allowed disabled:opacity-70 sm:w-auto"
                  >
                    {editSaving ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}


export default function MyAds() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <MyAdsContent />
    </Suspense>
  );
}
