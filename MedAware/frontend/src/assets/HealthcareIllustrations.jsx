import React from "react";

export function BrandLogo({ className = "h-9 w-9" }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="#0D9488" />
      <rect
        x="4"
        y="4"
        width="32"
        height="32"
        rx="8"
        stroke="#5EEAD4"
        strokeOpacity="0.28"
        strokeWidth="1"
      />
      <path
        d="M17.5 11.5C17.5 10.6716 18.1716 10 19 10H21C21.8284 10 22.5 10.6716 22.5 11.5V17.5H28.5C29.3284 17.5 30 18.1716 30 19V21C30 21.8284 29.3284 22.5 28.5 22.5H22.5V28.5C22.5 29.3284 21.8284 30 21 30H19C18.1716 30 17.5 29.3284 17.5 28.5V22.5H11.5C10.6716 22.5 10 21.8284 10 21V19C10 18.1716 10.6716 17.5 11.5 17.5H17.5V11.5Z"
        fill="#FFFFFF"
      />
      <circle cx="29.5" cy="10.5" r="3" fill="#10B981" stroke="#FFFFFF" strokeWidth="1.5" />
    </svg>
  );
}

export function HealthcareTrustIllustration({ className = "w-full h-auto" }) {
  return (
    <svg
      viewBox="0 0 440 320"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Illustration of structured medication care and health privacy"
    >
      <rect x="20" y="20" width="400" height="280" rx="24" fill="#F0FDFA" />
      <circle cx="360" cy="76" r="46" fill="#CCFBF1" fillOpacity="0.6" />
      <circle cx="88" cy="246" r="38" fill="#D1FAE5" fillOpacity="0.65" />

      {/* Main medical shield card */}
      <rect
        x="72"
        y="56"
        width="296"
        height="208"
        rx="20"
        fill="#FFFFFF"
        stroke="#E2E8F0"
        strokeWidth="1.5"
      />

      {/* Top bar */}
      <rect x="96" y="80" width="128" height="12" rx="6" fill="#E2E8F0" />
      <rect x="96" y="102" width="84" height="8" rx="4" fill="#CBD5E1" />

      {/* Shield badge */}
      <path
        d="M316 76L340 86V106C340 122 329.5 135.8 316 140C302.5 135.8 292 122 292 106V86L316 76Z"
        fill="#CCFBF1"
        stroke="#0D9488"
        strokeWidth="2"
      />
      <path
        d="M308 107L313.5 112.5L325 101"
        stroke="#0D9488"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Row 1 */}
      <rect x="96" y="136" width="248" height="44" rx="12" fill="#F8FAFC" stroke="#E2E8F0" />
      <circle cx="122" cy="158" r="12" fill="#CCFBF1" />
      <path
        d="M117 158H127M122 153V163"
        stroke="#0D9488"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <rect x="146" y="149" width="104" height="8" rx="4" fill="#0F172A" fillOpacity="0.82" />
      <rect x="146" y="163" width="68" height="6" rx="3" fill="#64748B" fillOpacity="0.55" />
      <rect x="280" y="148" width="48" height="20" rx="10" fill="#D1FAE5" />
      <rect x="292" y="155" width="24" height="6" rx="3" fill="#059669" />

      {/* Row 2 */}
      <rect x="96" y="192" width="248" height="44" rx="12" fill="#F8FAFC" stroke="#E2E8F0" />
      <circle cx="122" cy="214" r="12" fill="#E0F2FE" />
      <path
        d="M117 214L120.5 217.5L127.5 210.5"
        stroke="#0284C7"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="146" y="205" width="118" height="8" rx="4" fill="#0F172A" fillOpacity="0.82" />
      <rect x="146" y="219" width="84" height="6" rx="3" fill="#64748B" fillOpacity="0.55" />
      <rect x="280" y="204" width="48" height="20" rx="10" fill="#FEF3C7" />
      <rect x="292" y="211" width="24" height="6" rx="3" fill="#D97706" />
    </svg>
  );
}

export function AuthMedicalIllustration({ className = "w-full max-w-md h-auto" }) {
  return (
    <svg
      viewBox="0 0 400 300"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Medication timeline and symptom insight preview"
    >
      <rect x="24" y="24" width="352" height="252" rx="22" fill="#FFFFFF" fillOpacity="0.12" stroke="#FFFFFF" strokeOpacity="0.22" />
      <rect x="44" y="48" width="312" height="72" rx="14" fill="#FFFFFF" />
      <circle cx="78" cy="84" r="18" fill="#CCFBF1" />
      <path d="M78 75V93M69 84H87" stroke="#0D9488" strokeWidth="2.5" strokeLinecap="round" />
      <rect x="108" y="70" width="132" height="10" rx="5" fill="#0F172A" />
      <rect x="108" y="88" width="94" height="7" rx="3.5" fill="#64748B" fillOpacity="0.6" />
      <rect x="276" y="72" width="60" height="24" rx="12" fill="#D1FAE5" />
      <path d="M292 84L297 89L308 78" stroke="#059669" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />

      <rect x="44" y="136" width="148" height="112" rx="14" fill="#FFFFFF" />
      <rect x="62" y="156" width="76" height="8" rx="4" fill="#64748B" fillOpacity="0.55" />
      <rect x="62" y="174" width="54" height="18" rx="6" fill="#0D9488" fillOpacity="0.15" />
      <rect x="62" y="208" width="18" height="22" rx="4" fill="#CCFBF1" />
      <rect x="88" y="198" width="18" height="32" rx="4" fill="#5EEAD4" />
      <rect x="114" y="190" width="18" height="40" rx="4" fill="#0D9488" />
      <rect x="140" y="202" width="18" height="28" rx="4" fill="#10B981" />

      <rect x="208" y="136" width="148" height="112" rx="14" fill="#FFFFFF" />
      <circle cx="236" cy="168" r="14" fill="#FEF3C7" />
      <path d="M236 162V169M236 173.5H236.01" stroke="#D97706" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="260" y="160" width="76" height="8" rx="4" fill="#0F172A" />
      <rect x="260" y="174" width="56" height="6" rx="3" fill="#64748B" fillOpacity="0.55" />
      <rect x="226" y="198" width="112" height="32" rx="8" fill="#F0FDFA" stroke="#99F6E4" />
      <rect x="238" y="211" width="88" height="6" rx="3" fill="#0F766E" fillOpacity="0.7" />
    </svg>
  );
}
