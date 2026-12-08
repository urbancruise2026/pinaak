"use client";

import React from "react";
import { Plus, Trash2 } from "lucide-react";

const THEMES = {
  yellow: {
    box: "bg-yellow-50",
    headerBorder: "border-yellow-200",
    title: "text-yellow-800",
    badge: "bg-yellow-600",
    pill: "text-yellow-700 bg-yellow-100 border-yellow-300",
    addBtn: "bg-yellow-600 hover:bg-yellow-700",
    rowBorder: "border-yellow-200",
    rowNum: "bg-yellow-600",
    rowLabel: "text-yellow-700",
    input: "focus:ring-yellow-500",
    icon: "text-yellow-600",
  },
  green: {
    box: "bg-green-50",
    headerBorder: "border-green-200",
    title: "text-green-800",
    badge: "bg-green-600",
    pill: "text-green-700 bg-green-100 border-green-300",
    addBtn: "bg-green-600 hover:bg-green-700",
    rowBorder: "border-green-200",
    rowNum: "bg-green-600",
    rowLabel: "text-green-700",
    input: "focus:ring-green-500",
    icon: "text-green-600",
  },
} as const;

export interface RowFieldConfig<T> {
  name: keyof T & string;
  label: string;
  placeholder: string;
  icon: React.ReactNode;
  type?: string;
}

interface AmountRowsSectionProps<T extends Record<string, string>> {
  number: string;
  title: string;
  theme: keyof typeof THEMES;
  rows: T[];
  maxRows: number;
  fields: RowFieldConfig<T>[];
  disabled: boolean;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onChange: (index: number, field: keyof T & string, value: string) => void;
}

export default function AmountRowsSection<T extends Record<string, string>>({
  number,
  title,
  theme,
  rows,
  maxRows,
  fields,
  disabled,
  onAdd,
  onRemove,
  onChange,
}: AmountRowsSectionProps<T>) {
  const t = THEMES[theme];

  return (
    <div className={`border rounded-xl p-6 ${t.box}`}>
      <div
        className={`flex items-center justify-between mb-6 pb-3 border-b ${t.headerBorder}`}
      >
        <h3 className={`text-xl font-semibold ${t.title}`}>
          <span className={`${t.badge} text-white px-3 py-1 rounded-md mr-2`}>
            {number}
          </span>
          {title}
        </h3>
        <div className="flex items-center gap-3">
          <span
            className={`text-sm font-medium px-3 py-1 rounded-full border ${t.pill}`}
          >
            {rows.length} / {maxRows} rows
          </span>
          <button
            type="button"
            onClick={onAdd}
            disabled={rows.length >= maxRows || disabled}
            className={`flex items-center gap-2 px-4 py-2 text-white rounded-lg disabled:opacity-40 disabled:cursor-not-allowed transition-colors text-sm font-semibold shadow-sm ${t.addBtn}`}
          >
            <Plus size={16} />
            Add Row
          </button>
        </div>
      </div>

      <div className="space-y-4">
        {rows.map((row, index) => (
          <div
            key={index}
            className={`border rounded-xl p-4 bg-white shadow-sm ${t.rowBorder}`}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span
                  className={`w-7 h-7 flex items-center justify-center text-white text-xs font-bold rounded-full ${t.rowNum}`}
                >
                  {index + 1}
                </span>
                <span className={`text-sm font-semibold ${t.rowLabel}`}>
                  Row {index + 1}
                </span>
              </div>
              {rows.length > 1 && (
                <button
                  type="button"
                  onClick={() => onRemove(index)}
                  disabled={disabled}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-red-600 hover:text-red-700 hover:bg-red-50 border border-red-200 hover:border-red-300 rounded-lg transition-colors text-sm font-medium"
                >
                  <Trash2 size={14} />
                  Remove
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {fields.map((f) => (
                <div key={f.name} className="w-full">
                  <label className="block text-sm font-bold text-gray-700 mb-1">
                    {f.label}
                  </label>
                  <div className="relative">
                    <input
                      type={f.type || "text"}
                      value={row[f.name]}
                      onChange={(e) => onChange(index, f.name, e.target.value)}
                      placeholder={f.placeholder}
                      disabled={disabled}
                      className={`w-full py-2 border bg-white pl-10 pr-3 border-gray-300 rounded-md focus:outline-none focus:ring-2 text-sm ${t.input}`}
                    />
                    <div
                      className={`absolute left-3 top-1/2 -translate-y-1/2 ${t.icon}`}
                    >
                      {f.icon}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
