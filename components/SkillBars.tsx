"use client";
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

export default function SkillBars({ data }: { data: { name: string; weight: number }[] }) {
  return (
    <div className="h-72 w-full">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 0, right: 16 }}>
          <XAxis type="number" unit="%" stroke="#6B7686" fontSize={11} tickLine={false} axisLine={false} />
          <YAxis type="category" dataKey="name" width={150} stroke="#8A8F98" fontSize={12} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: "#151B24" }} contentStyle={{ background: "#0F1011", border: "1px solid #2E2F33", borderRadius: 12 }}
            labelStyle={{ color: "#F7F8F8" }} formatter={(v) => [`${v}%`, "Share of pattern"]} />
          <Bar dataKey="weight" radius={[0, 6, 6, 0]} barSize={14}>
            {data.map((d, i) => <Cell key={d.name} fill={i === 0 ? "#5E6AD2" : "#4A5566"} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
