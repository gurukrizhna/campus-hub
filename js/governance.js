import {
  collection,
  addDoc,
  doc,
  updateDoc,
  getDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { escapeText } from "./security.js";

// Levenshtein distance for Staff student-name edit rule (<= 2 direct, >= 3 needs HOD)
export function levenshteinDistance(a = "", b = "") {
  const s = String(a).trim().toLowerCase();
  const t = String(b).trim().toLowerCase();
  const m = s.length;
  const n = t.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

export async function writeAuditLog(db, actor, action, targetId, reason = "") {
  return addDoc(collection(db, "audit_logs"), {
    actorUid: actor.uid,
    actorRole: actor.role,
    actorDepartment: actor.department || "",
    action,
    targetId: String(targetId || ""),
    reason: escapeText(reason).slice(0, 300),
    createdAt: serverTimestamp()
  });
}

// CR submits changes -> goes to pending queue for Staff review
export async function crSubmitChangeRequest(db, crUser, targetDocId, proposedChanges) {
  if (crUser.role !== "cr") throw new Error("Only CR mode can queue class edits.");

  // Block Register Number / ID mutations at client level too (also blocked in Firestore Rules)
  const safeChanges = { ...proposedChanges };
  delete safeChanges.regNo;
  delete safeChanges.role;
  delete safeChanges.email;

  const ref = await addDoc(collection(db, "pending_approvals"), {
    type: "cr_edit",
    department: crUser.department || "",
    submittedByUid: crUser.uid,
    submittedByRegNo: crUser.regNo,
    targetDocId,
    proposedChanges: safeChanges,
    status: "pending_staff",
    createdAt: serverTimestamp()
  });

  await writeAuditLog(db, crUser, "cr_queue_change", ref.id);
  return ref;
}

// Staff updates student name: <= 2 chars direct, >= 3 chars queued for HOD
export async function staffUpdateStudentName(db, staffUser, studentDocId, newName) {
  if (!["staff", "hod", "registrar", "admin"].includes(staffUser.role)) {