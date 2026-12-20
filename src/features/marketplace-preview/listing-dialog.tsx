"use client";
import { useEffect, useRef, useState } from "react";
import { Produce } from "@/components/brand/produce";
import { formatINR } from "@/lib/currency";
import type { DemoListing } from "./types";

export function ListingDialog({
  listing,
  onClose,
}: {
  listing: DemoListing | null;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (listing && dialog.current && !dialog.current.open) {
      dialog.current.showModal();
      close.current?.focus();
    }
  }, [listing]);
  return (
    <dialog
      ref={dialog}
      className="listing-dialog"
      aria-labelledby="detail-title"
      aria-describedby="detail-notice"
      onClose={onClose}
    >
      {listing && (
        <>
          <div className="dialog-top">
            <span className="eyebrow">Demo listing · Illustrative</span>
            <button
              ref={close}
              type="button"
              className="dialog-close"
              onClick={() => dialog.current?.close()}
            >
              Close <span aria-hidden="true">×</span>
            </button>
          </div>
          <div className="detail-layout">
            <div className="detail-art">
              <Produce kind={listing.illustration} />
              <p>
                {listing.vendor} · Demo distance {listing.distanceKm} km
              </p>
            </div>
            <div>
              <h2 id="detail-title">{listing.name}</h2>
              <p className="detail-condition">{listing.condition}</p>
              <p className="detail-price">
                {formatINR(listing.pricePaise)} <span>/ {listing.unit}</span>
              </p>
              <p className="safety-note">
                Illustrative asking price, not a market rate.
              </p>
              <dl className="detail-facts">
                <div>
                  <dt>Demo quantity</dt>
                  <dd>
                    {listing.quantity} {listing.unit}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
          <MethodPreview key={listing.id} listing={listing} />
          <p id="detail-notice" className="demo-notice">
            This is demo content, not live stock. No real vendor or pickup
            address is provided. Nothing can be reserved or paid for here.
          </p>
        </>
      )}
    </dialog>
  );
}

function MethodPreview({ listing }: { listing: DemoListing }) {
  const [method, setMethod] = useState<"pickup" | "delivery">("pickup");
  return (
    <fieldset className="method-preview">
      <legend>Compare demo options</legend>
      <div className="method-options">
        {(["pickup", "delivery"] as const).map((option) => (
          <label key={option}>
            <input
              type="radio"
              name="demo-method"
              checked={method === option}
              onChange={() => setMethod(option)}
            />
            {option === "pickup" ? "Stall pickup" : "Home delivery"}
          </label>
        ))}
      </div>
      <p aria-live="polite">
        {method === "pickup" ? (
          <>
            Reserve for pickup between{" "}
            <strong>
              {listing.pickupStart}–{listing.pickupEnd}
            </strong>{" "}
            and pay the vendor directly at the stall.
          </>
        ) : (
          <>
            Estimated arrival{" "}
            <strong>
              {listing.deliveryStart}–{listing.deliveryEnd}
            </strong>
            . Sample delivery fee{" "}
            <strong>{formatINR(listing.deliveryFeePaise)}</strong> per order.
            Coverage would depend on your area.
          </>
        )}
      </p>
    </fieldset>
  );
}
