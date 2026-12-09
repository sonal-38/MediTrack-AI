import React, { useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Info } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "../ui";
import {
  ADHERENCE_METHOD_DESCRIPTION,
  getDailyAdherence,
  getDoseStatusDistribution,
  getMedicineWiseAdherence,
  getMonthlyAdherence,
  getWeeklyAdherence,
} from "../../services/analyticsService";
import { cn } from "../../utils/cn";
import { formatIsoShortDate } from "../../utils/dateUtils";

function getHeatmapCellStyle(row) {
  if (!row || row.totalEligible === 0 || row.adherencePercentage === null) {
    return "bg-slate-100 border-slate-200 text-[#64748B]";
  }
  if (row.adherencePercentage >= 90) {
    return "bg-emerald-500 border-emerald-600 text-white";
  }
  if (row.adherencePercentage >= 75) {
    return "bg-[#0D9488] border-[#0F766E] text-white";
  }
  if (row.adherencePercentage >= 50) {
    return "bg-amber-400 border-amber-500 text-[#0F172A]";
  }
  return "bg-red-400 border-red-500 text-white";
}

export function MedicationAnalyticsCharts({
  dateRange,
  analyticsOptions,
  realData = null,
  compactOverview = false,
}) {
  const [trendGrouping, setTrendGrouping] = useState("daily");
  const [hoveredDay, setHoveredDay] = useState(null);

  const dailyData = useMemo(
    () =>
      realData?.daily
        ? realData.daily
        : getDailyAdherence(dateRange, analyticsOptions),
    [realData, dateRange, analyticsOptions]
  );
  const weeklyData = useMemo(
    () =>
      realData?.weekly
        ? realData.weekly
        : getWeeklyAdherence(dateRange, analyticsOptions),
    [realData, dateRange, analyticsOptions]
  );
  const monthlyData = useMemo(
    () =>
      realData?.monthly
        ? realData.monthly
        : getMonthlyAdherence(dateRange, analyticsOptions),
    [realData, dateRange, analyticsOptions]
  );
  const distribution = useMemo(() => {
    if (realData?.summary) {
      const s = realData.summary;
      const slices = [
        { key: "taken", name: "Taken", value: s.taken_doses ?? 0, color: "#10B981" },
        { key: "missed", name: "Missed", value: s.missed_doses ?? 0, color: "#EF4444" },
        { key: "skipped", name: "Skipped", value: s.skipped_doses ?? 0, color: "#94A3B8" },
        { key: "pending", name: "Pending", value: s.pending_doses ?? 0, color: "#0EA5E9" },
      ].filter((sl) => sl.value > 0);
      return {
        total: slices.reduce((acc, sl) => acc + sl.value, 0),
        slices,
      };
    }
    return getDoseStatusDistribution(dateRange, analyticsOptions);
  }, [realData, dateRange, analyticsOptions]);
  const medicineWiseData = useMemo(
    () =>
      realData?.byMedicine
        ? realData.byMedicine
        : getMedicineWiseAdherence(dateRange, analyticsOptions),
    [realData, dateRange, analyticsOptions]
  );

  const trendData = useMemo(() => {
    if (trendGrouping === "weekly") return weeklyData;
    if (trendGrouping === "monthly") return monthlyData;
    return dailyData;
  }, [trendGrouping, dailyData, weeklyData, monthlyData]);

  const activeDayDetail =
    hoveredDay ||
    [...dailyData].reverse().find((d) => d.totalEligible > 0) ||
    dailyData[dailyData.length - 1] ||
    null;

  return (
    <div className="space-y-6">
      {/* Row 1: Trend Line Chart + Dose Distribution Donut */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Chart 1: Medication Adherence Trend */}
        <Card className="lg:col-span-8">
          <CardHeader className="flex-col sm:flex-row sm:items-center">
            <div>
              <CardTitle>Medication Adherence Trend</CardTitle>
              <CardDescription>
                Percentage of eligible scheduled doses taken over time.
              </CardDescription>
            </div>
            <div
              className="inline-flex rounded-xl border border-slate-200 bg-[#F8FAFC] p-1 shrink-0"
              role="group"
              aria-label="Trend grouping interval"
            >
              {[
                { id: "daily", label: "Daily" },
                { id: "weekly", label: "Weekly" },
                { id: "monthly", label: "Monthly" },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setTrendGrouping(g.id)}
                  className={cn(
                    "rounded-lg px-2.5 py-1 text-xs font-semibold transition-all",
                    trendGrouping === g.id
                      ? "bg-white text-[#0D9488] shadow-soft"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  )}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </CardHeader>

          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={trendData}
                  margin={{ top: 10, right: 16, left: -16, bottom: 0 }}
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
                    formatter={(value) =>
                      value === null || value === undefined
                        ? ["Unavailable (no eligible doses)", "Adherence"]
                        : [`${value}%`, "Adherence"]
                    }
                  />
                  <Line
                    type="monotone"
                    dataKey="adherencePercentage"
                    name="Adherence %"
                    stroke="#0D9488"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: "#0D9488" }}
                    activeDot={{ r: 5 }}
                    connectNulls={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Chart 2: Dose Distribution Donut */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <div>
              <CardTitle>Dose Distribution</CardTitle>
              <CardDescription>
                Breakdown across taken, missed, skipped, and pending doses.
              </CardDescription>
            </div>
          </CardHeader>

          <CardContent>
            {distribution.total === 0 ? (
              <EmptyState
                title="No dose activity"
                description="No doses fell within this reporting window."
              />
            ) : (
              <div className="space-y-3">
                <div className="relative h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={distribution.slices}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={78}
                        paddingAngle={3}
                      >
                        {distribution.slices.map((slice) => (
                          <Cell key={slice.key} fill={slice.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#FFFFFF",
                          borderRadius: "12px",
                          border: "1px solid #E2E8F0",
                          fontSize: "12px",
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>

                  {/* Centre Total */}
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-extrabold text-[#0F172A]">
                      {distribution.total}
                    </span>
                    <span className="text-[11px] font-medium text-[#64748B]">
                      Total doses
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {distribution.allSlices.map((s) => (
                    <div
                      key={s.key}
                      className="flex items-center justify-between rounded-lg bg-[#F8FAFC] border border-slate-100 px-2.5 py-1.5"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: s.color }}
                        />
                        {s.name}
                      </span>
                      <span className="font-bold text-[#0F172A]">{s.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {!compactOverview && (
        <>
          {/* Row 2: Medicine-Wise Adherence + Daily Stacked Activity */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Chart 3: Medicine-wise adherence */}
            <Card className="lg:col-span-6">
              <CardHeader>
                <div>
                  <CardTitle>Medicine-Wise Adherence</CardTitle>
                  <CardDescription>
                    Adherence percentage and taken vs. eligible scheduled doses per medicine.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                {medicineWiseData.length === 0 ? (
                  <EmptyState
                    title="No medicine-wise data"
                    description="No eligible scheduled doses found for the current filter."
                  />
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={medicineWiseData}
                        layout="vertical"
                        margin={{ top: 5, right: 24, left: 10, bottom: 5 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#E2E8F0"
                          horizontal={false}
                        />
                        <XAxis
                          type="number"
                          domain={[0, 100]}
                          unit="%"
                          tick={{ fill: "#64748B", fontSize: 11 }}
                        />
                        <YAxis
                          type="category"
                          dataKey="medicineName"
                          width={96}
                          tick={{ fill: "#0F172A", fontSize: 11 }}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#FFFFFF",
                            borderRadius: "12px",
                            border: "1px solid #E2E8F0",
                            fontSize: "12px",
                          }}
                          formatter={(value, _name, item) => [
                            `${value}% (${item.payload.taken}/${item.payload.totalEligible} doses taken)`,
                            item.payload.displayName,
                          ]}
                        />
                        <Bar
                          dataKey="adherencePercentage"
                          name="Adherence %"
                          fill="#0D9488"
                          radius={[0, 6, 6, 0]}
                          barSize={20}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Chart 4: Daily Medication Activity (Stacked) */}
            <Card className="lg:col-span-6">
              <CardHeader>
                <div>
                  <CardTitle>Daily Medication Activity</CardTitle>
                  <CardDescription>
                    Stacked daily counts of taken, missed, and skipped doses.
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={dailyData}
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
                        allowDecimals={false}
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
                      />
                      <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
                      <Bar
                        dataKey="taken"
                        name="Taken"
                        stackId="a"
                        fill="#10B981"
                        maxBarSize={24}
                      />
                      <Bar
                        dataKey="missed"
                        name="Missed"
                        stackId="a"
                        fill="#EF4444"
                        maxBarSize={24}
                      />
                      <Bar
                        dataKey="skipped"
                        name="Skipped"
                        stackId="a"
                        fill="#64748B"
                        radius={[4, 4, 0, 0]}
                        maxBarSize={24}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Chart 5: Medication Adherence Calendar Heatmap */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Medication Adherence Calendar Heatmap</CardTitle>
                <CardDescription>
                  Hover or select any day to inspect scheduled, taken, missed counts and adherence rate.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#64748B]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-slate-100 border border-slate-200" />
                  No eligible doses
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-red-400" />
                  &lt; 50%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-amber-400" />
                  50% – 74%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-[#0D9488]" />
                  75% – 89%
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-3 w-3 rounded bg-emerald-500" />
                  90% – 100%
                </span>
              </div>

              <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] gap-2">
                {dailyData.map((dayRow) => {
                  const tooltipText =
                    dayRow.totalEligible === 0
                      ? `${formatIsoShortDate(dayRow.date)}: No eligible doses`
                      : `${formatIsoShortDate(dayRow.date)} — Scheduled: ${dayRow.totalEligible}, Taken: ${dayRow.taken}, Missed: ${dayRow.missed}, Adherence: ${dayRow.adherencePercentage}%`;

                  return (
                    <button
                      key={dayRow.date}
                      type="button"
                      title={tooltipText}
                      aria-label={tooltipText}
                      onMouseEnter={() => setHoveredDay(dayRow)}
                      onFocus={() => setHoveredDay(dayRow)}
                      onClick={() => setHoveredDay(dayRow)}
                      className={cn(
                        "h-10 rounded-lg border text-[10px] font-bold flex flex-col items-center justify-center transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]",
                        getHeatmapCellStyle(dayRow)
                      )}
                    >
                      <span>{dayRow.date.slice(8)}</span>
                      <span className="text-[9px] font-normal opacity-90">
                        {dayRow.adherencePercentage !== null
                          ? `${dayRow.adherencePercentage}%`
                          : "—"}
                      </span>
                    </button>
                  );
                })}
              </div>

              {activeDayDetail && (
                <div className="rounded-xl border border-slate-200 bg-[#F8FAFC] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="font-bold text-[#0F172A]">
                    {formatIsoShortDate(activeDayDetail.date)}
                  </span>
                  <div className="flex flex-wrap items-center gap-4 text-[#64748B]">
                    <span>
                      Scheduled:{" "}
                      <strong className="text-[#0F172A]">
                        {activeDayDetail.totalEligible}
                      </strong>
                    </span>
                    <span>
                      Taken:{" "}
                      <strong className="text-emerald-700">
                        {activeDayDetail.taken}
                      </strong>
                    </span>
                    <span>
                      Missed:{" "}
                      <strong className="text-[#EF4444]">
                        {activeDayDetail.missed}
                      </strong>
                    </span>
                    <span>
                      Adherence:{" "}
                      <strong className="text-[#0D9488]">
                        {activeDayDetail.adherencePercentage !== null
                          ? `${activeDayDetail.adherencePercentage}%`
                          : "Unavailable"}
                      </strong>
                    </span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-3.5 flex items-start gap-2.5 text-xs text-[#0F766E]">
            <Info className="h-4 w-4 shrink-0 mt-0.5 text-[#0D9488]" />
            <span>{ADHERENCE_METHOD_DESCRIPTION}</span>
          </div>
        </>
      )}
    </div>
  );
}
