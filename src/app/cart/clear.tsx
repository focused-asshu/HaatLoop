"use client";
import { useEffect } from "react";
import { clearPlaced } from "./basket";

export function ClearCart({ requestId }: { requestId: string }) {
  useEffect(() => {
    clearPlaced(requestId);
  }, [requestId]);
  return null;
}
