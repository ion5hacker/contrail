import { useQuery } from "@tanstack/react-query";
import type { DistanceUnit } from "../lib/geo";
import { fetchProfile } from "./profile";

export const useProfile = () => useQuery({ queryKey: ["profile"], queryFn: fetchProfile });

export function useUnit(): DistanceUnit {
  return useProfile().data?.distance_unit === "mi" ? "mi" : "km";
}
