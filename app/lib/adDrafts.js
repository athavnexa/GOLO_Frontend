"use client";

const STORAGE_PREFIX = "choja_ad_drafts";

function getStorageKey(userKey) {
  const safeKey = String(userKey || "guest").trim().toLowerCase() || "guest";
  return `${STORAGE_PREFIX}:${safeKey}`;
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.readAsDataURL(file);
  });
}

function compressImageFile(file, maxDim = 900, quality = 0.72) {
  return new Promise((resolve) => {
    readFileAsDataUrl(file)
      .then((dataUrl) => {
        if (typeof document === "undefined" || !dataUrl.startsWith("data:image/")) {
          resolve(dataUrl);
          return;
        }
        const img = new window.Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width >= height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(dataUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          const compressed = canvas.toDataURL("image/jpeg", quality);
          resolve(compressed || dataUrl);
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
      })
      .catch(() => resolve(""));
  });
}

/**
 * Converts PostAdForm uploadedImages (which may contain `{ file, url: 'blob:...' }`)
 * into persistable URL / compressed base64 data URL strings.
 */
export async function prepareDraftImages(uploadedImages) {
  if (!Array.isArray(uploadedImages) || uploadedImages.length === 0) return [];
  const results = [];

  for (const item of uploadedImages) {
    if (!item) continue;
    if (typeof item === "string") {
      if (item.startsWith("http") || item.startsWith("/") || item.startsWith("data:image/")) {
        results.push(item);
      }
      continue;
    }

    if (item.file instanceof File || item.file instanceof Blob) {
      const compressed = await compressImageFile(item.file);
      if (compressed) results.push(compressed);
      continue;
    }

    const url = item.url || item.preview || "";
    if (typeof url === "string") {
      if (url.startsWith("http") || url.startsWith("/") || url.startsWith("data:image/")) {
        results.push(url);
      } else if (url.startsWith("blob:")) {
        try {
          const resp = await fetch(url);
          const blob = await resp.blob();
          const compressed = await compressImageFile(blob);
          if (compressed) results.push(compressed);
        } catch {
          // Blob URL expired or inaccessible; skip safely
        }
      }
    }
  }

  return results;
}

export function listAdDrafts(userKey) {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(getStorageKey(userKey));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((d) => d && typeof d === "object" && d.id)
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0));
  } catch {
    return [];
  }
}

export function getAdDraft(userKey, draftId) {
  if (!draftId) return null;
  const drafts = listAdDrafts(userKey);
  const found = drafts.find((d) => String(d.id) === String(draftId)) || null;
  if (!found) return null;

  const revivedDates = Array.isArray(found.selectedDates)
    ? found.selectedDates
        .map((d) => (d instanceof Date ? d : new Date(d)))
        .filter((d) => d instanceof Date && !Number.isNaN(d.getTime()))
    : [];

  return {
    ...found,
    selectedDates: revivedDates,
  };
}

function sanitizeDraftImages(images) {
  if (!Array.isArray(images)) return [];
  return images
    .map((img) => (typeof img === "string" ? img : img?.url || img?.preview || ""))
    .filter(
      (url) =>
        typeof url === "string" &&
        (url.startsWith("http") ||
          url.startsWith("/") ||
          (url.startsWith("data:image/") && url.length < 1500000)),
    );
}

export function saveAdDraft(userKey, draftPayload) {
  if (typeof window === "undefined") return null;
  const existing = listAdDrafts(userKey);
  const now = Date.now();
  const id =
    draftPayload?.id ||
    `draft_${now}_${Math.random().toString(36).slice(2, 8)}`;

  const record = {
    id,
    templateId: Number(draftPayload?.templateId) || 1,
    title: String(draftPayload?.title || "").trim(),
    description: String(draftPayload?.description || "").trim(),
    cities: Array.isArray(draftPayload?.cities) ? draftPayload.cities : [],
    cityDetails: Array.isArray(draftPayload?.cityDetails)
      ? draftPayload.cityDetails
      : [],
    uploadedImages: sanitizeDraftImages(draftPayload?.uploadedImages),
    primaryContact: String(draftPayload?.primaryContact || "").trim(),
    selectedCategory: draftPayload?.selectedCategory || null,
    subCategory: draftPayload?.subCategory || null,
    selectedDates: Array.isArray(draftPayload?.selectedDates)
      ? draftPayload.selectedDates
          .map((d) => (d instanceof Date ? d : new Date(d)))
          .filter((d) => d instanceof Date && !Number.isNaN(d.getTime()))
          .map((d) => d.toISOString())
      : [],
    mobilePrice: String(draftPayload?.mobilePrice || ""),
    monthlyRent: String(draftPayload?.monthlyRent || ""),
    propertyTypeRent: String(draftPayload?.propertyTypeRent || ""),
    categoryDetails:
      draftPayload?.categoryDetails && typeof draftPayload.categoryDetails === "object"
        ? draftPayload.categoryDetails
        : null,
    updatedAt: now,
  };

  const next = [record, ...existing.filter((d) => String(d.id) !== String(id))];

  try {
    localStorage.setItem(getStorageKey(userKey), JSON.stringify(next));
    window.dispatchEvent(new Event("chojaDraftsUpdated"));
    return { success: true, draft: record };
  } catch {
    // Retry without images if quota exceeded
    try {
      const liteRecord = { ...record, uploadedImages: [] };
      const liteNext = [
        liteRecord,
        ...existing.filter((d) => String(d.id) !== String(id)),
      ];
      localStorage.setItem(getStorageKey(userKey), JSON.stringify(liteNext));
      window.dispatchEvent(new Event("chojaDraftsUpdated"));
      return {
        success: true,
        draft: liteRecord,
        imagesSkipped: true,
      };
    } catch {
      return {
        success: false,
        error: "Storage full. Please delete old drafts and try again.",
      };
    }
  }
}

export function deleteAdDraft(userKey, draftId) {
  if (typeof window === "undefined" || !draftId) return [];
  const next = listAdDrafts(userKey).filter(
    (d) => String(d.id) !== String(draftId),
  );
  try {
    localStorage.setItem(getStorageKey(userKey), JSON.stringify(next));
    window.dispatchEvent(new Event("chojaDraftsUpdated"));
  } catch {
    // Ignore storage errors
  }
  return next;
}
