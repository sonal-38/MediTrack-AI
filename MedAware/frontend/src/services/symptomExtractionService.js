/**
 * Mock Gemini-style structured symptom extraction service.
 * Extracts symptoms, severity, onset, and duration from natural language
 * without inventing missing fields, while filtering negated and hypothetical statements.
 */

export const SYMPTOM_DICTIONARY = [
  {
    canonical: "Headache",
    key: "headache",
    patterns: ["headache", "head hurts", "headache", "head pain", "migraine"],
  },
  {
    canonical: "Dizziness",
    key: "dizziness",
    patterns: ["dizziness", "dizzy", "lightheaded", "light-headed", "vertigo"],
  },
  {
    canonical: "Nausea",
    key: "nausea",
    patterns: ["nausea", "nauseous", "queasy", "feel like throwing up"],
  },
  {
    canonical: "Vomiting",
    key: "vomiting",
    patterns: ["vomiting", "vomit", "threw up", "throwing up"],
  },
  {
    canonical: "Fatigue",
    key: "fatigue",
    patterns: ["fatigue", "fatigued", "tired", "exhausted", "weakness"],
  },
  {
    canonical: "Abdominal pain",
    key: "abdominal_pain",
    patterns: [
      "abdominal pain",
      "stomach ache",
      "stomach pain",
      "stomach hurts",
      "belly pain",
      "stomach cramps",
    ],
  },
  {
    canonical: "Diarrhea",
    key: "diarrhea",
    patterns: ["diarrhea", "diarrhoea", "loose stools", "watery stool"],
  },
  {
    canonical: "Rash",
    key: "rash",
    patterns: ["rash", "hives", "skin redness", "itchy skin"],
  },
  {
    canonical: "Fever",
    key: "fever",
    patterns: ["fever", "feverish", "high temperature"],
  },
  {
    canonical: "Chest pain",
    key: "chest_pain",
    patterns: ["chest pain", "chest tightness", "pain in chest", "chest pressure"],
  },
];

const URGENT_PATTERNS = [
  "chest pain",
  "chest tightness",
  "chest pressure",
  "difficulty breathing",
  "shortness of breath",
  "trouble breathing",
  "hard to breathe",
  "severe allergic reaction",
  "anaphylaxis",
  "swelling of face",
  "swollen lips",
  "throat swelling",
];

function isTermNegated(lowerText, matchIndex) {
  const prefix = lowerText.slice(Math.max(0, matchIndex - 28), matchIndex);
  return /(?:^|[\s,;])(?:no|not|without|never|neither|do not have|don't have|doesn't have|didn't have|haven't had|no sign of)\s+(?:a|an|any|the)?\s*$/i.test(
    prefix
  );
}

function isHypotheticalQuestion(lowerText) {
  const hasQuestionCue =
    /\b(?:what if|could|can|would|does|is it possible|suppose|hypothetical|someone has)\b/i.test(
      lowerText
    ) || lowerText.trim().endsWith("?");

  const hasFirstPersonExperience =
    /\b(?:i have|i've|i am|i'm|i feel|i felt|feeling|my head|my stomach|experiencing|started|since yesterday|since this morning|hurts)\b/i.test(
      lowerText
    );

  return hasQuestionCue && !hasFirstPersonExperience;
}

export function extractSeverity(text = "") {
  const lower = text.toLowerCase();
  if (/\b(?:severe|intense|unbearable|very bad|terrible|extreme)\b/i.test(lower)) {
    return "Severe";
  }
  if (/\b(?:moderate|medium|noticeable|quite bad)\b/i.test(lower)) {
    return "Moderate";
  }
  if (/\b(?:mild|slight|a little|minor|light)\b/i.test(lower)) {
    return "Mild";
  }
  return null;
}

export function extractOnset(text = "") {
  const lower = text.toLowerCase();
  const patterns = [
    /\b(since\s+yesterday(?:\s+(?:morning|afternoon|evening|night))?)\b/i,
    /\b(yesterday(?:\s+(?:morning|afternoon|evening|night))?)\b/i,
    /\b(this\s+morning|this\s+afternoon|this\s+evening|tonight|last\s+night)\b/i,
    /\b(today)\b/i,
    /\b(earlier\s+today)\b/i,
    /\b(\d+\s+(?:hour|hours|day|days|week|weeks)\s+ago)\b/i,
    /\b(after\s+(?:taking|my)\s+(?:morning|evening|night)?\s*(?:dose|medicine|medication|tablet|pill))\b/i,
  ];
  for (const regex of patterns) {
    const m = lower.match(regex);
    if (m) {
      return m[1].replace(/^since\s+/i, "").trim();
    }
  }
  return null;
}

export function extractDuration(text = "") {
  const lower = text.toLowerCase();
  const patterns = [
    /\bfor\s+(?:about\s+)?(\d+\s+(?:minute|minutes|hour|hours|day|days|week|weeks))\b/i,
    /\bfor\s+(a\s+few\s+(?:minutes|hours|days))\b/i,
    /\b(lasting\s+(?:about\s+)?\d+\s+(?:minute|minutes|hour|hours|day|days))\b/i,
    /\b(all\s+day|all\s+morning|since\s+yesterday|since\s+this\s+morning)\b/i,
  ];
  for (const regex of patterns) {
    const m = lower.match(regex);
    if (m) return m[1].trim();
  }
  return null;
}

export function detectUrgentWarning(text = "") {
  const lower = String(text || "").toLowerCase();
  if (isHypotheticalQuestion(lower)) return null;

  for (const pattern of URGENT_PATTERNS) {
    const idx = lower.indexOf(pattern);
    if (idx !== -1 && !isTermNegated(lower, idx)) {
      return "You mentioned a potentially serious warning sign (such as chest pain, breathing difficulty, or severe allergic symptoms). Please seek immediate in-person medical evaluation or contact local emergency services right away. Do not wait for medication matching.";
    }
  }
  return null;
}

export function extractStructuredSymptoms(userMessage) {
  const text = String(userMessage || "").trim();
  const lower = text.toLowerCase();

  if (!text || isHypotheticalQuestion(lower)) {
    return {
      symptoms: [],
      follow_up_required: false,
      isHypothetical: isHypotheticalQuestion(lower),
      urgentGuidance: null,
    };
  }

  const severity = extractSeverity(text);
  const onset = extractOnset(text);
  const duration = extractDuration(text);
  const urgentGuidance = detectUrgentWarning(text);

  const extracted = [];
  const seenKeys = new Set();

  SYMPTOM_DICTIONARY.forEach((entry) => {
    for (const pat of entry.patterns) {
      const idx = lower.indexOf(pat);
      if (idx !== -1 && !isTermNegated(lower, idx)) {
        if (!seenKeys.has(entry.key)) {
          seenKeys.add(entry.key);
          extracted.push({
            key: entry.key,
            name: entry.canonical,
            severity: severity || null,
            onset: onset || null,
            duration: duration || null,
          });
        }
        break;
      }
    }
  });

  const followUpRequired = extracted.some(
    (s) => !s.severity || (!s.onset && !s.duration)
  );

  return {
    symptoms: extracted,
    follow_up_required: followUpRequired,
    isHypothetical: false,
    urgentGuidance,
  };
}

export function extractFollowUpDetails(userMessage) {
  const text = String(userMessage || "").trim();
  return {
    severity: extractSeverity(text),
    onset: extractOnset(text),
    duration: extractDuration(text),
  };
}
