"use client";

import React, { createContext, useContext } from "react";
import { DsrFormData } from "./types";

export type FieldChangeHandler = (
  e: React.ChangeEvent<
    HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
  >,
) => void;

interface DsrFormContextValue {
  formData: DsrFormData;
  onChange: FieldChangeHandler;
  disabled: boolean;
}

const DsrFormContext = createContext<DsrFormContextValue | null>(null);

export const DsrFormProvider = DsrFormContext.Provider;

export function useDsrForm() {
  const ctx = useContext(DsrFormContext);
  if (!ctx) throw new Error("useDsrForm must be used inside <DsrFormProvider>");
  return ctx;
}
