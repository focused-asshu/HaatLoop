"use client";
import { useRef, useState } from "react";
import Image from "next/image";

export function MarketFilm() {
  const [language, setLanguage] = useState<"english" | "hindi">("english");
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const hindi = language === "hindi";
  return (
    <div className="market-film" id="film">
      <div className="film-screen">
        <video
          ref={player}
          key={language}
          aria-label={
            hindi ? "HaatLoop film in Hindi" : "HaatLoop film in English"
          }
          controls={started}
          playsInline
          preload="none"
          poster="/film/stall.webp"
          onError={() => {
            if (started) setFailed(true);
          }}
        >
          <track
            kind="captions"
            label={hindi ? "हिन्दी" : "English"}
            srcLang={hindi ? "hi" : "en"}
            src={"/film/" + language + ".vtt"}
          />
        </video>
        {!started && (
          <button
            type="button"
            className="film-play"
            aria-label={
              "Play HaatLoop film in " + (hindi ? "Hindi" : "English")
            }
            onClick={() => {
              const video = player.current;
              if (!video) return;
              // Keep a single source assignment so rerenders cannot interrupt play().
              video.src = "/film/" + language + ".mp4";
              setStarted(true);
              video.controls = true;
              video.focus();
              void video.play().catch(() => {
                if (video.error) setFailed(true);
              });
            }}
          >
            <Image alt="" src="/film/stall.webp" unoptimized fill />
            <span className="film-icon">
              <svg
                viewBox="0 0 24 24"
                width="30"
                height="30"
                aria-hidden="true"
              >
                <path d="M6 3L21 12L6 21Z" fill="currentColor" />
              </svg>
            </span>
            <span className="film-time">
              Play film · {hindi ? "1:11" : "1:02"}
            </span>
          </button>
        )}
      </div>
      <div className="film-bar">
        <span>HaatLoop film</span>
        <div role="group" aria-label="Film language">
          {(["english", "hindi"] as const).map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={language === l}
              lang={l === "hindi" ? "hi" : "en"}
              onClick={() => {
                if (l === language) return;
                player.current?.pause();
                setStarted(false);
                setFailed(false);
                setLanguage(l);
              }}
            >
              {l === "english" ? "English" : "हिन्दी"}
            </button>
          ))}
        </div>
      </div>
      {failed && (
        <p role="alert">
          Playback unavailable.{" "}
          <a className="text-link" href={"/film/" + language + ".mp4"}>
            Open the film
          </a>
        </p>
      )}
    </div>
  );
}
