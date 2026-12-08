import { addDaysIso, getDayCodeFromIso, getTodayIsoInTimezone } from "../utils/dateUtils";

// Fictional demonstration data for MedAware frontend preview.
// In later phases, this module will be replaced by Flask + Supabase API responses.

export const DEMO_USER = {
  id: "usr_demo_alex",
  fullName: "Alex Morgan",
  firstName: "Alex",
  email: "alex.morgan@medaware.demo",
  phone: "+91 98765 43210",
  avatarInitials: "AM",
  planLabel: "Personal Care (Demo)",
};

export const MEDICINE_FORMS = [
  "Tablet",
  "Capsule",
  "Softgel",
  "Syrup",
  "Inhaler",
  "Drops",
  "Injection",
  "Topical",
  "Other",
];

export const DAYS_OF_WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const SKIP_REASONS = [
  "Forgot",
  "Medicine unavailable",
  "Experiencing discomfort",
  "Doctor advised",
  "Other",
];

export const LEAD_TIME_OPTIONS = [
  { value: 0, label: "At the scheduled time" },
  { value: 5, label: "5 minutes before" },
  { value: 10, label: "10 minutes before" },
  { value: 15, label: "15 minutes before" },
  { value: 30, label: "30 minutes before" },
];

export const TIMEZONE_OPTIONS = [
  { value: "Asia/Kolkata", label: "Asia/Kolkata (IST, UTC+05:30)" },
  { value: "America/New_York", label: "America/New_York (ET)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PT)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (SGT)" },
  { value: "UTC", label: "UTC" },
];

export const DEFAULT_REMINDER_PREFERENCES = {
  websiteReminders: true,
  whatsappReminders: false,
  phoneNumber: "+91 98765 43210",
  whatsappConsent: false,
  defaultLeadTimeMinutes: 10,
  timezone: "Asia/Kolkata",
  gracePeriodMinutes: 60,
};

export const INITIAL_MEDICINES = [
  {
    id: "med-1",
    name: "Metformin",
    genericName: "Metformin hydrochloride",
    strength: "500 mg",
    form: "Tablet",
    prescribedDosage: "1 tablet twice daily",
    prescribedBy: "Dr. Elena Vance (Demo)",
    purpose: "Glycemic management",
    startDate: "2026-09-14",
    endDate: "",
    instructions: "Take after breakfast and dinner with a glass of water.",
    dateAdded: "2026-09-14",
    status: "Active",
    isScheduled: true,
    source: "Manual Entry",
  },
  {
    id: "med-2",
    name: "Lisinopril",
    genericName: "Lisinopril",
    strength: "10 mg",
    form: "Tablet",
    prescribedDosage: "1 tablet once daily",
    prescribedBy: "Dr. Elena Vance (Demo)",
    purpose: "Blood pressure support",
    startDate: "2026-09-14",
    endDate: "",
    instructions: "Take every morning at roughly the same time.",
    dateAdded: "2026-09-14",
    status: "Active",
    isScheduled: true,
    source: "Manual Entry",
  },
  {
    id: "med-3",
    name: "Vitamin D3",
    genericName: "Cholecalciferol",
    strength: "1000 IU",
    form: "Softgel",
    prescribedDosage: "1 softgel once daily",
    prescribedBy: "Self-added Supplement",
    purpose: "Vitamin D supplementation",
    startDate: "2026-10-01",
    endDate: "",
    instructions: "Take with a meal containing healthy fats.",
    dateAdded: "2026-10-01",
    status: "Active",
    isScheduled: true,
    source: "Manual Entry",
  },
  {
    id: "med-4",
    name: "Atorvastatin",
    genericName: "Atorvastatin calcium",
    strength: "20 mg",
    form: "Tablet",
    prescribedDosage: "1 tablet at bedtime",
    prescribedBy: "Dr. Marcus Reed (Demo)",
    purpose: "Cholesterol management",
    startDate: "2026-10-10",
    endDate: "",
    instructions: "Take in the evening before sleep.",
    dateAdded: "2026-10-10",
    status: "Active",
    isScheduled: true,
    source: "Uploaded Document",
  },
  {
    id: "med-5",
    name: "Omeprazole",
    genericName: "Omeprazole magnesium",
    strength: "20 mg",
    form: "Capsule",
    prescribedDosage: "1 capsule before breakfast",
    prescribedBy: "Dr. Elena Vance (Demo)",
    purpose: "Gastric acid comfort",
    startDate: "2026-11-02",
    endDate: "",
    instructions: "Swallow whole 30 minutes prior to first meal.",
    dateAdded: "2026-11-02",
    status: "Active",
    isScheduled: true,
    source: "Manual Entry",
  },
  {
    id: "med-6",
    name: "Cetirizine",
    genericName: "Cetirizine hydrochloride",
    strength: "10 mg",
    form: "Tablet",
    prescribedDosage: "As needed for seasonal symptoms",
    prescribedBy: "Dr. Elena Vance (Demo)",
    purpose: "Seasonal allergy relief",
    startDate: "2026-11-20",
    endDate: "",
    instructions: "Added from clinic visit summary. Confirm schedule before reminders.",
    dateAdded: "2026-11-20",
    status: "Active",
    isScheduled: false,
    source: "Uploaded Document",
  },
  {
    id: "med-7",
    name: "Amoxicillin",
    genericName: "Amoxicillin trihydrate",
    strength: "500 mg",
    form: "Capsule",
    prescribedDosage: "Completed 7-day course",
    prescribedBy: "Dr. Marcus Reed (Demo)",
    purpose: "Completed short-term antibiotic course",
    startDate: "2026-10-15",
    endDate: "2026-10-22",
    instructions: "Course completed on Oct 22, 2026.",
    dateAdded: "2026-10-15",
    status: "Completed",
    isScheduled: false,
    source: "Uploaded Document",
  },
];

