"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  getPendingEnquiriesApi,
  PendingEnquiries,
  PendingItem,
} from "@/features/website/websiteApi";
import {
  listenToWebsiteEnquiries,
  WebsiteEnquiryEvent,
} from "@/lib/socket/websiteSocket";

const REMINDER_MS = 10 * 60 * 1000; // pending reminder: every 10 minutes
const POPUP_MS = 9000; // every popup stays 5 seconds
const ROUTES = {
  GAC: "/dashboard/website/gac",
  GAQ: "/dashboard/website/gaq",
};

type Toast = WebsiteEnquiryEvent & { key: string };

const formatPhone = (code?: string, phone?: string) => {
  const c = (code ?? "").toString().trim();
  if (!c) return phone ?? "";
  return `${c.startsWith("+") ? "" : "+"}${c} ${phone ?? ""}`;
};

const PendingRow: React.FC<{ item: PendingItem }> = ({ item }) => (
  <p className="text-xs text-slate-600 truncate">
    {item.name} · {formatPhone(item.country_code, item.phone)}
  </p>
);

const WebsiteEnquiryAlerts: React.FC<{ user: any; isAdmin: boolean }> = ({
  user,
  isAdmin,
}) => {
  const router = useRouter();
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [reminder, setReminder] = useState<PendingEnquiries | null>(null);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const cities: string[] = user?.city_names ?? [];
  const citiesKey = JSON.stringify(cities);

  const removeToast = useCallback((key: string) => {
    const t = timers.current.get(key);
    if (t) clearTimeout(t);
    timers.current.delete(key);
    setToasts((list) => list.filter((x) => x.key !== key));
  }, []);

  // 1) Realtime popup (5 sec)
  useEffect(() => {
    if (!user?.id) return;

    const stop = listenToWebsiteEnquiries({ cities, isAdmin }, (e) => {
      const key = `${e.type}-${e.id}`;

      // same enquiry dobara aaye to timer reset
      const old = timers.current.get(key);
      if (old) clearTimeout(old);
      timers.current.set(
        key,
        setTimeout(() => removeToast(key), POPUP_MS),
      );

      setToasts((list) =>
        [{ ...e, key }, ...list.filter((x) => x.key !== key)].slice(0, 5),
      );
    });

    return () => {
      stop?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isAdmin, citiesKey, removeToast]);

  // timers cleanup on unmount
  useEffect(() => {
    const map = timers.current;
    return () => {
      map.forEach((t) => clearTimeout(t));
      map.clear();
    };
  }, []);

  // 2) Pending reminder: load pe + har 10 min (sirf aaj ki unread)
  const checkPending = useCallback(async () => {
    try {
      const d = await getPendingEnquiriesApi();
      setReminder(d.gac.count + d.gaq.count > 0 ? d : null);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    checkPending();
    const t = setInterval(checkPending, REMINDER_MS);
    return () => clearInterval(t);
  }, [user?.id, checkPending]);

  // reminder bhi 5 sec baad hat jaye
  useEffect(() => {
    if (!reminder) return;
    const t = setTimeout(() => setReminder(null), POPUP_MS);
    return () => clearTimeout(t);
  }, [reminder]);

  const open = (kind: "GAC" | "GAQ") => {
    setToasts((list) => list.filter((x) => x.type !== kind));
    setReminder(null);
    router.push(ROUTES[kind]);
  };

  return (
    <>
      {/* Realtime popups */}
      <div className="fixed top-20 right-4 z-[100] flex flex-col gap-3 w-80">
        {toasts.map((t) => (
          <div
            key={t.key}
            className="bg-white border-l-4 border-orange-500 rounded-xl shadow-xl p-4"
          >
            <div className="flex justify-between items-start">
              <p className="text-xs font-bold text-orange-600">
                New {t.type} enquiry received
              </p>
              <button
                onClick={() => removeToast(t.key)}
                className="text-slate-400 hover:text-slate-600 leading-none"
              >
                ✕
              </button>
            </div>

            <p className="mt-1 text-sm text-slate-700">
              <span className="font-semibold text-slate-900">{t.name}</span>{" "}
              {t.type === "GAC"
                ? "submitted a GAC enquiry"
                : "requested a trip quote (GAQ)"}
            </p>

            <p className="text-sm font-medium text-slate-800 mt-1">
              {formatPhone(t.country_code, t.phone)}
            </p>
            <p className="text-xs text-slate-500 capitalize">{t.city}</p>

            {t.type === "GAQ" && (t.pickup_address || t.drop_address) && (
              <p className="text-xs text-slate-500 mt-1 truncate">
                {t.pickup_address} → {t.drop_address}
              </p>
            )}

            <button
              onClick={() => open(t.type)}
              className="mt-3 w-full px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
            >
              View
            </button>
          </div>
        ))}
      </div>

      {/* Pending reminder (today only) */}
      {reminder && (
        <div className="fixed bottom-4 right-4 z-[100] w-80 bg-white border border-red-200 rounded-xl shadow-xl p-4">
          <div className="flex justify-between items-start">
            <p className="text-sm font-bold text-red-600">
              Today&apos;s unread enquiries
            </p>
            <button
              onClick={() => setReminder(null)}
              className="text-slate-400 hover:text-slate-600"
            >
              ✕
            </button>
          </div>

          <div className="mt-3 space-y-2">
            {(["GAC", "GAQ"] as const).map((k) => {
              const g = k === "GAC" ? reminder.gac : reminder.gaq;
              if (!g.count) return null;
              return (
                <button
                  key={k}
                  onClick={() => open(k)}
                  className="w-full text-left px-3 py-2 rounded-lg bg-red-50 hover:bg-red-100"
                >
                  <div className="flex justify-between text-sm font-semibold text-red-700">
                    <span>{k} unread</span>
                    <span>{g.count}</span>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    {g.items.slice(0, 2).map((it) => (
                      <PendingRow key={it.id} item={it} />
                    ))}
                    {g.count > 2 && (
                      <p className="text-[11px] text-slate-400">
                        +{g.count - 2} more
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
};

export default WebsiteEnquiryAlerts;