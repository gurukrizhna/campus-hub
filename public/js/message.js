import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  doc,
  getDoc,
  updateDoc,
  serverTimestamp,
  Timestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { findProfanity, escapeText, isSafeHttpsUrl } from "./security.js";

const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_DAILY_OTHER_DEPT_REQUESTS = 10;

export async function lookupByRegNo(db, rawRegNo) {
  const regNo = String(rawRegNo || "").replace(/^@/, "").trim();
  if (!regNo) return null;

  const snap = await getDoc(doc(db, "users_public", regNo));
  if (!snap.exists()) return null;
  return { id: snap.id, ...snap.data() };
}

export async function sendMessageRequest(db, sender, targetRegNo) {
  const target = await lookupByRegNo(db, targetRegNo);
  if (!target) {
    throw new Error("Register number not found.");
  }
  if (target.ownerUid === sender.uid) {
    throw new Error("You cannot send a request to yourself.");
  }

  // 1. Check 1-month cooldown on previously rejected requests
  const prevQ = query(
    collection(db, "message_requests"),
    where("fromUid", "==", sender.uid),
    where("toRegNo", "==", target.regNo)
  );
  const prevSnap = await getDocs(prevQ);
  const nowMs = Date.now();

  for (const d of prevSnap.docs) {
    const data = d.data();
    if (data.status === "pending") {
      throw new Error("Request already pending.");
    }
    if (data.status === "rejected" && data.rejectedAt?.toMillis) {
      if (nowMs - data.rejectedAt.toMillis() < THIRTY_DAYS_MS) {
        const daysLeft = Math.ceil((THIRTY_DAYS_MS - (nowMs - data.rejectedAt.toMillis())) / (24 * 60 * 60 * 1000));
        throw new Error(`Request was rejected. Try again in ${daysLeft} day(s).`);
      }
    }
  }

  // 2. Cross-department daily limit (10/day); same department = unlimited
  const sameDept = sender.department && target.department && sender.department === target.department;
  if (!sameDept) {
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const dayQ = query(
      collection(db, "message_requests"),
      where("fromUid", "==", sender.uid),
      where("createdAt", ">=", Timestamp.fromDate(startOfDay))
    );
    const daySnap = await getDocs(dayQ);
    const crossDeptCount = daySnap.docs.filter(docItem => docItem.data().sameDept === false).length;

    if (crossDeptCount >= MAX_DAILY_OTHER_DEPT_REQUESTS) {
      throw new Error("Daily limit reached (10 requests/day for other departments).");
    }
  }

  // Create request with minimal sender details visible to recipient on review
  return addDoc(collection(db, "message_requests"), {
    fromUid: sender.uid,
    fromRegNo: sender.regNo,
    fromName: escapeText(sender.name),
    fromDepartment: sender.department || "",
    toUid: target.ownerUid || "",
    toRegNo: target.regNo,
    sameDept: Boolean(sameDept),
    status: "pending",
    createdAt: serverTimestamp()
  });
}

export async function respondToRequest(db, requestId, accept) {
  const ref = doc(db, "message_requests", requestId);
  if (accept) {
    await updateDoc(ref, { status: "accepted", respondedAt: serverTimestamp() });
  } else {
    await updateDoc(ref, { status: "rejected", rejectedAt: serverTimestamp() });
  }
}

export function validateMessageBeforeSend(text) {
  const hits = findProfanity(text);
  return {
    ok: hits.length === 0,
    flaggedWords: hits,
    cleanText: escapeText(text).trim()
  };
}

export async function submitComplaint(db, sender, payload) {
  const check = validateMessageBeforeSend(`${payload.subject || ""} ${payload.details || ""}`);
  if (!check.ok) {
    throw new Error(`Remove restricted words before sending: ${check.flaggedWords.join(", ")}`);
  }

  const safeAttachmentUrl = payload.attachmentUrl && isSafeHttpsUrl(payload.attachmentUrl)
    ? payload.attachmentUrl.trim()
    : "";

  return addDoc(collection(db, "complaints"), {
    senderUid: sender.uid,
    senderRegNo: sender.regNo,
    department: sender.department || "",
    targetRole: payload.targetRole || "staff", // staff | hod | registrar
    category: payload.category || "custom",
    subject: escapeText(payload.subject || "").slice(0, 120),
    details: escapeText(payload.details || "").slice(0, 2000),
    attachmentUrl: safeAttachmentUrl,
    status: "open",
    createdAt: serverTimestamp()
  });
}