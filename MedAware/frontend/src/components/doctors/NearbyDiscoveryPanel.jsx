import React, { useState } from "react";
import toast from "react-hot-toast";
import {
  Building2,
  Compass,
  ExternalLink,
  Hospital,
  MapPin,
  ShieldAlert,
  X,
} from "lucide-react";
import { DOCTOR_SPECIALIZATIONS } from "../../data/mockDoctors";
import { buildGoogleMapsSearchUrl } from "../../services/doctorService";
import { Badge, Button, Card, Input } from "../ui";

export function NearbyDiscoveryPanel({
  isOpen,
  onClose,
  initialSpecialization = "General Physician",
}) {
  const [city, setCity] = useState("Mumbai");
  const [locality, setLocality] = useState("Chembur");
  const [specialization, setSpecialization] = useState(
    initialSpecialization !== "all" ? initialSpecialization : "General Physician"
  );
  const [geoCoords, setGeoCoords] = useState(null);
  const [geoStatus, setGeoStatus] = useState("");
  const [isLocating, setIsLocating] = useState(false);

  if (!isOpen) return null;

  const handleRequestCurrentLocation = () => {
    if (!("geolocation" in navigator)) {
      setGeoStatus(
        "Geolocation is not supported by your browser. Please enter your city and locality manually."
      );
      return;
    }

    setIsLocating(true);
    setGeoStatus("");

    // One-time explicit lookup only; never continuously tracked or stored in localStorage.
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGeoCoords({
          lat: Number(position.coords.latitude.toFixed(4)),
          lng: Number(position.coords.longitude.toFixed(4)),
        });
        setGeoStatus(
          "Current location permission granted for this search session. Click any Google Maps action below."
        );
        setIsLocating(false);
        toast.success("Location ready for external Google Maps search.");
      },
      (err) => {
        setGeoCoords(null);
        setIsLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoStatus(
            "Location permission was denied. No problem — enter your city and locality manually below."
          );
        } else {
          setGeoStatus(
            "Could not detect your location right now. Please enter your city and locality manually."
          );
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 0 }
    );
  };

  const hasManualLocation = Boolean(city.trim() || locality.trim());
  const previewQueryText = hasManualLocation
    ? `${specialization} near ${[locality.trim(), city.trim()].filter(Boolean).join(", ")}`
    : `${specialization} near current location`;

  const generalMapsUrl = buildGoogleMapsSearchUrl({
    specialization,
    locality,
    city,
    coords: hasManualLocation ? null : geoCoords,
  });

  const clinicsMapsUrl = buildGoogleMapsSearchUrl({
    specialization,
    locality,
    city,
    facilityType: "clinic",
    coords: hasManualLocation ? null : geoCoords,
  });

  const hospitalsMapsUrl = buildGoogleMapsSearchUrl({
    specialization,
    locality,
    city,
    facilityType: "hospital",
    coords: hasManualLocation ? null : geoCoords,
  });

  return (
    <Card className="border-teal-200 bg-teal-50/30 p-5 sm:p-6 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0D9488] text-white">
            <Compass className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[#0F172A]">
                Nearby Doctor &amp; Clinic Discovery (External Google Maps)
              </h3>
              <Badge variant="info">Real External Search</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Search real nearby clinics and hospitals on Google Maps. Fictional in-app demo profiles above are separate from external Google Maps results.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close nearby discovery panel"
          className="rounded-lg p-1.5 text-[#64748B] hover:bg-white hover:text-[#0F172A]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Input
          label="City"
          placeholder="e.g., Mumbai"
          value={city}
          onChange={(e) => setCity(e.target.value)}
        />
        <Input
          label="Locality / Area"
          placeholder="e.g., Chembur"
          value={locality}
          onChange={(e) => setLocality(e.target.value)}
        />
        <div>
          <label
            htmlFor="nearby-spec-select"
            className="block text-sm font-medium text-[#0F172A] mb-1.5"
          >
            Specialization
          </label>
          <select
            id="nearby-spec-select"
            value={specialization}
            onChange={(e) => setSpecialization(e.target.value)}
            className="w-full h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] focus:outline-none focus:border-[#0D9488] focus:ring-2 focus:ring-teal-100"
          >
            {DOCTOR_SPECIALIZATIONS.map((spec) => (
              <option key={spec} value={spec}>
                {spec}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5">
        <div className="text-xs text-[#64748B]">
          Search query preview:{" "}
          <strong className="text-[#0F172A]">{previewQueryText}</strong>
        </div>

        <Button
          variant="outline"
          size="sm"
          isLoading={isLocating}
          leftIcon={<MapPin className="h-3.5 w-3.5 text-[#0D9488]" />}
          onClick={handleRequestCurrentLocation}
        >
          Use Current Location (Optional)
        </Button>
      </div>

      {geoStatus && (
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-[#64748B]">
          {geoStatus}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <a href={clinicsMapsUrl} target="_blank" rel="noopener noreferrer">
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Building2 className="h-4 w-4" />}
            rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
          >
            Search Nearby Clinics
          </Button>
        </a>
        <a href={hospitalsMapsUrl} target="_blank" rel="noopener noreferrer">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Hospital className="h-4 w-4 text-[#0D9488]" />}
            rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
          >
            Search Nearby Hospitals
          </Button>
        </a>
        <a href={generalMapsUrl} target="_blank" rel="noopener noreferrer">
          <Button
            variant="subtle"
            size="sm"
            rightIcon={<ExternalLink className="h-3.5 w-3.5" />}
          >
            Open in Google Maps
          </Button>
        </a>
      </div>

      <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3 flex items-start gap-2.5 text-xs text-[#64748B]">
        <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
        <span>
          MedAware does not track your location continuously, store GPS coordinates, or fabricate clinic distances. External results open directly in Google Maps.
        </span>
      </div>
    </Card>
  );
}
