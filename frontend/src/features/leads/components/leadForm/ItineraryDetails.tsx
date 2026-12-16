"use client";

import React from "react";
import dynamic from "next/dynamic";
import { useFormContext } from "react-hook-form";
import { FileText, GripVertical, X } from "lucide-react";
import { OCCASION_OPTIONS } from "../../types/Editleads/editleaddata";
import SubCard from "./SubCard";
import FormField, { inputClass, labelClass, statInputClass } from "./FormField";
import { AddressAutocomplete } from "./AddressFields";
import { useRouteDistance } from "./useRouteDistance";
import type { LeadFormData } from "./schema";

const RouteMap = dynamic(() => import("./RouteMap"), { ssr: false });

interface ItineraryDetailsProps {
  itineraryList: string[];
  currentItinerary: string;
  setCurrentItinerary: (value: string) => void;
  onAdd: () => void;
  onRemove: (index: number) => void;
  onReorder: (from: number, to: number) => void;
}

const ItineraryDetails: React.FC<ItineraryDetailsProps> = ({
  itineraryList,
  currentItinerary,
  setCurrentItinerary,
  onAdd,
  onRemove,
  onReorder,
}) => {
  const {
    register,
    watch,
    formState: { errors },
  } = useFormContext<LeadFormData>();

  const { loading, error, unresolved, points, polyline, kmLocked, isManualService, markManual, recalculate } =
  useRouteDistance(itineraryList);

  const kmField = register("km");
  const serviceType = watch("serviceType");

  return (
    <SubCard title="Itinerary Details">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormField label="Add Itinerary" icon={FileText} iconClassName="text-purple-600">
          <AddressAutocomplete
            value={currentItinerary}
            onChange={setCurrentItinerary}
            onEnter={onAdd}
            placeholder="Enter a stop and press Enter"
            inputClassName={inputClass}
          />
        </FormField>

        <div>
          <label className={labelClass}>Added Itineraries ({itineraryList.length}/25)</label>
          <div className="flex flex-wrap gap-2 overflow-y-auto max-h-32">
            {itineraryList.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center gap-1 px-2 py-1 text-sm text-purple-800 bg-purple-100 rounded cursor-move"
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", idx.toString())}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const draggedIdx = parseInt(e.dataTransfer.getData("text/plain"));
                  if (draggedIdx !== idx) onReorder(draggedIdx, idx);
                }}
              >
                <GripVertical size={14} className="text-purple-600" />
                <span>{item}</span>
                <button type="button" onClick={() => onRemove(idx)} className="text-red-500 hover:text-red-700">
                  <X size={14} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 mt-4 md:grid-cols-4">
        <div>
          <label className={labelClass}>Actual KM</label>
          <div className="relative max-w-[180px]">
            <input
              type="number"
              {...kmField}
              onChange={(e) => {
                kmField.onChange(e);
                markManual();
              }}
              className={`${statInputClass} bg-purple-600 pl-6 pr-10`}
              placeholder="Total KM"
            />
            <span className="absolute left-2 top-1/2 -translate-y-1/2 text-white pointer-events-none">📍</span>
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-white font-bold pointer-events-none">KM</span>
          </div>
          {errors.km && <p className="mt-1 text-sm text-red-500">{errors.km.message}</p>}
        </div>

        <FormField label="Occasion Type" icon={FileText} iconClassName="text-green-600">
          <select {...register("occasion")} className={inputClass}>
            <option value="">Select Occasion Type</option>
            {OCCASION_OPTIONS.map((occasion) => (
              <option key={occasion} value={occasion}>
                {occasion}
              </option>
            ))}
          </select>
        </FormField>

        <div className="md:col-span-2 text-sm space-y-1">
          {isManualService && <p className="text-gray-600">KM is entered manually for {serviceType}.</p>}
          {loading && <p className="text-purple-700">Calculating route distance...</p>}
          {error && <p className="text-red-600">{error}</p>}
          {unresolved.length > 0 && (
            <p className="text-amber-700">
              Could not locate: {unresolved.join("; ")}. Skipped in the distance. Edit the address or enter KM manually.
            </p>
          )}
          {kmLocked && !isManualService && (
            <p className="text-gray-600">KM was edited manually, so route changes will not overwrite it.</p>
          )}
          {!isManualService && (
            <button
              type="button"
              onClick={recalculate}
              className="px-3 py-1 text-white bg-purple-600 rounded-md hover:bg-purple-700"
            >
              Recalculate from route
            </button>
          )}
        </div>
      </div>

     {points.length >= 2 && (
  <div className="mt-4">
    <RouteMap points={points} polyline={polyline} />
    {!polyline && (
      <p className="mt-1 text-xs text-gray-500">
        Straight-line preview only. The KM figure is the driving distance.
      </p>
    )}
  </div>
)}
    </SubCard>
  );
};

export default ItineraryDetails;