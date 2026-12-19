"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Save, Sparkles, Trash2, Pause, Play, CreditCard, CheckCircle2 } from "lucide-react";
import { useAuth } from "../../../context/AuthContext";
import MerchantNavbar from "../../MerchantNavbar";
import { 
  getMyBannerPromotions, 
  updateMyBannerPromotion, 
  deleteBannerPromotion,
  openRazorpayCheckout,
  payForBannerPromotion 
} from "../../../lib/api/merchant";
import { uploadToCloudinary } from "../../../services/cloudinaryConfig";

const BANNER_CATEGORIES = [
  "Fashion",
  "Electronics",
  "Groceries",
  "Home Decor",
  "Beauty",
  "Healthcare",
  "Sports",
  "Books",
  "Toys",
  "Automotive",
  "Jewelry",
  "Food & Beverages",
  "Pet Supplies",
  "Stationery",
  "Services",
];

function toDateInputValue(dateValue) {
  if (!dateValue) return "";
  if (typeof dateValue === "string" && /^\d{4}-\d{2}-\d{2}/.test(dateValue)) return dateValue.slice(0, 10);

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return "";

  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function buildSelectedDates(startDate, endDate) {
  if (!startDate) return [];

  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate || startDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return [];

  const dates = [];
  const cursor = new Date(start);
  let guard = 0;

  while (cursor <= end && guard < 366) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }

  return dates;
}

export default function MerchantBannerEditPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#FAFAFA]" />}>
      <MerchantBannerEditContent />
    </Suspense>
  );
}

function MerchantBannerEditContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const bannerId = searchParams.get("id");
  const { user, loading, logout } = useAuth();
  const fileInputRef = useRef(null);
  const [isFetching, setIsFetching] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [fetchError, setFetchError] = useState("");
  const [saveMessage, setSaveMessage] = useState("");
  const [formData, setFormData] = useState({
    id: "",
    bannerTitle: "",
    bannerCategory: "Fashion",
    imageUrl: "",
    startDate: "",
    endDate: "",
    description: "",
    targetCities: [],
    isPaused: false,
  });

  const [isDeleting, setIsDeleting] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [bannerData, setBannerData] = useState(null);
  const [isPaying, setIsPaying] = useState(false);

  const handleMerchantLogout = async () => {
    await logout();
    router.push("/merchant-login");
  };

  const handleInputChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      setFetchError("");
      const response = await uploadToCloudinary(file);
      setFormData((prev) => ({ ...prev, imageUrl: response?.url || response?.secure_url || prev.imageUrl }));
      setSaveMessage("Banner image uploaded successfully.");
    } catch (error) {
      setFetchError(error?.message || "Failed to upload banner image");
    } finally {
      setIsUploading(false);
      event.target.value = "";
    }
  };

  const triggerImageUpload = () => fileInputRef.current?.click();

  const handleRemoveBannerImage = () => {
    setFormData((prev) => ({ ...prev, imageUrl: "" }));
    setSaveMessage("Banner image removed from preview.");
  };

  const handleSave = async () => {
    if (!formData.id) return;

    try {
      setIsSaving(true);
      setFetchError("");
      setSaveMessage("");

      const selectedDates = buildSelectedDates(formData.startDate, formData.endDate || formData.startDate);

      await updateMyBannerPromotion(formData.id, {
        bannerTitle: formData.bannerTitle,
        bannerCategory: formData.bannerCategory,
        imageUrl: formData.imageUrl,
        description: formData.description,
        selectedDates,
      });

      setSaveMessage("Banner updated successfully.");
    } catch (error) {
      setFetchError(error?.data?.message || error?.message || "Failed to update banner");
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePause = async () => {
    if (!formData.id) return;

    try {
      setIsSaving(true);
      setFetchError("");
      setSaveMessage("");

      const action = formData.isPaused ? "resume" : "pause";
      await updateMyBannerPromotion(formData.id, { action });
      
      setSaveMessage(formData.isPaused ? "Banner resumed successfully. The end date has been extended." : "Banner paused successfully.");
      setTimeout(() => {
        window.location.reload();
      }, 1500);
    } catch (error) {
      setFetchError(error?.data?.message || error?.message || "Failed to change banner status");
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/merchant-login?redirect=/merchant/banners/edit");
      return;
    }

    if (!loading && user && user.accountType !== "merchant") {
      router.replace("/");
    }
  }, [loading, user, router]);

  useEffect(() => {
    if (!user || user.accountType !== "merchant") return;
    if (!bannerId) {
      router.replace("/merchant/banners");
      return;
    }

    const loadBanner = async () => {
      try {
        setIsFetching(true);
        setFetchError("");
        const res = await getMyBannerPromotions();
        const banners = Array.isArray(res?.data) ? res.data : [];
        const banner = banners.find((item) => item.requestId === bannerId || item._id === bannerId) || null;

        if (!banner) {
          setFetchError("Banner not found");
          return;
        }

        setBannerData(banner);
        setFormData({
          id: banner.requestId || banner._id || "",
          bannerTitle: banner.bannerTitle || "",
          bannerCategory: banner.bannerCategory || "Fashion",
          imageUrl: banner.imageUrl || "",
          startDate: toDateInputValue(banner.startDate),
          endDate: toDateInputValue(banner.endDate),
          description: banner.description || "",
          targetCities: banner.targetCities || [],
          isPaused: !!banner.pausedAt,
        });
      } catch (error) {
        setFetchError(error?.message || "Failed to load banner");
      } finally {
        setIsFetching(false);
      }
    };

    loadBanner();
  }, [user, bannerId, router]);

  if (loading || !user) return <div className="min-h-screen bg-[#FAFAFA]" />;
  if (user.accountType !== "merchant") return null;

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      setFetchError("");
      await deleteBannerPromotion(bannerId);
      router.push("/merchant/banners");
    } catch (error) {
      setFetchError(error?.data?.message || error?.message || "Failed to delete banner");
      setIsDeleting(false);
      setShowDeleteModal(false);
    }
  };

  const isPaymentPending = useMemo(() => {
    if (!bannerData) return false;
    const paymentStatus = String(bannerData.paymentStatus || "").trim().toLowerCase();
    const status = String(bannerData.status || "").trim().toLowerCase();
    if (paymentStatus === "paid") return false;
    return (
      paymentStatus === "pending" ||
      paymentStatus === "cancelled" ||
      paymentStatus === "failed" ||
      paymentStatus === "unpaid" ||
      paymentStatus === "" ||
      status === "pending" ||
      status === "pending_payment" ||
      status === "cancelled" ||
      !bannerData.paidAt
    );
  }, [bannerData]);

  const handlePayNow = async () => {
    if (!bannerData) return;
    const targetId = bannerData.requestId || bannerData._id || bannerId;
    if (!targetId) return;

    try {
      setIsPaying(true);
      setFetchError("");
      setSaveMessage("Opening secure Razorpay payment gateway...");

      const payAmount = Math.max(1, Math.round(Number(bannerData.totalPrice || 1)));

      const paymentResult = await openRazorpayCheckout({
        amount: payAmount,
        description: `Banner Promotion: ${formData.bannerTitle || bannerData.bannerTitle || "Banner"}`,
        notes: {
          type: "banner",
          bannerRequestId: targetId,
          bannerTitle: formData.bannerTitle || bannerData.bannerTitle || "",
          category: formData.bannerCategory || bannerData.bannerCategory || "",
        },
        prefill: {
          name: user?.name || user?.merchantProfile?.businessName || "",
          email: user?.email || "",
          contact: user?.phone || user?.merchantProfile?.phone || "",
        },
      });

      const paymentRef =
        paymentResult?.verification?.payment?.razorpayPaymentId ||
        paymentResult?.verification?.razorpayPaymentId ||
        paymentResult?.paymentRecord?.razorpayPaymentId ||
        `PAY_${Date.now()}`;

      setSaveMessage("Payment verified! Activating and publishing your banner...");
      await payForBannerPromotion(targetId, paymentRef);

      setBannerData((prev) => ({
        ...prev,
        paymentStatus: "paid",
        status: "active",
        paidAt: new Date().toISOString(),
        paymentReference: paymentRef,
      }));
      setSaveMessage("Payment completed successfully! Your banner is now approved, active, and published.");
    } catch (err) {
      console.error("Payment failed", err);
      setFetchError(err?.data?.message || err?.message || "Payment checkout was cancelled or failed.");
    } finally {
      setIsPaying(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAFAFA] text-[#1b1b1b]" style={{ fontFamily: "var(--font-poppins), system-ui, sans-serif" }}>
      <MerchantNavbar activeKey="banners" />

      <main className="w-full px-6 py-6 lg:px-10">
        <div className="mx-auto w-full max-w-[1200px] space-y-4">
          <button onClick={() => router.push("/merchant/banners")} className="inline-flex items-center gap-2 text-[13px] text-[#5a5a5a]">
            <ArrowLeft size={14} /> Back to Banners
          </button>

          <section className="rounded-[24px] border border-[#e8e8e8] bg-white p-6 shadow-[0_18px_45px_-28px_rgba(15,28,44,0.35)]">
            <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="mb-2 inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.25em] text-[#8a5d00]">
                  <Sparkles size={12} /> Banner Studio
                </p>
                <h1 className="text-[32px] font-semibold leading-tight text-[#1e1e1e] lg:text-[38px]">Edit Banner</h1>
                <p className="mt-2 text-[13px] text-[#667085]">Update the promotion details, visibility dates, and supporting copy for this banner.</p>
              </div>
            </div>

            {fetchError ? <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[12px] text-red-700">{fetchError}</div> : null}
            {saveMessage ? <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12px] text-emerald-700">{saveMessage}</div> : null}

            {isPaymentPending ? (
              <div className="mb-6 rounded-[20px] border-2 border-[#eab308] bg-[#fffdf0] p-5 shadow-sm">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex items-start gap-3.5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-800">
                      <CreditCard size={22} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-[16px] font-bold text-gray-900">Payment Pending / Not Completed</h3>
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                          Unpaid
                        </span>
                      </div>
                      <p className="mt-1 text-[13px] text-gray-600">
                        This banner is currently unpublished because the payment was not completed. Pay <span className="font-bold text-[#1f1f1f]">₹{bannerData?.totalPrice || 0}</span> to activate and post it immediately.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handlePayNow}
                    disabled={isPaying || isSaving}
                    className="inline-flex shrink-0 items-center justify-center gap-2 rounded-[12px] bg-[#157a4f] px-6 py-3 text-[13px] font-semibold text-white shadow-md transition hover:bg-[#12653e] disabled:cursor-not-allowed disabled:opacity-70"
                  >
                    <CreditCard size={15} />
                    {isPaying ? "Processing..." : `Pay Now (₹${bannerData?.totalPrice || 0})`}
                  </button>
                </div>
              </div>
            ) : bannerData?.paymentStatus === "paid" ? (
              <div className="mb-6 flex items-center justify-between rounded-[16px] border border-emerald-200 bg-emerald-50 px-4 py-3">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={16} className="text-emerald-600" />
                  <span className="text-[13px] font-semibold text-emerald-800">Payment Verified & Completed</span>
                  {bannerData?.paidAt && (
                    <span className="text-[11px] text-emerald-600">
                      (Paid on {new Date(bannerData.paidAt).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })})
                    </span>
                  )}
                </div>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-800">
                  ₹{bannerData?.totalPrice || 0} Paid
                </span>
              </div>
            ) : null}

            {isFetching ? <div className="rounded-xl border border-[#e7e7e7] bg-[#fafafa] px-4 py-6 text-[13px] text-[#666]">Loading banner details...</div> : (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.05fr_0.95fr]">
                <div className="space-y-5">
                  <div className="rounded-[20px] border border-[#edf0f4] bg-[#fbfcff] p-5">
                    <div className="grid gap-4 md:grid-cols-2">
                      <label className="text-[12px] font-semibold text-[#374151]">
                        Banner title
                        <input value={formData.bannerTitle} onChange={(event) => handleInputChange("bannerTitle", event.target.value)} className="mt-2 h-11 w-full rounded-[12px] border border-[#d7dce4] bg-white px-3 text-[13px] outline-none" placeholder="Seasonal Sale" />
                      </label>
                      <label className="text-[12px] font-semibold text-[#374151]">
                        Category
                        <select
                          value={formData.bannerCategory}
                          onChange={(event) => handleInputChange("bannerCategory", event.target.value)}
                          className="mt-2 h-11 w-full rounded-[12px] border border-[#d7dce4] bg-white px-3 text-[13px] outline-none"
                        >
                          {BANNER_CATEGORIES.map((item) => (
                            <option key={item} value={item}>{item}</option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[12px] font-semibold text-[#374151] md:col-span-2">
                        Banner image
                        <div className="mt-2 flex flex-wrap items-center gap-3">
                          <button type="button" onClick={triggerImageUpload} disabled={isUploading} className="inline-flex items-center rounded-[12px] border border-[#157a4f] bg-white px-4 py-2 text-[12px] font-semibold text-[#157a4f] transition hover:bg-[#f4fbf7] disabled:cursor-not-allowed disabled:opacity-70">
                            {isUploading ? "Uploading..." : "Upload image"}
                          </button>
                          {formData.imageUrl ? (
                            <button type="button" onClick={handleRemoveBannerImage} className="rounded-[12px] border border-[#d7dce4] bg-white px-4 py-2 text-[12px] font-semibold text-[#374151]">
                              Remove image
                            </button>
                          ) : null}
                          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                        </div>
                        <p className="mt-2 text-[11px] text-[#667085]">Select a local image to replace the current banner artwork.</p>
                      </label>
                      <label className="text-[12px] font-semibold text-[#374151]">
                        Start date (Locked)
                        <input type="date" value={formData.startDate} disabled className="mt-2 h-11 w-full rounded-[12px] border border-[#d7dce4] bg-gray-50 px-3 text-[13px] text-gray-500 outline-none cursor-not-allowed" />
                      </label>
                      <label className="text-[12px] font-semibold text-[#374151]">
                        End date (Locked)
                        <input type="date" value={formData.endDate} disabled className="mt-2 h-11 w-full rounded-[12px] border border-[#d7dce4] bg-gray-50 px-3 text-[13px] text-gray-500 outline-none cursor-not-allowed" />
                      </label>
                      <div className="text-[12px] font-semibold text-[#374151] md:col-span-2 pt-2">
                        Target Locations
                        <div className="mt-2 flex flex-wrap gap-2">
                          {formData.targetCities && formData.targetCities.length > 0 ? (
                            formData.targetCities.map((city, idx) => (
                              <span key={idx} className="inline-flex items-center rounded-full bg-[#f3f4f6] border border-[#e5e7eb] px-3 py-1 text-[11px] font-medium text-[#4b5563]">
                                {city}
                              </span>
                            ))
                          ) : (
                            <span className="text-[#8a8a8a] font-normal text-[12px] italic">Global (All locations)</span>
                          )}
                        </div>
                        <p className="mt-1.5 text-[11px] font-normal text-[#667085]">Target locations cannot be changed after the banner is created.</p>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-[20px] border border-[#edf0f4] bg-white p-5">
                    <label className="text-[12px] font-semibold text-[#374151]">
                      Description
                      <textarea value={formData.description} onChange={(event) => handleInputChange("description", event.target.value)} rows={4} className="mt-2 w-full rounded-[12px] border border-[#d7dce4] bg-white px-3 py-3 text-[13px] outline-none" placeholder="Short campaign description" />
                    </label>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="rounded-[20px] border border-[#edf0f4] bg-[#fffaf2] p-5">
                    <h2 className="text-[18px] font-semibold text-[#1f1f1f]">Preview</h2>
                    <div className="mt-4 overflow-hidden rounded-[18px] border border-[#eadfb6] bg-white">
                      <div className="relative h-40 w-full bg-[#f7f4ea]">
                        {formData.imageUrl ? (
                          <Image src={formData.imageUrl} alt={formData.bannerTitle || "Banner preview"} fill className="object-cover" />
                        ) : (
                          <div className="flex h-full items-center justify-center text-[12px] text-[#8a8a8a]">Add an image URL to preview the banner</div>
                        )}
                      </div>
                      <div className="p-4">
                        <p className="text-[11px] uppercase tracking-[0.25em] text-[#8a5d00]">{formData.bannerCategory || "Promotion"}</p>
                        <h3 className="mt-1 text-[18px] font-semibold text-[#1f1f1f]">{formData.bannerTitle || "Untitled banner"}</h3>
                        <p className="mt-2 text-[12px] leading-5 text-[#5f6368]">{formData.description || "Your banner message will appear here."}</p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <button onClick={handleSave} disabled={isSaving || isPaying} className="inline-flex items-center gap-2 rounded-[12px] bg-[#157a4f] px-5 py-3 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#12653e] disabled:cursor-not-allowed disabled:opacity-70">
                      <Save size={14} /> {isSaving ? "Saving..." : "Save Banner"}
                    </button>
                    {isPaymentPending ? (
                      <button
                        type="button"
                        onClick={handlePayNow}
                        disabled={isPaying || isSaving}
                        className="inline-flex items-center gap-2 rounded-[12px] bg-[#2f9e58] px-5 py-3 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#258548] disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        <CreditCard size={14} /> {isPaying ? "Processing..." : `Pay Now (₹${bannerData?.totalPrice || 0})`}
                      </button>
                    ) : null}
                    <button onClick={handleTogglePause} disabled={isSaving || isPaying || isPaymentPending} className="inline-flex items-center gap-2 rounded-[12px] bg-[#ff9800] px-5 py-3 text-[13px] font-semibold text-white shadow-sm transition hover:bg-[#e68a00] disabled:cursor-not-allowed disabled:opacity-70">
                      {formData.isPaused ? <Play size={14} /> : <Pause size={14} />} {formData.isPaused ? "Resume Banner" : "Pause Banner"}
                    </button>
                    <button 
                      onClick={() => setShowDeleteModal(true)} 
                      disabled={isDeleting || isSaving || isPaying}
                      className="inline-flex items-center gap-2 rounded-[12px] bg-red-500 px-5 py-3 text-[13px] font-semibold text-white shadow-sm transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-70"
                    >
                      <Trash2 size={14} /> {isDeleting ? "Deleting..." : "Delete Banner"}
                    </button>
                    <button onClick={() => router.push("/merchant/banners")} className="rounded-[12px] border border-[#d7dce4] bg-white px-5 py-3 text-[13px] font-semibold text-[#374151]">Cancel</button>
                  </div>
                </div>
              </div>
            )}
            </section>
          </div>
        </main>

        {showDeleteModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm px-4">
            <div className="w-full max-w-sm rounded-[24px] bg-white p-6 shadow-xl relative overflow-hidden">
              <div className="absolute top-0 left-0 h-1.5 w-full bg-red-500" />
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-red-100">
                <Trash2 className="h-6 w-6 text-red-500" />
              </div>
              <h3 className="mt-5 text-center text-[18px] font-bold text-gray-900">Delete Banner</h3>
              <p className="mt-2 text-center text-[13px] text-gray-500 leading-relaxed">
                Are you sure you want to delete this banner? This action will immediately remove it from public view, but it will remain in your history.
              </p>
              <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-center">
                <button
                  onClick={() => setShowDeleteModal(false)}
                  disabled={isDeleting}
                  className="rounded-[12px] border border-gray-200 bg-white px-5 py-3 text-[13px] font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50 sm:flex-1"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={isDeleting}
                  className="rounded-[12px] bg-red-500 px-5 py-3 text-[13px] font-semibold text-white shadow-sm transition hover:bg-red-600 disabled:opacity-70 sm:flex-1 flex items-center justify-center"
                >
                  {isDeleting ? "Deleting..." : "Yes, Delete"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
}

