import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui";
import { useAuth } from "../../hooks/useAuth";
import {
  getAdherenceByMedicine as getRealAdherenceByMedicine,
  getDailyAdherence as getRealDailyAdherence,
} from "../../services/adherenceService";
import {
  getDailyAdherence,
  getDateRangeBounds,
  getMedicineWiseAdherence,
} from "../../services/analyticsService";
import { cn } from "../../utils/cn";

export function AdherenceChart({
  data,
  doseLogs = [],
  preferences = {},
  todayIso = "",
}) {
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const [mode, setMode] = useState("monthly"); // monthly | weekly | comparison
  const [realMonthlyTrend, setRealMonthlyTrend] = useState([]);
  const [realMedComparison, setRealMedComparison] = useState([]);

  const userTimezone = preferences?.timezone || "Asia/Kolkata";

  const monthlyRange = useMemo(
    () =>
      todayIso
        ? getDateRangeBounds("this_month", todayIso)
        : { fromDate: "", toDate: "" },
    [todayIso]
  );

  useEffect(() => {
    if (!isAuthenticated || !user?.id || !monthlyRange.fromDate || !monthlyRange.toDate) {
      return undefined;
    }
    let active = true;
    Promise.all([
      getRealDailyAdherence({
        startDate: monthlyRange.fromDate,
        endDate: monthlyRange.toDate,
        timezone: userTimezone,
      }),
      getRealAdherenceByMedicine({
        startDate: monthlyRange.fromDate,
        endDate: monthlyRange.toDate,
        timezone: userTimezone,
      }),
    ])
      .then(([dailyRes, medRes]) => {
        if (!active) return;
        setRealMonthlyTrend(
          (dailyRes?.items || []).map((row) => ({
            date: row.date,
            label: row.date ? row.date.slice(5) : row.day_label,
            adherencePercentage: row.adherence_percentage ?? null,
            taken: row.taken_doses ?? 0,
            missed: row.missed_doses ?? 0,
            skipped: row.skipped_doses ?? 0,
            totalEligible: row.total_eligible_doses ?? 0,
          }))
        );
        setRealMedComparison(
          (medRes?.items || []).map((row) => ({
            medicineId: row.medicine_id,
            displayName: row.strength
              ? `${row.medicine_name} (${row.strength})`
              : row.medicine_name,
            adherenceLabel: row.adherence_display || "N/A",
            adherencePercentage: row.adherence_percentage ?? null,
            taken: row.taken_doses ?? 0,
            totalEligible: row.total_eligible_doses ?? 0,
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?.id, monthlyRange.fromDate, monthlyRange.toDate, userTimezone, doseLogs]);

  const analyticsOptions = useMemo(
    () => ({
      doseLogs,
      medicineId: "all",
      timezone: userTimezone,
      gracePeriodMinutes: preferences?.gracePeriodMinutes ?? 60,
    }),
    [doseLogs, userTimezone, preferences]
  );

  const monthlyTrend = useMemo(
    () =>
      isAuthenticated && user?.id
        ? realMonthlyTrend
        : todayIso
          ? getDailyAdherence(monthlyRange, analyticsOptions)
          : [],
    [isAuthenticated, user?.id, realMonthlyTrend, todayIso, monthlyRange, analyticsOptions]
  );

  const medicineComparison = useMemo(
    () =>
      isAuthenticated && user?.id
        ? realMedComparison
        : todayIso
          ? getMedicineWiseAdherence(monthlyRange, analyticsOptions)
          : [],
    [isAuthenticated, user?.id, realMedComparison, todayIso, monthlyRange, analyticsOptions]
  );

  return (
    <Card>
      <CardHeader className="flex-col sm:flex-row sm:items-center">
        <div>
          <CardTitle>Medication Adherence Analytics</CardTitle>
          <CardDescription>
            Monthly trend, weekly dose activity, and medicine-wise adherence comparison.
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1"
            role="group"
            aria-label="Dashboard chart view"
          >
            {[
              { id: "monthly", label: "Monthly Trend" },
              { id: "weekly", label: "Weekly Doses" },
              { id: "comparison", label: "By Medicine" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setMode(tab.id)}
                className={cn(
                  "rounded-lg px-2.5 py-1 text-xs font-semibold transition-all",
                  mode === tab.id
                    ? "bg-white text-[#0D9488] shadow-soft"
                    : "text-[#64748B] hover:text-[#0F172A]"
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <Button
            variant="subtle"
            size="sm"
            rightIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
            onClick={() => navigate("/reports")}
          >
            View Detailed Analytics
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        {mode === "monthly" && (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={monthlyTrend}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748B", fontSize: 11 }}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748B", fontSize: 11 }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                  formatter={(v) =>
                    v === null || v === undefined
                      ? ["Unavailable", "Adherence"]
                      : [`${v}%`, "Adherence"]
                  }
                />
                <Line
                  type="monotone"
                  dataKey="adherencePercentage"
                  name="Monthly Adherence %"
                  stroke="#0D9488"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: "#0D9488" }}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}

        {mode === "weekly" && (
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                margin={{ top: 8, right: 12, left: -16, bottom: 0 }}
                barGap={6}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="day"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748B", fontSize: 12 }}
                />
                <YAxis
                  allowDecimals={false}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: "#64748B", fontSize: 12 }}
                />
                <Tooltip
                  cursor={{ fill: "#F1F5F9" }}
                  contentStyle={{
                    backgroundColor: "#FFFFFF",
                    borderRadius: "12px",
                    border: "1px solid #E2E8F0",
                    fontSize: "12px",
                  }}
                />
                <Legend
                  iconType="circle"
                  wrapperStyle={{ fontSize: "12px", paddingTop: "10px" }}
                />
                <Bar
                  dataKey="taken"
                  name="Doses Taken"
                  fill="#0D9488"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={28}
                />
                <Bar
                  dataKey="missed"
                  name="Missed Doses"
                  fill="#F59E0B"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        {mode === "comparison" && (
          <div className="space-y-3">
            {medicineComparison.length === 0 ? (
              <p className="text-xs text-[#64748B] py-8 text-center">
                No eligible medicine doses recorded in this month yet.
              </p>
            ) : (
              medicineComparison.map((med) => (
                <div key={med.medicineId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#0F172A]">
                      {med.displayName}
                    </span>
                    <span className="font-bold text-[#0D9488]">
                      {med.adherenceLabel} ({med.taken}/{med.totalEligible})
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0D9488] transition-all duration-300"
                      style={{ width: `${med.adherencePercentage ?? 0}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
