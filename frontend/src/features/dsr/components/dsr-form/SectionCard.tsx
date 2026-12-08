import React from "react";

// Tailwind dynamic class names purge ho jaate hain, isliye full strings yahan likhi hain.
const THEMES = {
  blue: { box: "bg-blue-50", title: "text-blue-800", badge: "bg-blue-600" },
  green: { box: "bg-green-50", title: "text-green-800", badge: "bg-green-600" },
  purple: {
    box: "bg-purple-50",
    title: "text-purple-800",
    badge: "bg-purple-600",
  },
  cyan: { box: "bg-cyan-50", title: "text-cyan-800", badge: "bg-cyan-600" },
  pink: { box: "bg-pink-50", title: "text-pink-800", badge: "bg-pink-600" },
  indigo: {
    box: "bg-indigo-50",
    title: "text-indigo-800",
    badge: "bg-indigo-600",
  },
  yellow: {
    box: "bg-yellow-50",
    title: "text-yellow-800",
    badge: "bg-yellow-600",
  },
  orange: {
    box: "bg-orange-50",
    title: "text-orange-800",
    badge: "bg-orange-600",
  },
} as const;

export type SectionTheme = keyof typeof THEMES;

interface SectionCardProps {
  number: string;
  title: string;
  theme: SectionTheme;
  /** grid columns class, e.g. "lg:grid-cols-4" */
  columns?: string;
  children: React.ReactNode;
}

export default function SectionCard({
  number,
  title,
  theme,
  columns = "lg:grid-cols-4",
  children,
}: SectionCardProps) {
  const t = THEMES[theme];
  return (
    <div className={`border rounded-xl p-6 ${t.box}`}>
      <h3 className={`text-xl font-semibold ${t.title} mb-6 pb-3 border-b`}>
        <span className={`${t.badge} text-white px-3 py-1 rounded-md mr-2`}>
          {number}
        </span>
        {title}
      </h3>
      <div className={`grid grid-cols-1 md:grid-cols-2 ${columns} gap-4`}>
        {children}
      </div>
    </div>
  );
}
