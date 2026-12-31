import { ref, push, set, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";
import { rtdb } from "./firebase-config.js";

export function levenshteinDistance(a = "", b = "") {
  const s = String(a).trim().toLowerCase();
  const t = String(b).trim().toLowerCase();
  const dp = Array.from({ length: s.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= t.length; j++) dp[0][j] = j;

  for (let i = 1; i <= s.length; i++) {
    for (let j = 1; j <= t.length; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[s.length][t.length];
}

export function evaluateNameEdit(oldName, newName) {
  const diff = levenshteinDistance(oldName, newName);
  if (diff === 0) return { allowed: false, needsHod: false, diff };
  if (diff <= 2) return { allowed: true, needsHod: false, diff };
  return { allowed: false, needsHod: true, diff };
}

export async function submitGovernanceRequest(type, actor, payload) {
  const reqRef = push(ref(rtdb, "governance/requests"));
  await set(reqRef, {
    type, // "cr_edit" | "name_correction" | "shop_review" | "job_approval"
    actorRegNo: actor.regNo,
    actorRole: actor.role,
    department: actor.department || "",
    status: "pending_staff",
    payload,
    createdAt: serverTimestamp()
  });
  return reqRef.key;
}

export function requestRegistrarToAdmin(profile) {
  if (profile.role !== "registrar") {
    throw new Error("Only Registrar can elevate to Admin.");
  }
  // Store UI/session elevation flag; pair with RTDB custom/admin rule check on backend
  sessionStorage.setItem("campus_admin_elevated", "true");
}
