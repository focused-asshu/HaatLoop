"use client";

import Image from "next/image";
import Link from "next/link";
import { add, useBasket } from "../cart/basket";
import { useRef, useState } from "react";
import type { LiveListing } from "@/lib/accounts/listings";
import { formatINR } from "@/lib/currency";
import styles from "./live-market.module.css";
import { distanceLabel, hasPin, kilometres, type Point } from "./nearby";

const categories = {
  all: "All produce",
  vegetables: "Vegetables",
  fruit: "Fruit",
  herbs: "Herbs",
  other: "Other",
};

function cityName(item: LiveListing) {
  return [item.city, item.state].map((part) => part.trim()).join(", ");
}

function placeKey(name: string) {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

function places(names: string[]) {
  const unique = new Map<string, string>();
  for (const name of names) {
    const key = placeKey(name);
    if (key && !unique.has(key)) unique.set(key, name.trim());
  }
  return [...unique].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

export function LiveMarket({ items }: { items: LiveListing[] }) {
  const cart = useBasket();
  const [notice, setNotice] = useState<{ id: string; message: string } | null>(
    null,
  );
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [method, setMethod] = useState("all");
  const [city, setCity] = useState("");
  const [market, setMarket] = useState("");
  const [origin, setOrigin] = useState<Point | null>(null);
  const [radius, setRadius] = useState("");
  const [locationStatus, setLocationStatus] = useState("");
  const [pending, setPending] = useState(false);
  const request = useRef(0);
  function clearLocation() {
    request.current++;
    setPending(false);
    setOrigin(null);
    setRadius("");
    setLocationStatus("");
  }
  function locate() {
    const id = ++request.current;
    setPending(true);
    setLocationStatus("Finding your location…");
    function unavailable() {
      if (id !== request.current) return;
      setPending(false);
      setLocationStatus(
        "Location unavailable. Check location permissions or choose a city and market below.",
      );
    }
    try {
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
          if (id !== request.current) return;
          if (!hasPin(coords)) return unavailable();
          setPending(false);
          setOrigin({ latitude: coords.latitude, longitude: coords.longitude });
          setLocationStatus(
            "Nearest stalls first · Straight-line estimates across loaded listings. Stalls without pins appear last and are excluded from radius filters.",
          );
        },
        unavailable,
        { timeout: 12000, maximumAge: 30000, enableHighAccuracy: true },
      );
    } catch {
      unavailable();
    }
  }
  const cities = places(items.map(cityName));
  const local = city
    ? items.filter((item) => placeKey(cityName(item)) === city)
    : items;
  const markets = places(local.map((item) => item.market));
  const search = useRef<HTMLInputElement>(null);
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = local.filter((item) => {
    if (market && placeKey(item.market) !== market) return false;
    if (category !== "all" && item.category !== category) return false;
    if (
      (method === "pickup" && !item.pickup) ||
      (method === "delivery" && !item.delivery)
    )
      return false;
    const text = [
      item.name,
      item.stall_name,
      item.market,
      item.city,
      item.state,
      item.category,
    ]
      .join(" ")
      .toLowerCase();
    return terms.every((term) => text.includes(term));
  });
  const results = matches
    .map((item) => ({
      item,
      distance: origin && hasPin(item) ? kilometres(origin, item) : Infinity,
    }))
    .filter(({ distance }) => !radius || distance <= Number(radius));
  if (origin) results.sort((a, b) => a.distance - b.distance);
  function reset() {
    clearLocation();
    setQuery("");
    setCategory("all");
    setMethod("all");
    setCity("");
    setMarket("");
    search.current?.focus();
  }
  return (
    <section
      className="preview-section marketplace-browser"
      aria-labelledby="marketplace-heading"
    >
      <div className="container">
        <div className="preview-controls">
          <div className="actions">
            <Link href="/cart" prefetch={false} className="button">
              View cart
              {cart?.lines.length
                ? " (" +
                  cart.lines.reduce((sum, line) => sum + line.quantity, 0) +
                  ")"
                : ""}
            </Link>
            <span>One stall per order · Pay at handoff</span>
          </div>
          {items.some(hasPin) && (
            <div className={styles.nearby}>
              <button
                type="button"
                className="text-link"
                onClick={origin || pending ? clearLocation : locate}
              >
                {origin
                  ? "Clear location"
                  : pending
                    ? "Cancel location request"
                    : "Use my location"}
              </button>
              {origin && (
                <label>
                  Distance
                  <select
                    value={radius}
                    onChange={(event) => setRadius(event.target.value)}
                  >
                    <option value="">Any distance</option>
                    {[1, 3, 5, 10, 25].map((km) => (
                      <option key={km} value={km}>
                        Within {km} km
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <p aria-live="polite">
                {locationStatus ||
                  "Sort nearby stalls using a one-time location check. Your position stays on this device."}
              </p>
            </div>
          )}
          <div className="search-sort">
            <label>
              Stall city
              <select
                value={city}
                onChange={(event) => {
                  setCity(event.target.value);
                  setMarket("");
                }}
              >
                <option value="">All cities</option>
                {cities.map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Local market
              <select
                value={market}
                onChange={(event) => setMarket(event.target.value)}
              >
                <option value="">All markets</option>
                {markets.map(([key, name]) => (
                  <option key={key} value={key}>
                    {name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Search produce, stalls or places
              <input
                type="search"
                ref={search}
                value={query}
                placeholder="Try tomatoes or a market name"
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <label>
              How to get it
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value)}
              >
                <option value="all">Any option</option>
                <option value="pickup">Stall pickup</option>
                <option value="delivery">Home delivery</option>
              </select>
            </label>
          </div>
          <fieldset className="filter-chips">
            <legend className="sr-only">Produce category</legend>
            {Object.entries(categories).map(([key, label]) => (
              <button
                key={key}
                aria-pressed={category === key}
                onClick={() => setCategory(key)}
              >
                {label}
              </button>
            ))}
          </fieldset>
          <div className="filter-help">
            <p role="status">
              {results.length} of {items.length}{" "}
              {items.length === 1 ? "item" : "items"}
            </p>
            <button className="text-link reset-link" onClick={reset}>
              Reset all
            </button>
          </div>
        </div>
        {results.length ? (
          <div className={`listing-grid ${styles.grid}`}>
            {results.map(({ item, distance }) => (
              <article key={item.id} className="listing-ticket">
                {item.photo && (
                  <div className="listing-art">
                    <Image
                      unoptimized
                      fill
                      src={item.photo}
                      alt={item.name}
                      style={{ objectFit: "cover" }}
                    />
                  </div>
                )}
                <div className="listing-body">
                  <p className="eyebrow">{item.category}</p>
                  <h2>{item.name}</h2>
                  <p className="condition">
                    {item.stall_name}
                    <br />
                    {item.market}, {item.city}, {item.state}
                    {origin && (
                      <>
                        <br />
                        <strong>
                          {Number.isFinite(distance)
                            ? distanceLabel(distance)
                            : "Distance unavailable"}
                        </strong>
                      </>
                    )}
                  </p>
                  <div className="listing-price">
                    <strong>
                      {formatINR(item.price_paise)}
                      <small> / {item.unit}</small>
                    </strong>
                  </div>
                  <dl>
                    <div>
                      <dt>Available</dt>
                      <dd>
                        {item.quantity} {item.unit}
                      </dd>
                    </div>
                    <div>
                      <dt>Stall pickup</dt>
                      <dd>{item.pickup ? "Offered" : "Unavailable"}</dd>
                    </div>
                    <div>
                      <dt>Home delivery</dt>
                      <dd>{item.delivery ? "Offered" : "Unavailable"}</dd>
                    </div>
                  </dl>
                  <details>
                    <summary>Stall details</summary>
                    <p>
                      <strong>Hours</strong> {item.hours || "Not provided"}
                    </p>
                    {item.description && <p>{item.description}</p>}
                    <a
                      className={styles.mapLink}
                      href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hasPin(item) ? [item.latitude, item.longitude].join(",") : [item.market, item.city, item.state, "India"].join(", "))}`}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Find market on Google Maps ↗
                    </a>
                    {item.pickup && (
                      <p>
                        <strong>Pickup at {item.stall_name}</strong>
                        <br />
                        {item.market}, {item.city}. Request a time at checkout.
                        Wait for the stall to mark your order ready before you
                        travel. Pay at collection.
                      </p>
                    )}
                  </details>
                  <button
                    type="button"
                    className="button"
                    onClick={() => {
                      const error = add(item);
                      setNotice({
                        id: item.id,
                        message: error ?? "Added to cart.",
                      });
                    }}
                  >
                    Add to cart
                  </button>
                  {notice?.id === item.id && (
                    <p role="status" className={styles.notice}>
                      {notice.message}{" "}
                      <Link className="text-link" prefetch={false} href="/cart">
                        Review cart
                      </Link>
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="empty-state">
            <h2>No items match.</h2>
            <p>Try another market or clear your filters.</p>
            <button className="button" onClick={reset}>
              Reset filters
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
