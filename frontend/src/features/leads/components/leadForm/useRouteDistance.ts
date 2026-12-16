"use client";

import { useEffect, useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import axiosInstance from "@/lib/axioInstance";
import type { LeadFormData } from "./schema";

// Services where KM is always entered by hand. Empty this array to auto-calculate for all.
export const MANUAL_KM_SERVICES = ["Round Trip", "Round Trip Drop", "Long Term Lease"];

export const splitAddresses = (value?: string) =>
  (value ?? "").split(";").map((s) => s.trim()).filter(Boolean);

export interface RoutePoint {
  label: string;
  lat: number;
  lng: number;
}

const withCity = (address: string, city?: string) =>
  city && !address.toLowerCase().includes(city.toLowerCase())
    ? `${address}, ${city}`
    : address;

export function useRouteDistance(itineraryList: string[]) {
  const { control, setValue } = useFormContext<LeadFormData>();

  const [pickupAddress, pickupcity, multiplepickup, multipledrop, dropAddress, dropcity, serviceType, km] =
    useWatch({
      control,
      name: ["pickupAddress", "pickupcity", "multiplepickup", "multipledrop", "dropAddress", "dropcity", "serviceType", "km"],
    });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unresolved, setUnresolved] = useState<string[]>([]);
  const [points, setPoints] = useState<RoutePoint[]>([]);
  const [polyline, setPolyline] = useState<string | null>(null);
  const [kmLocked, setKmLocked] = useState(false);
  const [tick, setTick] = useState(0);
  const lockedRef = useRef(false);

  const isManualService = !!serviceType && MANUAL_KM_SERVICES.includes(serviceType);
  const isOneWay = serviceType === "One Way";

  // Route order: pickup -> additional pickups -> itinerary -> additional drops -> drop
  const route = [
    pickupAddress?.trim() ? withCity(pickupAddress.trim(), pickupcity) : "",
    ...splitAddresses(multiplepickup).map((a) => withCity(a, pickupcity)),
    ...itineraryList,
    ...(isOneWay
      ? []
      : [
          ...splitAddresses(multipledrop).map((a) => withCity(a, dropcity)),
          dropAddress?.trim() ? withCity(dropAddress.trim(), dropcity) : "",
        ]),
  ].filter(Boolean);

  const hasPickup = !!pickupAddress?.trim();
  const routeKey = JSON.stringify(route);

  // Clearing KM (or a form reset) removes the manual lock
  useEffect(() => {
    if (km === "" || km == null) {
      lockedRef.current = false;
      setKmLocked(false);
    }
  }, [km]);

  useEffect(() => {
    const pts: string[] = JSON.parse(routeKey);

    if (isManualService || !hasPickup || pts.length < 2) {
      setPoints([]);
      setPolyline(null);
      setUnresolved([]);
      setError(null);
      setLoading(false);
      return;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await axiosInstance.post(
          "/lead/route-distance",
          { points: pts },
          { signal: ctrl.signal },
        );
        const d = res.data.data;
        setPoints(d.points ?? []);
        setPolyline(d.polyline ?? null);
        setUnresolved(d.unresolved ?? []);
        if (d.distanceKm != null && !lockedRef.current) {
          setValue("km", String(Math.round(d.distanceKm)), { shouldDirty: true });
        }
      } catch (e: any) {
        if (e?.code === "ERR_CANCELED") return;
        setError(e?.response?.data?.message || "Could not calculate distance");
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 800);

    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [routeKey, hasPickup, isManualService, tick, setValue]);

  const markManual = () => {
    lockedRef.current = true;
    setKmLocked(true);
  };

  const recalculate = () => {
    lockedRef.current = false;
    setKmLocked(false);
    setTick((t) => t + 1);
  };

  return {
    loading,
    error,
    unresolved,
    points,
    polyline,
    kmLocked,
    isManualService,
    markManual,
    recalculate,
  };
}