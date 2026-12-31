import {
  ref,
  push,
  set,
  get,
  update,
  remove,
  onValue,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { rtdb } from "./firebase-config.js";
import { sanitizePublicProfile } from "./security.js";

const SHOPS_PATH = "shops";

/**
 * Student applies for a new shop and selects the staff reviewer.
 */
export async function applyForShop(ownerProfile, shopData, assignedStaffRegNo) {
  const shopName = String(shopData.shopName || "").trim();
  const description = String(shopData.description || "").trim();
  const products = String(shopData.products || "").trim();
  const website = String(shopData.website || "").trim();
  const category = String(shopData.category || "General").trim();

  if (!shopName || !description || !products || !assignedStaffRegNo) {
    throw new Error("Shop name, description, products, and staff in-charge are required.");
  }

  const newShopRef = push(ref(rtdb, SHOPS_PATH));
  const safeOwner = sanitizePublicProfile(ownerProfile);

  await set(newShopRef, {
    id: newShopRef.key,
    shopName,
    description,
    products,
    category,
    website: website || "",
    owner: safeOwner, // phone/mobile strictly excluded
    assignedStaffRegNo: String(assignedStaffRegNo).trim(),
    status: "pending_staff",
    rejectReason: "",
    deskHistory: {
      submittedAt: serverTimestamp(),
      staffReviewedAt: null,
      hodReviewedAt: null
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  return newShopRef.key;
}

/**
 * Stage 1: Staff reviews a shop request -> moves to pending_hod or rejected.
 */
export async function staffReviewShop(shopId, actorProfile, decision, reason = "") {
  if (!["staff", "admin"].includes(actorProfile.role)) {
    throw new Error("Only Staff or Admin can perform Stage 1 review.");
  }
  if (decision === "reject" && !String(reason).trim()) {
    throw new Error("Rejection reason is mandatory.");
  }

  const updates =
    decision === "approve"
      ? {
          status: "pending_hod",
          rejectReason: "",
          staffReviewer: sanitizePublicProfile(actorProfile),
          "deskHistory/staffReviewedAt": serverTimestamp(),
          updatedAt: serverTimestamp()
        }
      : {
          status: "rejected",
          rejectReason: String(reason).trim(),
          staffReviewer: sanitizePublicProfile(actorProfile),
          "deskHistory/staffReviewedAt": serverTimestamp(),
          updatedAt: serverTimestamp()
        };

  await update(ref(rtdb, `${SHOPS_PATH}/${shopId}`), updates);
}

/**
 * Stage 2: HOD reviews a staff-approved shop -> approved or rejected.
 */
export async function hodReviewShop(shopId, actorProfile, decision, reason = "") {
  if (!["hod", "registrar", "admin"].includes(actorProfile.role)) {
    throw new Error("Only HOD, Registrar, or Admin can perform Stage 2 approval.");
  }
  if (decision === "reject" && !String(reason).trim()) {
    throw new Error("Rejection reason is mandatory.");
  }

  const snap = await get(ref(rtdb, `${SHOPS_PATH}/${shopId}`));
  if (!snap.exists()) throw new Error("Shop not found.");
  if (snap.val().status !== "pending_hod" && actorProfile.role !== "admin") {
    throw new Error("This shop has not cleared Staff review yet.");
  }

  const updates =
    decision === "approve"
      ? {
          status: "approved",
          rejectReason: "",
          hodReviewer: sanitizePublicProfile(actorProfile),
          "deskHistory/hodReviewedAt": serverTimestamp(),
          updatedAt: serverTimestamp()
        }
      : {
          status: "rejected",
          rejectReason: String(reason).trim(),
          hodReviewer: sanitizePublicProfile(actorProfile),
          "deskHistory/hodReviewedAt": serverTimestamp(),
          updatedAt: serverTimestamp()
        };

  await update(ref(rtdb, `${SHOPS_PATH}/${shopId}`), updates);
}

/**
 * Only HOD, Registrar, or Admin can permanently remove a shop. Staff cannot.
 */
export async function removeShop(shopId, actorProfile) {
  if (!["hod", "registrar", "admin"].includes(actorProfile.role)) {
    throw new Error("Only HOD, Registrar, or Admin can remove a shop.");
  }
  await remove(ref(rtdb, `${SHOPS_PATH}/${shopId}`));
}

/**
 * Live listener for all shops (UI filters by status/role).
 */
export function subscribeShops(callback) {
  const shopsRef = ref(rtdb, SHOPS_PATH);
  return onValue(shopsRef, (snap) => {
    const val = snap.val() || {};
    const list = Object.values(val).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    callback(list);
  });
}

/**
 * Search & filter approved shops by query, department, year, or category.
 */
export function filterShops(shops, { query = "", department = "", year = "", category = "" } = {}) {
  const q = String(query).trim().toLowerCase();
  const dept = String(department).trim().toLowerCase();
  const yr = String(year).trim();
  const cat = String(category).trim().toLowerCase();

  return shops.filter((shop) => {
    if (shop.status !== "approved") return false;
    if (dept && String(shop.owner?.department || "").toLowerCase() !== dept) return false;
    if (yr && String(shop.owner?.year || "") !== yr) return false;
    if (cat && String(shop.category || "").toLowerCase() !== cat) return false;

    if (q) {
      const hay = `${shop.shopName} ${shop.products} ${shop.description} ${shop.owner?.name || ""}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}