export function buildInitialSchedules() {
  const today = getTodayIsoInTimezone("Asia/Kolkata");
  const startPast = addDaysIso(today, -14);
  const nextWeekStart = addDaysIso(today, 2);

  return [
    {
      id: "sch-1",
      medicineId: "med-5",
      medicineName: "Omeprazole",
      strength: "20 mg",
      form: "Capsule",
      timings: [
        {
          id: "t-ome-1",
          time24: "07:30",
          timeLabel: "07:30 AM",
          dosage: "1 capsule",
          foodInstruction: "Before food",
        },
      ],
      dayPreset: "everyday",
      days: [...DAYS_OF_WEEK],
      startDate: startPast,
      endDate: "",
      durationDays: "",
      notes: "Take 30 minutes prior to breakfast.",
      reminderChannels: "website",
      leadTimeMinutes: 10,
      whatsappConsent: false,
      status: "active",
      createdAt: startPast,
    },
    {
      id: "sch-2",
      medicineId: "med-2",
      medicineName: "Lisinopril",
      strength: "10 mg",
      form: "Tablet",
      timings: [
        {
          id: "t-lis-1",
          time24: "08:00",
          timeLabel: "08:00 AM",
          dosage: "1 tablet",
          foodInstruction: "Anytime",
        },
      ],
      dayPreset: "everyday",
      days: [...DAYS_OF_WEEK],
      startDate: startPast,
      endDate: "",
      durationDays: "",
      notes: "Take with a full glass of water.",
      reminderChannels: "website",
      leadTimeMinutes: 15,
      whatsappConsent: false,
      status: "active",
      createdAt: startPast,
    },
    {
      id: "sch-3",
      medicineId: "med-1",
      medicineName: "Metformin",
      strength: "500 mg",
      form: "Tablet",
      timings: [
        {
          id: "t-met-1",
          time24: "08:30",
          timeLabel: "08:30 AM",
          dosage: "1 tablet",
          foodInstruction: "After food",
        },
        {
          id: "t-met-2",
          time24: "20:00",
          timeLabel: "08:00 PM",
          dosage: "1 tablet",
          foodInstruction: "After food",
        },
      ],
      dayPreset: "everyday",
      days: [...DAYS_OF_WEEK],
      startDate: startPast,
      endDate: "",
      durationDays: "",
      notes: "Take immediately after breakfast and dinner.",
      reminderChannels: "both",
      leadTimeMinutes: 10,
      whatsappConsent: true,
      status: "active",
      createdAt: startPast,
    },
    {
      id: "sch-4",
      medicineId: "med-3",
      medicineName: "Vitamin D3",
      strength: "1000 IU",
      form: "Softgel",
      timings: [
        {
          id: "t-vit-1",
          time24: "13:30",
          timeLabel: "01:30 PM",
          dosage: "1 softgel",
          foodInstruction: "With food",
        },
      ],
      dayPreset: "everyday",
      days: [...DAYS_OF_WEEK],
      startDate: startPast,
      endDate: "",
      durationDays: "",
      notes: "Take with lunch.",
      reminderChannels: "website",
      leadTimeMinutes: 10,
      whatsappConsent: false,
      status: "active",
      createdAt: startPast,
    },
    {
      id: "sch-5",
      medicineId: "med-4",
      medicineName: "Atorvastatin",
      strength: "20 mg",
      form: "Tablet",
      timings: [
        {
          id: "t-ato-1",
          time24: "21:45",
          timeLabel: "09:45 PM",
          dosage: "1 tablet",
          foodInstruction: "Anytime",
        },
      ],
      dayPreset: "everyday",
      days: [...DAYS_OF_WEEK],
      startDate: startPast,
      endDate: "",
      durationDays: "",
      notes: "Nighttime dose before sleep.",
      reminderChannels: "website",
      leadTimeMinutes: 15,
      whatsappConsent: false,
      status: "active",
      createdAt: startPast,
    },
    {
      id: "sch-6",
      medicineId: "med-7",
      medicineName: "Amoxicillin",
      strength: "500 mg",
      form: "Capsule",
      timings: [
        {
          id: "t-amo-1",
          time24: "09:00",
          timeLabel: "09:00 AM",
          dosage: "1 capsule",
          foodInstruction: "After food",
        },
      ],
      dayPreset: "everyday",
      days: [...DAYS_OF_WEEK],
      startDate: addDaysIso(today, -20),
      endDate: addDaysIso(today, -13),
      durationDays: "7",
      notes: "Completed 7-day course.",
      reminderChannels: "none",
      leadTimeMinutes: 0,
      whatsappConsent: false,
      status: "completed",
      createdAt: addDaysIso(today, -20),
    },
    {
      id: "sch-7",
      medicineId: "med-6",
      medicineName: "Cetirizine",
      strength: "10 mg",
      form: "Tablet",
      timings: [
        {
          id: "t-cet-1",
          time24: "22:00",
          timeLabel: "10:00 PM",
          dosage: "1 tablet",
          foodInstruction: "Anytime",
        },
      ],
      dayPreset: "weekdays",
      days: ["Mon", "Tue", "Wed", "Thu", "Fri"],
      startDate: nextWeekStart,
      endDate: addDaysIso(today, 16),
      durationDays: "14",
      notes: "Upcoming seasonal start.",
      reminderChannels: "website",
      leadTimeMinutes: 10,
      whatsappConsent: false,
      status: "upcoming",
      createdAt: today,
    },
  ];
}

