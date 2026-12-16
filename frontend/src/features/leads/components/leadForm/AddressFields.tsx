"use client";

import React, { useEffect, useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { X } from "lucide-react";
import axiosInstance from "@/lib/axioInstance";
import { splitAddresses } from "./useRouteDistance";
import type { LeadFormData } from "./schema";

interface AutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onEnter?: () => void;
  city?: string;
  placeholder?: string;
  inputClassName?: string;
}

// Free text is always allowed: suggestions are optional, so agents can type any address.
export const AddressAutocomplete: React.FC<AutocompleteProps> = ({
  value, onChange, onEnter, city, placeholder, inputClassName,
}) => {
  const [items, setItems] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const skipRef = useRef(false);

  useEffect(() => {
    if (skipRef.current) {
      skipRef.current = false;
      return;
    }
    const q = value.trim();
    if (q.length < 3) {
      setItems([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await axiosInstance.get("/lead/places-autocomplete", {
          params: { q, city },
          signal: ctrl.signal,
        });
        setItems(res.data.data ?? []);
      } catch {
        /* suggestions are optional */
      }
    }, 400);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [value, city]);

  const pick = (text: string) => {
    skipRef.current = true;
    onChange(text);
    setItems([]);
    setOpen(false);
  };

  return (
    <div className="relative">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault(); // never submit the lead form from an address box
            setOpen(false);
            onEnter?.();
          }
        }}
        autoComplete="off"
        placeholder={placeholder}
        className={inputClassName}
      />
      {open && items.length > 0 && (
        <ul className="absolute left-0 right-0 z-40 mt-1 overflow-auto bg-white border border-gray-200 rounded-md shadow-lg max-h-56">
          {items.map((item, i) => (
            <li key={`${item}-${i}`}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(item);
                }}
                className="w-full px-3 py-2 text-sm text-left hover:bg-purple-50"
              >
                {item}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

type AddressName = "pickupAddress" | "dropAddress" | "multiplepickup" | "multipledrop";
type CityName = "pickupcity" | "dropcity";

interface FormAddressProps {
  name: "pickupAddress" | "dropAddress";
  cityName: CityName;
  placeholder?: string;
  inputClassName?: string;
}

export const FormAddressInput: React.FC<FormAddressProps> = ({ name, cityName, ...rest }) => {
  const { control, setValue } = useFormContext<LeadFormData>();
  const value = (useWatch({ control, name }) as string | undefined) ?? "";
  const city = useWatch({ control, name: cityName }) as string | undefined;

  return (
    <AddressAutocomplete
      value={value}
      city={city}
      onChange={(v) => setValue(name, v, { shouldDirty: true })}
      {...rest}
    />
  );
};

interface MultiProps {
  name: "multiplepickup" | "multipledrop";
  cityName: CityName;
  placeholder?: string;
  inputClassName?: string;
}

// Each address is added with Enter; stored in the form as "addr1; addr2; addr3"
export const MultiAddressInput: React.FC<MultiProps> = ({ name, cityName, placeholder, inputClassName }) => {
  const { control, setValue } = useFormContext<LeadFormData>();
  const value = useWatch({ control, name }) as string | undefined;
  const city = useWatch({ control, name: cityName }) as string | undefined;
  const [draft, setDraft] = useState("");
  const list = splitAddresses(value);

  const save = (next: string[]) => setValue(name as AddressName, next.join("; "), { shouldDirty: true });

  const add = () => {
    const v = draft.trim().replace(/;/g, " ");
    if (!v || list.length >= 10) return;
    save([...list, v]);
    setDraft("");
  };

  return (
    <div>
      <AddressAutocomplete
        value={draft}
        onChange={setDraft}
        onEnter={add}
        city={city}
        placeholder={placeholder}
        inputClassName={inputClassName}
      />
      {list.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-1">
          {list.map((item, i) => (
            <span key={`${item}-${i}`} className="flex items-center gap-1 px-2 py-1 text-xs text-purple-800 bg-purple-100 rounded">
              {item}
              <button type="button" onClick={() => save(list.filter((_, x) => x !== i))} className="text-red-500 hover:text-red-700">
                <X size={12} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};