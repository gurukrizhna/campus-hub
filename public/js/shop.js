import {
  collection,
  addDoc,
  doc,
  updateDoc,
  deleteDoc,
  query,
  where,
  getDocs,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { isSafeHttpsUrl, escapeText } from "./security.js";

export async function applyForShowcase(db, applicant, form) {
  if (!form.ventureName || !form.category || !form.inChargeStaffEmail) {
    throw new Error("Venture name, category, and in-charge staff are required.");
  }

  const safeLinks = (form.links || [])
    .map(u => String(u || "").trim())
    .filter(isSafeHttpsUrl);

  if (form.hasWebsite && safeLinks.length === 0) {
    throw new Error("Please enter a valid https:// website or portfolio URL.");
  }

  return addDoc(collection(db, "shops"), {
    ownerUid: applicant.uid,
    ownerRegNo: applicant.regNo,
    ownerName: escapeText(applicant.name), // Non-sensitive only; NO phone number
    department: applicant.department || "",
    year: applicant.year || "",
    ventureName: escapeText(form.ventureName).slice(0, 80),
    category: form.category, // digital_tech | creators_talent | crafts_gifts | academic
    bio: escapeText(form.bio || "").slice(0, 500),
    hasWebsite: Boolean(form.hasWebsite),
    links: safeLinks,
    inChargeStaffEmail: String(form.inChargeStaffEmail).trim().toLowerCase(),
    status: "pending_staff", // pending_staff -> pending_hod -> live | rejected_staff | rejected_hod
    rejectReason: "",
    timeline: {
      submittedAt: new Date().toISOString(),
      staffReviewedAt: null,
      hodReviewedAt: null
    },
    createdAt: serverTimestamp()
  });
}

export async function staffReviewShop(db, shopId, approve, reason = "") {
  const ref = doc(db, "shops", shopId);
  if (approve) {
    await updateDoc(ref, {
      status: "pending_hod",
      rejectReason: "",
      "timeline.staffReviewedAt": new Date().toISOString()
    });
  } else {
    if (!String(reason).trim()) throw new Error("Rejection reason is required.");
    await updateDoc(ref, {
      status: "rejected_staff",
      rejectReason: escapeText(reason).slice(0, 300),
      "timeline.staffReviewedAt": new Date().toISOString()
    });
  }
}

export async function hodReviewShop(db, shopId, approve, reason = "") {
  const ref = doc(db, "shops", shopId);
  if (approve) {
    await updateDoc(ref, {
      status: "live",
      rejectReason: "",
      "timeline.hodReviewedAt": new Date().toISOString()
    });
  } else {
    if (!String(reason).trim()) throw new Error("Rejection reason is required.");
    await updateDoc(ref, {
      status: "rejected_hod",
      rejectReason: escapeText(reason).slice(0, 300),
      "timeline.hodReviewedAt": new Date().toISOString()
    });
  }
}

export async function hodRemoveShop(db, role, shopId) {
  if (!["hod", "registrar", "admin"].includes(role)) {
    throw new Error("Only HOD, Registrar, or Admin can remove a live shop.");
  }
  await deleteDoc(doc(db, "shops", shopId));
}

export async function searchShowcase(db, { keyword = "", department = "", year = "", category = "" }) {
  const constraints = [where("status", "==", "live")];
  if (department) constraints.push(where("department", "==", department));
  if (year) constraints.push(where("year", "==", year));
  if (category) constraints.push(where("category", "==", category));

  const snap = await getDocs(query(collection(db, "shops"), ...constraints));
  const kw = keyword.trim().toLowerCase();

  return snap.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(item => {
      if (!kw) return true;
      return (
        String(item.ventureName || "").toLowerCase().includes(kw) ||
        String(item.bio || "").toLowerCase().includes(kw) ||
        String(item.ownerName || "").toLowerCase().includes(kw)
      );
    });
}