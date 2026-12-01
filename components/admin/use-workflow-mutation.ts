"use client";
import { createContext, useCallback, useContext } from "react";
import { useMutation } from "convex/react";
import {
  getFunctionName,
  type FunctionArgs,
  type FunctionReference,
  type FunctionReturnType,
} from "convex/server";

export const HistoricalWorkflow = createContext(false);

export function useWorkflowMutation<M extends FunctionReference<"mutation">>(ref: M) {
  const historical = useContext(HistoricalWorkflow);
  const mutate = useMutation(ref);
  return useCallback(
    async (params: FunctionArgs<M>): Promise<FunctionReturnType<M>> => {
      if (!historical) return mutate(params);
      const response = await fetch("/admin/archive-access?operation=write", {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ operation: "write", source: getFunctionName(ref), params }),
      });
      if (!response.ok) throw new Error("The earlier record could not be changed. Check your staff access.");
      return response.json();
    },
    [historical, mutate, ref],
  );
}