export function buildInitialDoseLogs(schedules) {
  const today = getTodayIsoInTimezone("Asia/Kolkata");
  const doses = [];

  // Generate realistic records from -6 days to +7 days for active/upcoming schedules
  for (let offset = -6; offset <= 7; offset += 1) {
    const dateIso = addDaysIso(today, offset);
    const dayCode = getDayCodeFromIso(dateIso);

    schedules.forEach((sch) => {
      if (sch.status === "completed" || sch.status === "paused") return;
      if (dateIso < sch.startDate) return;
      if (sch.endDate && dateIso > sch.endDate) return;
      if (!sch.days.includes(dayCode)) return;

      sch.timings.forEach((t, tIdx) => {
        const id = `dose-${sch.id}-${dateIso}-${t.id}`;
        let status = "upcoming";
        let actualTakenDate = null;
        let actualTakenTime = null;
        let skipReason = null;
        let statusNotes = "";

        if (offset < 0) {
          // Past demonstration outcomes (realistic mix of taken, 1 skipped, 1 missed)
          if (offset === -2 && sch.medicineId === "med-4") {
            status = "missed";
            statusNotes = "No confirmation logged within grace period.";
          } else if (offset === -4 && sch.medicineId === "med-3") {
            status = "skipped";
            skipReason = "Medicine unavailable";
            statusNotes = "Ran out before midday meal; refilled later.";
          } else if (offset === -1 && sch.medicineId === "med-1" && tIdx === 1) {
            status = "skipped";
            skipReason = "Experiencing discomfort";
            statusNotes = "Logged mild stomach fullness for doctor discussion.";
          } else {
            status = "taken";
            actualTakenDate = dateIso;
            actualTakenTime = t.timeLabel;
          }
        } else if (offset === 0) {
          // Today: Morning doses already taken; afternoon/evening/night remain interactive
          if (t.time24 < "12:00") {
            status = "taken";
            actualTakenDate = today;
            actualTakenTime = t.timeLabel;
          } else {
            status = "upcoming";
          }
        } else {
          status = "upcoming";
        }

        doses.push({
          id,
          scheduleId: sch.id,
          timingId: t.id,
          medicineId: sch.medicineId,
          medicineName: sch.medicineName,
          strength: sch.strength,
          form: sch.form,
          scheduledDate: dateIso,
          scheduledTime24: t.time24,
          scheduledTime: t.timeLabel,
          prescribedDosage: t.dosage,
          foodInstruction: t.foodInstruction,
          notes: sch.notes || "",
          status,
          actualTakenDate,
          actualTakenTime,
          skipReason,
          statusNotes,
        });
      });
    });
  }

  return doses;
}

