export const ROLE_LEVEL = {
  student: 1,
  cr: 2,
  staff: 3,
  hod: 4,
  registrar: 5,
  admin: 6,
  company: 1
};

export const ROLE_TABS = {
  student: ["home", "message", "shop", "job", "account"],
  cr: ["home", "message", "shop", "job", "account"],
  staff: ["home", "message", "shop", "job", "account"],
  hod: ["home", "message", "shop", "job", "account"],
  registrar: ["home", "message", "shop", "job", "account"],
  admin: ["home", "message", "shop", "job", "account"],
  company: ["job", "account"] // Strictly job + account only
};

const BLOCKED_WORDS = [
  "fuck", "shit", "bitch", "asshole", "bastard", "dick",
  "punda", "oombu", "otha", "thevidiya", "koothi", "sunni",
  "pundai", "baadu", "myiru", "okala", "loosu", "mental"
];

export function canAccessTab(role, tab) {
  const allowed = ROLE_TABS[String(role || "").toLowerCase()] || [];
  return allowed.includes(tab);
}

export function sanitizePublicProfile(record = {}) {
  // Strictly strip phone/mobile and internal auth fields
  return {
    regNo: String(record.regNo || ""),
    name: String(record.name || ""),
    department: String(record.department || ""),
    year: String(record.year || ""),
    role: String(record.role || "student"),
    publicProfile: String(record.publicProfile || "FALSE").toUpperCase() === "TRUE"
  };
}

export function findVulgarWords(text = "") {
  const normalized = String(text).toLowerCase();
  const hits = [];
  for (const word of BLOCKED_WORDS) {
    if (normalized.includes(word)) hits.push(word);
  }
  return [...new Set(hits)];
}

export function canSendChatRequest(sender, target, state = {}) {
  const sameDept =
    String(sender.department || "").trim().toLowerCase() ===
    String(target.department || "").trim().toLowerCase();

  const rejectedAt = state.rejectedAt?.[target.regNo];
  if (rejectedAt) {
    const thirtyDaysMs = 30 * 24 * 60 * 60 * 1000;
    if (Date.now() - Number(rejectedAt) < thirtyDaysMs) {
      return { ok: false, reason: "Request rejected earlier. 30-day cooldown active." };
    }
  }

  if (!sameDept) {
    const today = new Date().toISOString().slice(0, 10);
    const count = Number(state.otherDeptCount?.[today] || 0);
    if (count >= 10) {
      return { ok: false, reason: "Daily limit reached (10/day for other departments)." };
    }
  }

  return { ok: true };
}
