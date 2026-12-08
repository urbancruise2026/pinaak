"use client";

import React from "react";
import { Info } from "lucide-react";
import { useDsrForm } from "./DsrFormContext";
import { DsrFormData } from "./types";

interface FormFieldProps {
  name: keyof DsrFormData;
  label: string;
  placeholder: string;
  icon: React.ReactNode;
  required?: boolean;
  type?: string;
}

export function FormField({
  name,
  label,
  placeholder,
  icon,
  required = false,
  type = "text",
}: FormFieldProps) {
  const { formData, onChange, disabled } = useDsrForm();
  return (
    <div className="w-full">
      <label className="block text-md font-bold text-gray-700 mb-1">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>
      <div className="relative group">
        <Info
          size={15}
          className="absolute -top-4 right-0 text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity"
        />
        <input
          name={name}
          type={type}
          value={(formData[name] as string) || ""}
          onChange={onChange}
          className="w-full py-2 border bg-white pl-10 pr-3 border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
          placeholder={placeholder}
          required={required}
          disabled={disabled}
        />
        <div className="absolute left-3 top-1/2 -translate-y-1/2 text-green-600">
          {icon}
        </div>
      </div>
    </div>
  );
}

interface SelectFieldProps {
  name: keyof DsrFormData;
  label: string;
  options: { value: string; label: string }[];
  required?: boolean;
}

export function SelectField({
  name,
  label,
  options,
  required = false,
}: SelectFieldProps) {
  const { formData, onChange, disabled } = useDsrForm();
  return (
    <div className="w-full">
      <label className="block text-md font-bold text-gray-700 mb-1">
        {label}
        {required && <span className="text-red-500"> *</span>}
      </label>
      <select
        name={name}
        value={(formData[name] as string) || ""}
        onChange={onChange}
        className="w-full py-2 border bg-white px-3 border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
        required={required}
        disabled={disabled}
      >
        <option value="">Select {label}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface TextAreaFieldProps {
  name: keyof DsrFormData;
  label: string;
  placeholder: string;
}

export function TextAreaField({ name, label, placeholder }: TextAreaFieldProps) {
  const { formData, onChange, disabled } = useDsrForm();
  return (
    <div>
      <label className="block text-md font-bold text-gray-700 mb-1">
        {label}
      </label>
      <textarea
        name={name}
        value={(formData[name] as string) || ""}
        onChange={onChange}
        rows={3}
        placeholder={placeholder}
        disabled={disabled}
        className="w-full py-2 px-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
      />
    </div>
  );
}
