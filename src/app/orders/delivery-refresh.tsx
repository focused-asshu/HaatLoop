"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function DeliveryRefresh() {
  const router = useRouter();
  useEffect(() => {
    function refresh() {
      if (
        document.visibilityState === "visible" &&
        !document.querySelector("details[open], textarea:focus")
      )
        router.refresh();
    }
    const interval = window.setInterval(refresh, 60000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [router]);
  return (
    <p>
      Delivery status checks every minute while this page is visible. Checks
      pause while you have a form open.
    </p>
  );
}
