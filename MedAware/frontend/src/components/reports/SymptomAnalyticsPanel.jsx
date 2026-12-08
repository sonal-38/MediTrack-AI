import React, { useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  CheckCircle2,
  Clock,
  ShieldAlert,
} from "lucide-react";
import {
  Badge,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
} from "../ui";
import {
  getAdherenceSummary,
  getMedicineSymptomAssociations,
  getSymptomFrequency,
  getSymptomSeverityDistribution,
  getSymptomTrend,
} from "../../services/analyticsService";
import { formatIsoShortDate } from "../../utils/dateUtils";

export function SymptomAnalyticsPanel({ dateRange, analyticsOptions }) {
  const [includeDrafts, setIncludeDrafts] = useState(false);

  const symptomOpts = useMemo(
    () => ({ ...analyticsOptions, includeDrafts }),
    [analyticsOptions, includeDrafts]
  );

  const frequencyData = useMemo(
    () => getSymptomFrequency(dateRange, symptomOpts),
    [dateRange, symptomOpts]
  );
  const severityData = useMemo(
    () => getSymptomSeverityDistribution(dateRange, symptomOpts),
    [dateRange, symptomOpts]
  );
  const trendData = useMemo(
    () => getSymptomTrend(dateRange, symptomOpts),
    [dateRange, symptomOpts]
  );
  const summary = useMemo(
    () => getAdherenceSummary(dateRange, symptomOpts),
    [dateRange, symptomOpts]
  );
  const associations = useMemo(
    () => getMedicineSymptomAssociations(dateRange, symptomOpts),
    [dateRange, symptomOpts]
  );

  const totalEpisodes =
    summary.ongoingSymptomsCount + summary.resolvedSymptomsCount;
  const resolvedPct =
    totalEpisodes > 0
      ? Math.round((summary.resolvedSymptomsCount / totalEpisodes) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Draft toggle & safety bar */}
      <Card padding="p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#64748B]">
            <Activity className="h-4 w-4 text-[#0D9488] shrink-0" />
            <span>
              Showing{" "}
              <strong className="text-[#0F172A]">
                {includeDrafts
                  ? "confirmed and draft symptom episodes"
                  : "confirmed symptom episodes only"}
              </strong>{" "}
              (unique episodes, repeated mentions deduplicated).
            </span>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeDrafts}
              onChange={(e) => setIncludeDrafts(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488]"
            />
            Include draft symptom records
          </label>
        </div>
      </Card>

      {/* Row 1: Symptom Frequency + Severity Distribution */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Chart 1: Symptom frequency */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Symptom Frequency</CardTitle>
              <CardDescription>
                Number of distinct symptom episodes reported during the selected period.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {frequencyData.length === 0 ? (
              <EmptyState
                icon={Activity}
                title="No symptom episodes in this range"
                description="Try expanding the date range or toggling draft symptom records."
              />
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={frequencyData}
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
                      allowDecimals={false}
                      tick={{ fill: "#64748B", fontSize: 11 }}
                    />
                    <YAxis
                      type="category"
                      dataKey="symptomName"
                      width={110}
                      tick={{ fill: "#0F172A", fontSize: 11 }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        borderRadius: "12px",
                        border: "1px solid #E2E8F0",
                        fontSize: "12px",
                      }}
                    />
                    <Bar
                      dataKey="episodes"
                      name="Episodes"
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

        {/* Chart 2: Symptom severity distribution */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Symptom Severity Distribution</CardTitle>
              <CardDescription>
                Breakdown by Mild, Moderate, Severe, and Not specified.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {severityData.total === 0 ? (
              <EmptyState
                title="No severity data"
                description="No symptom episodes recorded for the selected filters."
              />
            ) : (
              <div className="space-y-3">
                <div className="relative h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={severityData.slices}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={76}
                        paddingAngle={3}
                      >
                        {severityData.slices.map((s) => (
                          <Cell key={s.name} fill={s.color} />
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
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-2xl font-extrabold text-[#0F172A]">
                      {severityData.total}
                    </span>
                    <span className="text-[11px] font-medium text-[#64748B]">
                      Episodes
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  {severityData.allCategories.map((cat) => (
                    <div
                      key={cat.name}
                      className="flex items-center justify-between rounded-lg bg-[#F8FAFC] border border-slate-100 px-2.5 py-1.5"
                    >
                      <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        {cat.name}
                      </span>
                      <span className="font-bold text-[#0F172A]">{cat.value}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Row 2: Symptom Trend + Resolution Status */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Chart 3: Symptom Trend */}
        <Card className="lg:col-span-8">
          <CardHeader>
            <div>
              <CardTitle>Symptom Trend Over Time</CardTitle>
              <CardDescription>
                Newly reported symptom episodes across the selected timeframe.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={trendData}
                  margin={{ top: 10, right: 16, left: -18, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="symptomTrendGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0D9488" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#0D9488" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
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
                  <Area
                    type="monotone"
                    dataKey="episodes"
                    name="New Episodes"
                    stroke="#0D9488"
                    strokeWidth={2.2}
                    fill="url(#symptomTrendGrad)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Chart 4: Symptom Resolution Status */}
        <Card className="lg:col-span-4 flex flex-col justify-between">
          <CardHeader>
            <div>
              <CardTitle>Symptom Resolution Status</CardTitle>
              <CardDescription>
                Ongoing versus resolved episodes in this window.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                  <Clock className="h-4 w-4 text-[#F59E0B]" />
                  Ongoing
                </div>
                <p className="mt-2 text-2xl font-extrabold text-[#0F172A]">
                  {summary.ongoingSymptomsCount}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 text-[#10B981]" />
                  Resolved
                </div>
                <p className="mt-2 text-2xl font-extrabold text-[#0F172A]">
                  {summary.resolvedSymptomsCount}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-[#64748B]">
                <span>Resolution ratio</span>
                <span className="font-bold text-[#0F172A]">{resolvedPct}% resolved</span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-amber-100 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#10B981] transition-all duration-300"
                  style={{ width: `${resolvedPct}%` }}
                />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Chart 5: Medicine-Symptom Association Table */}
      <Card>
        <CardHeader>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Possible Medicine–Symptom Associations</CardTitle>
              <Badge variant="warning">Possible, not confirmed</Badge>
            </div>
            <CardDescription>
              Summary of recorded symptom episodes alongside possible medication dataset matches. Frequency does not imply causation.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {associations.length === 0 ? (
            <EmptyState
              title="No medicine–symptom associations recorded"
              description="No recorded symptom episodes matched active or historical medicines in this filter range."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                    <th className="px-4 py-3">Medicine Name</th>
                    <th className="px-4 py-3">Associated Symptom</th>
                    <th className="px-4 py-3">Reported Episodes</th>
                    <th className="px-4 py-3">First Reported</th>
                    <th className="px-4 py-3">Most Recent</th>
                    <th className="px-4 py-3">Association Source</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {associations.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="font-bold text-[#0F172A]">
                          {row.medicineName}
                        </p>
                        {row.strength && (
                          <p className="text-xs text-[#64748B]">
                            {row.strength}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge variant="primary">{row.associatedSymptom}</Badge>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap font-bold text-[#0F172A]">
                        {row.episodeCount}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-[#64748B]">
                        {formatIsoShortDate(row.firstReportedDate)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-xs text-[#64748B]">
                        {formatIsoShortDate(row.mostRecentReportedDate)}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="text-xs font-medium text-[#0F172A]">
                          {row.dataSource}
                        </span>
                        <p className="text-[11px] text-[#64748B]">
                          {row.associationStatus}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5 flex items-start gap-2.5 text-xs text-[#64748B]">
            <ShieldAlert className="h-4 w-4 text-[#F59E0B] shrink-0 mt-0.5" />
            <span>
              Possible associations are informational only and do not establish that a medication caused a symptom. Always consult a qualified healthcare professional before changing any prescribed treatment.
            </span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
