import React from "react";
import {
  Building2,
  CalendarPlus,
  Eye,
  GraduationCap,
  MapPin,
  Phone,
  Stethoscope,
  Video,
} from "lucide-react";
import { Badge, Button, Card } from "../ui";

const TYPE_ICON = {
  "In-person": Building2,
  Video: Video,
  Phone: Phone,
};

export function DoctorCard({
  doctor,
  viewMode = "grid",
  onViewProfile,
  onRequestConsultation,
}) {
  if (viewMode === "list") {
    return (
      <Card
        hoverable
        padding="p-5"
        className="flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-4 min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 border border-teal-200/80 text-sm font-extrabold text-[#0D9488]">
            {doctor.avatarInitials}
          </div>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[#0F172A]">
                {doctor.name}
              </h3>
              <Badge variant="primary">{doctor.specialization}</Badge>
              <Badge variant="warning">{doctor.demoStatus}</Badge>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-1">
                <GraduationCap className="h-3.5 w-3.5 text-[#0D9488]" />
                {doctor.qualifications}
              </span>
              <span>{doctor.experience} experience</span>
              {doctor.consultationFee && (
                <span className="font-semibold text-[#0F172A]">
                  Fee: {doctor.consultationFee}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#64748B]">
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5 text-[#64748B]" />
                {doctor.clinicName}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-[#64748B]" />
                {doctor.location}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              {doctor.consultationTypes.map((type) => {
                const Icon = TYPE_ICON[type] || Stethoscope;
                return (
                  <Badge key={type} variant="neutral" className="text-[11px]">
                    <Icon className="h-3 w-3" />
                    {type}
                  </Badge>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            leftIcon={<Eye className="h-3.5 w-3.5" />}
            onClick={() => onViewProfile(doctor)}
          >
            View Profile
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<CalendarPlus className="h-3.5 w-3.5" />}
            onClick={() => onRequestConsultation(doctor)}
          >
            Request Consultation
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <Card hoverable padding="p-5" className="flex flex-col justify-between h-full">
      <div className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 border border-teal-200/80 text-sm font-extrabold text-[#0D9488]">
              {doctor.avatarInitials}
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0F172A] truncate">
                {doctor.name}
              </h3>
              <p className="text-xs font-semibold text-[#0D9488] mt-0.5">
                {doctor.specialization}
              </p>
            </div>
          </div>

          <Badge variant="warning" className="shrink-0">
            {doctor.demoStatus}
          </Badge>
        </div>

        <div className="space-y-1.5 text-xs text-[#64748B]">
          <p className="inline-flex items-center gap-1.5 text-[#0F172A] font-medium">
            <GraduationCap className="h-3.5 w-3.5 text-[#0D9488] shrink-0" />
            <span className="truncate">{doctor.qualifications}</span>
          </p>
          <p>{doctor.experience} experience</p>
          <p className="inline-flex items-center gap-1.5">
            <Building2 className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{doctor.clinicName}</span>
          </p>
          <p className="inline-flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0" />
            <span>{doctor.location}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap gap-1.5">
            {doctor.consultationTypes.map((type) => {
              const Icon = TYPE_ICON[type] || Stethoscope;
              return (
                <Badge key={type} variant="neutral" className="text-[11px]">
                  <Icon className="h-3 w-3" />
                  {type}
                </Badge>
              );
            })}
          </div>
          {doctor.consultationFee && (
            <span className="text-xs font-bold text-[#0F172A]">
              {doctor.consultationFee}
            </span>
          )}
        </div>
      </div>

      <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-2 gap-2">
        <Button
          variant="outline"
          size="sm"
          leftIcon={<Eye className="h-3.5 w-3.5" />}
          onClick={() => onViewProfile(doctor)}
        >
          View Profile
        </Button>
        <Button
          variant="primary"
          size="sm"
          leftIcon={<CalendarPlus className="h-3.5 w-3.5" />}
          onClick={() => onRequestConsultation(doctor)}
        >
          Request Consultation
        </Button>
      </div>
    </Card>
  );
}
