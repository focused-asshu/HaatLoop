"use client";
import { useEffect, useRef } from "react";
import s from "./market-scene.module.css";

export function MarketScene() {
  const art = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const node = art.current;
    if (
      !node ||
      !window.IntersectionObserver ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          node.classList.add(s.play!);
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return (
    <svg
      id="neighbourhood"
      ref={art}
      className={s.scene}
      viewBox="0 0 640 360"
      role="img"
      aria-label="A rider carries a basket of produce from a market stall to a nearby home."
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor="#ffbb59" />
          <stop offset="1" stopColor="#fff2c9" />
        </linearGradient>
        <g id="tree">
          <path d="M0 0v-98" stroke="#164b35" strokeWidth="6" />
          <ellipse cy="-88" rx="27" ry="50" fill="#47855b" />
          <path
            d="M0 -8v-97m0 41 15-22M0-80l-14-16"
            fill="none"
            stroke="#164b35"
            strokeWidth="4"
          />
        </g>
        <g id="wheel">
          <circle r="20" fill="#113b30" />
          <circle r="12" fill="#fff1cd" />
          <path d="M-10 0h20M0-10v20" stroke="#c4915c" strokeWidth="3" />
          <circle r="4" fill="#143f32" />
        </g>
      </defs>
      <path fill="url(#sky)" d="M0 0h640v360H0z" />
      <circle className={s.sun} cx="329" cy="126" r="71" fill="#fff3c5" />
      <g fill="#fff9dc" className={s.cloud}>
        <path d="M60 66q8-20 32-16 22-49 70-5 24-3 37 21Z" />
        <path d="M398 86q8-16 25-13 20-39 49-2 20-2 29 15Z" />
      </g>
      <path d="M0 175Q120 86 266 175T640 134V270H0Z" fill="#de985c" />
      <path
        d="M0 204h221v-53h39v-24h34v77h16v-34h60v-30h38v35h60v-48h70v70h102v90H0"
        fill="#bd7250"
      />
      <path d="M0 217q159-60 291-5t349-35v106H0" fill="#80a15e" />
      <use href="#tree" x="222" y="260" />
      <use href="#tree" x="450" y="260" />
      <use href="#tree" x="624" y="250" />
      <path d="M0 249h640v111H0z" fill="#edd4a0" />
      <path d="M0 270h640v58H0z" fill="#657065" />
      <path
        d="M0 300h640"
        stroke="#fff3cb"
        strokeWidth="3"
        strokeDasharray="25 22"
      />
      <g transform="translate(22 115)">
        <path fill="#123f32" d="M10 18h153v129H10z" />
        <path fill="#fff1cf" d="M18 30h137v69H18z" />
        {Array.from({ length: 7 }, (_, i) => (
          <path
            key={i}
            d={`M${i * 25} 0h25v38a12.5 12.5 0 0 1-25 0Z`}
            fill={i % 2 ? "#fff4db" : "#258057"}
          />
        ))}
        {(["tomato", "greens", "lemon"] as const).map((v, i) => (
          <use
            key={v}
            href={"/produce.svg#" + v}
            x={12 + i * 47}
            y="51"
            width="55"
            height="50"
          />
        ))}
        <path fill="#efaf50" d="M1 93h171v10H1zM22 112h130v24H22z" />
      </g>
      <g transform="translate(483 100)">
        <path fill="#fff2cd" d="M0 51 62 0l62 51v110H0z" />
        <path
          fill="none"
          stroke="#974732"
          strokeWidth="13"
          strokeLinejoin="round"
          d="M-10 61 62 0l72 61"
        />
        <path
          fill="#194b39"
          d="M15 161V99a20 20 0 0 1 40 0v62zm54-82h40v41H69z"
        />
        <path className={s.light} fill="#ffd273" d="M74 84h30v31H74z" />
        <path stroke="#194b39" strokeWidth="4" d="M89 84v31M74 99h30" />
        <circle cx="47" cy="126" r="3" fill="#ffbd46" />
      </g>
      <g transform="translate(402 293)">
        <g className={s.ride}>
          <ellipse cx="0" cy="20" rx="92" ry="7" fill="#193c3244" />
          {[-48, 48].map((x) => (
            <g key={x} transform={"translate(" + x + " 0)"}>
              <g className={s.spin}>
                <use href="#wheel" />
              </g>
            </g>
          ))}
          <g className={s.bob}>
            <path
              d="M-76-4q0-36 29-36h37l17 29h17l9-38 15-3 13 32q-27-1-33 20h-95z"
              fill="#ef6846"
            />
            <path
              d="M-58-41h50M43-40l-7-22H21"
              fill="none"
              stroke="#183d32"
              strokeWidth="8"
              strokeLinecap="round"
            />
            <circle cx="48" cy="-47" r="8" fill="#fff4cb" />
            <path
              d="M-26-48h32l7 29h10"
              fill="none"
              stroke="#153e34"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <path d="M-36-53q0-47 26-44l12 44z" fill="#ffbb36" />
            <path
              d="M-13-82 3-61h21"
              stroke="#944630"
              strokeWidth="10"
              strokeLinecap="round"
              fill="none"
            />
            <circle cx="-10" cy="-104" r="15" fill="#91422f" />
            <path d="M-28-103q-1-30 23-22 10 3 12 16h-22v10z" fill="#144a37" />
            <use
              href="/produce.svg#greens"
              x="-93"
              y="-94"
              width="52"
              height="50"
            />
            <use
              href="/produce.svg#tomato"
              x="-72"
              y="-86"
              width="36"
              height="35"
            />
            <path d="M-90-65h51l-5 24h-41z" fill="#154b36" />
            <path d="M-85-58h42m-40 8h38" stroke="#f9c768" strokeWidth="3" />
          </g>
        </g>
      </g>
    </svg>
  );
}
