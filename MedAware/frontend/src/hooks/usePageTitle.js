import { useEffect } from "react";

export function usePageTitle(title) {
  useEffect(() => {
    document.title = title
      ? `${title} — MedAware`
      : "MedAware — AI-Powered Medication Management & Side Effect Monitoring";
  }, [title]);
}
