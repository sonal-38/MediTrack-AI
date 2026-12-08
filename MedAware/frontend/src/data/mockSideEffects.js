// Fictional demonstration side-effect mapping inspired by SIDER concepts.
// Used ONLY for frontend demonstration. Real SIDER integration belongs in Flask backend.

export const DEMO_BRAND_TO_GENERIC = {
  glucophage: "metformin",
  "metformin hydrochloride": "metformin",
  metformin: "metformin",
  zestril: "lisinopril",
  prinivil: "lisinopril",
  lisinopril: "lisinopril",
  lipitor: "atorvastatin",
  "atorvastatin calcium": "atorvastatin",
  atorvastatin: "atorvastatin",
  prilosec: "omeprazole",
  "omeprazole magnesium": "omeprazole",
  omeprazole: "omeprazole",
  zyrtec: "cetirizine",
  "cetirizine hydrochloride": "cetirizine",
  cetirizine: "cetirizine",
  protonix: "pantoprazole",
  "pantoprazole sodium": "pantoprazole",
  pantoprazole: "pantoprazole",
  crestor: "rosuvastatin",
  "rosuvastatin calcium": "rosuvastatin",
  rosuvastatin: "rosuvastatin",
  amoxil: "amoxicillin",
  "amoxicillin trihydrate": "amoxicillin",
  amoxicillin: "amoxicillin",
  "vitamin d3": "cholecalciferol",
  cholecalciferol: "cholecalciferol",
  "vitamin b12": "cyanocobalamin",
  cyanocobalamin: "cyanocobalamin",
};

export const DEMO_SIDER_DATASET = {
  metformin: {
    canonicalGeneric: "Metformin",
    sideEffects: ["nausea", "vomiting", "abdominal_pain", "diarrhea", "fatigue", "headache"],
  },
  lisinopril: {
    canonicalGeneric: "Lisinopril",
    sideEffects: ["dizziness", "headache", "fatigue", "nausea", "rash"],
  },
  atorvastatin: {
    canonicalGeneric: "Atorvastatin",
    sideEffects: ["fatigue", "abdominal_pain", "nausea", "headache", "diarrhea"],
  },
  omeprazole: {
    canonicalGeneric: "Omeprazole",
    sideEffects: ["headache", "abdominal_pain", "nausea", "diarrhea", "dizziness"],
  },
  cetirizine: {
    canonicalGeneric: "Cetirizine",
    sideEffects: ["fatigue", "dizziness", "headache", "nausea"],
  },
  pantoprazole: {
    canonicalGeneric: "Pantoprazole",
    sideEffects: ["headache", "diarrhea", "abdominal_pain", "nausea", "dizziness"],
  },
  rosuvastatin: {
    canonicalGeneric: "Rosuvastatin",
    sideEffects: ["headache", "fatigue", "nausea", "abdominal_pain", "dizziness"],
  },
  amoxicillin: {
    canonicalGeneric: "Amoxicillin",
    sideEffects: ["nausea", "vomiting", "diarrhea", "rash", "abdominal_pain"],
  },
  cholecalciferol: {
    canonicalGeneric: "Cholecalciferol (Vitamin D3)",
    sideEffects: ["nausea", "abdominal_pain"],
  },
  cyanocobalamin: {
    canonicalGeneric: "Cyanocobalamin (Vitamin B12)",
    sideEffects: ["headache", "nausea", "diarrhea"],
  },
};
