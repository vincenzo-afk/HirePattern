"use client";
import { Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from "recharts";
import type { SkillScore } from "@/lib/types";

// Long names like "Problem Solving (Patterns/Strings)" get clipped at the chart edge: drop the
// parenthetical and cap the length. The full name stays in the tooltip.
const short = (s: string, max = 18) => { const t = s.replace(/\s*\(.*\)\s*/, ""); return t.length > max ? t.slice(0, max - 1) + "…" : t; };

export default function SkillRadar({ data }: { data: SkillScore[] }) {
  return (
    <div className="h-80 w-full sm:h-96">
      <ResponsiveContainer>
        <RadarChart data={data} outerRadius="62%" margin={{ top: 8, right: 52, bottom: 8, left: 52 }}>
          <PolarGrid stroke="#232326" />
          <PolarAngleAxis dataKey="skill" tickFormatter={(s: string) => short(s, 12)} tick={{ fill: "#8A8F98", fontSize: 10.5 }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar name="Company needs" dataKey="required" stroke="#8A8F98" strokeDasharray="4 3" fill="#8A8F98" fillOpacity={0.06} />
          <Radar name="You" dataKey="yours" stroke="#5E6AD2" strokeWidth={2} fill="#5E6AD2" fillOpacity={0.22} />
          <Legend wrapperStyle={{ fontSize: 12, color: "#8A8F98" }} />
          <Tooltip contentStyle={{ background: "#0F1011", border: "1px solid #2E2F33", borderRadius: 12 }} labelStyle={{ color: "#F7F8F8" }} />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