// Fictional demonstration OCR extraction output.
// Deliberately avoids inferring dosage, frequency, timing, or confidence scores.
export const DEMO_OCR_EXTRACTED_MEDICINES = [
  {
    tempId: "ocr-1",
    name: "Pantoprazole",
    genericName: "Pantoprazole sodium",
    strength: "40 mg",
    quantity: "30 tablets",
    form: "Tablet",
    reviewRequired: false,
    decision: "pending",
  },
  {
    tempId: "ocr-2",
    name: "Rosuvastatin",
    genericName: "Rosuvastatin calcium",
    strength: "10 mg",
    quantity: "30 tablets",
    form: "Tablet",
    reviewRequired: false,
    decision: "pending",
  },
  {
    tempId: "ocr-3",
    name: "Guaifenesin Syrup",
    genericName: "",
    strength: "",
    quantity: "100 ml bottle",
    form: "Syrup",
    reviewRequired: true,
    decision: "pending",
  },
  {
    tempId: "ocr-4",
    name: "Vitamin B12",
    genericName: "Cyanocobalamin",
    strength: "500 mcg",
    quantity: "60 capsules",
    form: "Capsule",
    reviewRequired: false,
    decision: "pending",
  },
];

export const INITIAL_SYMPTOM_REPORTS = [
  {
    id: "sym-1",
    symptom: "Mild stomach fullness after morning meal",
    date: "Today, 09:30 AM",
    severity: "Mild",
    possibleAssociation: "Possible medication association: Metformin 500 mg",
    guidance: "Consider logging timing with food and consult a healthcare professional if discomfort continues.",
  },
  {
    id: "sym-2",
    symptom: "Brief lightheadedness when standing up",
    date: "Yesterday, 10:15 AM",
    severity: "Moderate",
    possibleAssociation: "Possible medication association: Lisinopril 10 mg",
    guidance: "Rise slowly from seated positions and consult a healthcare professional to review your readings.",
  },
  {
    id: "sym-3",
    symptom: "Mild muscle fatigue in calves",
    date: "Dec 5, 07:45 PM",
    severity: "Mild",
    possibleAssociation: "Possible medication association: Atorvastatin 20 mg",
    guidance: "Keep a note of frequency and consult a healthcare professional at your next check-in.",
  },
];

export const INITIAL_NOTIFICATIONS = [
  {
    id: "notif-1",
    category: "upcoming",
    title: "Upcoming Dose: Vitamin D3 (1000 IU)",
    description: "Scheduled for 01:30 PM with your midday meal (Simulated).",
    time: "Upcoming",
    unread: true,
  },
  {
    id: "notif-2",
    category: "overdue",
    title: "Past Dose Check-in: Atorvastatin (20 mg)",
    description: "Unconfirmed dose from 2 days ago was marked as missed.",
    time: "2 days ago",
    unread: true,
  },
  {
    id: "notif-3",
    category: "schedule",
    title: "Schedule Active: Metformin (500 mg)",
    description: "Twice daily routine configured for 08:30 AM and 08:00 PM.",
    time: "Active",
    unread: false,
  },
];
