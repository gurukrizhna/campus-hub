import {
  ref,
  push,
  set,
  get,
  update,
  onValue,
  onChildAdded,
  query,
  limitToLast,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { rtdb } from "./firebase-config.js";
import {
  findVulgarWords,
  canSendChatRequest,
  sanitizePublicProfile
} from "./security.js";

const REQUESTS_PATH = "chat_requests";
const REQUEST_STATE_PATH = "chat_request_state";
const CHATS_PATH = "chats";
const PRIORITY_PATH = "priority_messages";
const COMPLAINTS_PATH = "complaints";

export const COMPLAINT_CATEGORIES = [
  "Classroom / Lab Issue",
  "Harassment / Bullying",
  "Ragging",
  "Attendance / Internal Marks",
  "Fee / Scholarship",
  "Transport / Hostel",
  "Custom"
];

export const PRIORITY_RANK = {
  registrar: 3,
  hod: 2,
  staff: 1,
  admin: 3
};

/**
 * Deterministic room ID for 1-to-1 chat between two register numbers.
 */
export function getDirectRoomId(regA, regB) {
  return [String(regA).trim().toUpperCase(), String(regB).trim().toUpperCase()]
    .sort()
    .join("__");
}

/**
 * Send a chat request by target register number.
 * Enforces: 10/day for other departments, unlimited for same dept, 30-day reject cooldown.
 */
export async function sendChatRequest(senderProfile, targetRecord) {
  const senderReg = String(senderProfile.regNo || "").trim().toUpperCase();
  const targetReg = String(targetRecord.regNo || "").trim().toUpperCase();

  if (!senderReg || !targetReg) throw new Error("Register number is required.");
  if (senderReg === targetReg) throw new Error("Cannot send request to yourself.");

  const stateSnap = await get(ref(rtdb, `${REQUEST_STATE_PATH}/${senderReg}`));
  const state = stateSnap.val() || {};

  const check = canSendChatRequest(senderProfile, targetRecord, state);
  if (!check.ok) throw new Error(check.reason);

  const reqRef = push(ref(rtdb, `${REQUESTS_PATH}/${targetReg}`));
  await set(reqRef, {
    id: reqRef.key,
    from: sanitizePublicProfile(senderProfile), // strictly no phone/mobile
    toRegNo: targetReg,
    status: "pending",
    createdAt: serverTimestamp()
  });

  // Track daily count only if cross-department
  const sameDept =
    String(senderProfile.department || "").trim().toLowerCase() ===
    String(targetRecord.department || "").trim().toLowerCase();

  if (!sameDept) {
    const today = new Date().toISOString().slice(0, 10);
    const prev = Number(state.otherDeptCount?.[today] || 0);
    await update(ref(rtdb, `${REQUEST_STATE_PATH}/${senderReg}/otherDeptCount`), {
      [today]: prev + 1
    });
  }

  return reqRef.key;
}

/**
 * Receiver accepts or rejects a pending chat request.
 * On reject, writes 30-day cooldown timestamp for the sender.
 */
export async function respondToChatRequest(receiverProfile, requestId, senderRegNo, decision) {
  const receiverReg = String(receiverProfile.regNo || "").trim().toUpperCase();
  const senderReg = String(senderRegNo || "").trim().toUpperCase();
  const reqPath = `${REQUESTS_PATH}/${receiverReg}/${requestId}`;

  if (decision === "accept") {
    const roomId = getDirectRoomId(receiverReg, senderReg);
    await update(ref(rtdb, reqPath), {
      status: "accepted",
      roomId,
      respondedAt: serverTimestamp()
    });
    return { status: "accepted", roomId };
  }

  await update(ref(rtdb, reqPath), {
    status: "rejected",
    respondedAt: serverTimestamp()
  });
  await update(ref(rtdb, `${REQUEST_STATE_PATH}/${senderReg}/rejectedAt`), {
    [receiverReg]: Date.now()
  });
  return { status: "rejected", roomId: null };
}

/**
 * Live listener for incoming chat requests (for the receiver).
 */
export function subscribeIncomingRequests(myRegNo, callback) {
  const reg = String(myRegNo || "").trim().toUpperCase();
  return onValue(ref(rtdb, `${REQUESTS_PATH}/${reg}`), (snap) => {
    const val = snap.val() || {};
    const list = Object.values(val)
      .filter((r) => r.status === "pending")
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    callback(list);
  });
}

/**
 * Live listener for a chat room's latest 50 messages.
 */
export function subscribeRoom(roomId, onMessage) {
  const q = query(ref(rtdb, `${CHATS_PATH}/${roomId}/messages`), limitToLast(50));
  return onChildAdded(q, (snap) => onMessage({ id: snap.key, ...snap.val() }));
}

/**
 * Send a chat message with built-in vulgar word detection (English, Tamil, Thanglish).
 * Returns { ok: false, flaggedWords } if blocked so UI can highlight them.
 */
export async function sendMessage(roomId, senderProfile, text) {
  const clean = String(text || "").trim();
  if (!clean) return { ok: false, reason: "Message cannot be empty.", flaggedWords: [] };

  const flaggedWords = findVulgarWords(clean);
  if (flaggedWords.length > 0) {
    return {
      ok: false,
      reason: "Remove highlighted words before sending.",
      flaggedWords
    };
  }

  const msgRef = push(ref(rtdb, `${CHATS_PATH}/${roomId}/messages`));
  await set(msgRef, {
    id: msgRef.key,
    senderRegNo: String(senderProfile.regNo || ""),
    senderName: String(senderProfile.name || "Student"),
    role: String(senderProfile.role || "student"),
    text: clean,
    createdAt: serverTimestamp()
  });

  return { ok: true, id: msgRef.key, flaggedWords: [] };
}

/**
 * Send a priority pinned broadcast (Staff -> Dept, HOD -> Dept/Staff, Registrar -> All/Dept).
 */
export async function sendPriorityMessage(senderProfile, { title, body, targetScope = "department", targetDept = "" }) {
  const rank = PRIORITY_RANK[senderProfile.role];
  if (!rank) throw new Error("Only Staff, HOD, Registrar, or Admin can send priority broadcasts.");

  const flaggedWords = findVulgarWords(`${title} ${body}`);
  if (flaggedWords.length > 0) {
    return { ok: false, reason: "Remove highlighted words before sending.", flaggedWords };
  }

  const msgRef = push(ref(rtdb, PRIORITY_PATH));
  await set(msgRef, {
    id: msgRef.key,
    title: String(title || "").trim(),
    body: String(body || "").trim(),
    sender: sanitizePublicProfile(senderProfile),
    priorityRank: rank, // 3=Registrar, 2=HOD, 1=Staff
    targetScope, // "all" | "department" | "staff_only"
    targetDept: String(targetDept || senderProfile.department || "").trim(),
    readBy: {},
    createdAt: serverTimestamp()
  });

  return { ok: true, id: msgRef.key };
}

/**
 * Mark a priority broadcast as read by the current user (so it unpins for them).
 */
export async function markPriorityRead(messageId, myRegNo) {
  const reg = String(myRegNo || "").trim().toUpperCase();
  if (!reg) return;
  await update(ref(rtdb, `${PRIORITY_PATH}/${messageId}/readBy`), { [reg]: true });
}

/**
 * Subscribe to priority messages sorted by: unread first -> priorityRank desc -> newest first.
 */
export function subscribePriorityMessages(myProfile, callback) {
  const myReg = String(myProfile.regNo || "").trim().toUpperCase();
  const myDept = String(myProfile.department || "").trim().toLowerCase();

  return onValue(ref(rtdb, PRIORITY_PATH), (snap) => {
    const val = snap.val() || {};
    const list = Object.values(val)
      .filter((m) => {
        if (m.targetScope === "all") return true;
        if (m.targetScope === "staff_only") return ["staff", "hod", "registrar", "admin"].includes(myProfile.role);
        return String(m.targetDept || "").trim().toLowerCase() === myDept;
      })
      .map((m) => ({ ...m, isRead: Boolean(m.readBy?.[myReg]) }))
      .sort((a, b) => {
        if (a.isRead !== b.isRead) return a.isRead ? 1 : -1;
        if (a.priorityRank !== b.priorityRank) return b.priorityRank - a.priorityRank;
        return (b.createdAt || 0) - (a.createdAt || 0);
      });
    callback(list);
  });
}

/**
 * Submit a formal complaint to Staff / HOD / Registrar.
 */
export async function raiseComplaint(senderProfile, { toRole, category, subject, details, attachmentUrl = "" }) {
  const subj = String(subject || "").trim();
  const desc = String(details || "").trim();
  if (!subj || !desc) throw new Error("Subject and complaint details are required.");

  const compRef = push(ref(rtdb, COMPLAINTS_PATH));
  await set(compRef, {
    id: compRef.key,
    from: sanitizePublicProfile(senderProfile),
    toRole: String(toRole || "staff"),
    category: String(category || "Custom"),
    subject: subj,
    details: desc,
    attachmentUrl: String(attachmentUrl || "").trim(),
    status: "open",
    createdAt: serverTimestamp()
  });

  return compRef.key;
}
