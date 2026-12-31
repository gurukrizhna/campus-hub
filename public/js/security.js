const PROFANITY_LIST = [
  // English
  "fuck", "shit", "bitch", "asshole", "bastard", "idiot",
  // Thanglish / Tamil transliteration (extend as needed)
  "oombu", "punda", "thevidiya", "baadu", "myiru", "koothi",
  // Tamil script
  "ஓம்பு", "புண்ட", "தேவடியா", "மயிர்", "கூதி"
];

function normalizeForCheck(text) {
  return String(text || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/[@$!]/g, "")
    .replace(/[^a-z\u0B80-\u0BFF\s]/g, " ");
}

export function findProfanity(text) {
  const cleaned = normalizeForCheck(text);
  const hits = [];
  for (const word of PROFANITY_LIST) {
    const normWord = normalizeForCheck(word).trim();
    if (normWord && cleaned.includes(normWord)) {
      hits.push(word);
    }
  }
  return [...new Set(hits)];
}

export function isSafeHttpsUrl(url) {
  try {
    const parsed = new URL(String(url || "").trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function escapeText(value) {
  const div = document.createElement("div");
  div.textContent = String(value ?? "");
  return div.textContent;
}