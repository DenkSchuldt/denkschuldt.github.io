"use client";

import { useEffect, useId, useRef, useState } from "react";

import { NOW_PLAYING_TRACK } from "../../content/phone";
import { withSceneBasePath } from "../camera/sceneRoutes";
import { solveHomography } from "../homography";
import { REALITIES } from "../reality/RealityProvider";
import { useRealityHold } from "./useRealityHold";
import { FracturePortraitLayers } from "./FracturePortraitLayers";
import { useWorkingSetStore } from "../runtime/working-set";

import type { ScreenProjectionRef } from "../screenProjection";
import type { Reality } from "../reality";

const SCREEN_LOGICAL_WIDTH = 390;
const SCREEN_LOGICAL_HEIGHT = 806;
const REALITY_DIALOG_EXIT_MS = 200;

export interface PhoneLatestPoem {
  slug: string;
  title: string;
  date: string;
}

function useLockScreenClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let interval: number | undefined;
    const msUntilNextMinute = 60_000 - (Date.now() % 60_000);
    const timeout = window.setTimeout(() => {
      setNow(new Date());
      interval = window.setInterval(() => setNow(new Date()), 60_000);
    }, msUntilNextMinute);
    return () => {
      window.clearTimeout(timeout);
      if (interval !== undefined) window.clearInterval(interval);
    };
  }, []);
  return {
    time: now.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
      hour12: false,
    }),
    date: now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" }),
  };
}

function formatPoetryTimestamp(dateValue: string) {
  const published = new Date(`${dateValue}T00:00:00`);
  if (Number.isNaN(published.getTime())) return "";
  const days = Math.floor((Date.now() - published.getTime()) / 86_400_000);
  if (days <= 0) return "now";
  if (days === 1) return "1d";
  if (days < 7) return `${days}d`;
  return published.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function PoetryIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <path
        d="M4 16 12.7 7.3a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.8 5.5 14.5 9.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function MusicIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <path
        d="M8.6 15V4.8L16.6 3v10"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="6" cy="15" r="2.6" fill="currentColor" />
      <circle cx="14" cy="13" r="2.6" fill="currentColor" />
    </svg>
  );
}

function RealityIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
      <circle cx="10" cy="10" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="10" cy="10" r="2.3" fill="currentColor" />
    </svg>
  );
}

function NotificationCardContent({
  icon,
  label,
  timestamp,
  primary,
  secondary,
}: {
  icon: React.ReactNode;
  label: string;
  timestamp?: string;
  primary: string;
  secondary?: string;
}) {
  return (
    <>
      <span className="denkos-notification-icon" aria-hidden="true">
        {icon}
      </span>
      <span className="denkos-notification-body">
        <span className="denkos-notification-row">
          <span className="denkos-notification-label">{label}</span>
          {timestamp && <span className="denkos-notification-timestamp">{timestamp}</span>}
        </span>
        <span className="denkos-notification-primary">{primary}</span>
        {secondary && <span className="denkos-notification-secondary">{secondary}</span>}
      </span>
    </>
  );
}

function NotificationCard({
  className,
  icon,
  label,
  timestamp,
  primary,
  secondary,
  onSelect,
  href,
}: {
  className: string;
  icon: React.ReactNode;
  label: string;
  timestamp?: string;
  primary: string;
  secondary?: string;
  onSelect?: () => void;
  href?: string;
}) {
  const content = (
    <NotificationCardContent
      icon={icon}
      label={label}
      timestamp={timestamp}
      primary={primary}
      secondary={secondary}
    />
  );
  if (href)
    return (
      <a
        className={`denkos-notification ${className}`}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
      >
        {content}
      </a>
    );
  return (
    <button
      type="button"
      className={`denkos-notification ${className}`}
      onClick={onSelect}
      disabled={!onSelect}
    >
      {content}
    </button>
  );
}

export function PhoneOverlay({
  visible,
  projectionRef,
  latestPoem,
  poemsLoading,
  onOpenPoetry,
  activeReality,
  onSelectReality,
}: {
  visible: boolean;
  projectionRef: ScreenProjectionRef;
  latestPoem: PhoneLatestPoem | null;
  poemsLoading: boolean;
  onOpenPoetry: () => void;
  activeReality: Reality;
  onSelectReality: (id: Reality["id"]) => void;
}) {
  const workingSet = useWorkingSetStore();
  const overlayRef = useRef<HTMLElement | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const dialogExitTimer = useRef<number | undefined>(undefined);
  const activeRealityButtonRef = useRef<HTMLButtonElement | null>(null);
  const dialogTitleId = useId();
  const shellRef = useRef<HTMLDivElement | null>(null);
  const [present, setPresent] = useState(visible);
  const { time, date } = useLockScreenClock();
  const hold = useRealityHold(visible);

  useEffect(() => {
    workingSet.resourceEvent("prepare-end", "phone-overlay", {
      status: "resident",
      cache: "browser",
      detail: "lazy module/component mounted",
    });
    return () =>
      workingSet.resourceEvent("release", "phone-overlay", {
        status: "released",
        cache: "browser",
        detail: "component unmounted; JavaScript module remains in browser module cache",
        evidence: ["unmounted", "references-released", "browser-memory-unverified"],
      });
  }, [workingSet]);

  useEffect(() => {
    if (visible) {
      setPresent(true);
      return;
    }
    window.clearTimeout(dialogExitTimer.current);
    dialogRef.current?.close();
    dialogRef.current?.classList.remove("is-closing");
    const timer = window.setTimeout(() => setPresent(false), 480);
    return () => window.clearTimeout(timer);
  }, [visible]);

  useEffect(() => () => window.clearTimeout(dialogExitTimer.current), []);

  useEffect(() => {
    if (!visible) return;
    const source = [
      { x: 0, y: 0 },
      { x: SCREEN_LOGICAL_WIDTH, y: 0 },
      { x: SCREEN_LOGICAL_WIDTH, y: SCREEN_LOGICAL_HEIGHT },
      { x: 0, y: SCREEN_LOGICAL_HEIGHT },
    ];
    const update = () => {
      const shell = shellRef.current,
        projection = projectionRef.current;
      if (shell && projection) {
        const transform = solveHomography(source, projection.points);
        if (transform) {
          shell.style.transform = transform;
          overlayRef.current?.style.setProperty("--denkos-screen-transform", transform);
          shell.style.visibility = "visible";
        }
      }
    };
    update();
    return projectionRef.subscribe(update);
  }, [projectionRef, visible, present]);

  const openRealityDialog = () => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open || !hold.permitsSelector()) return;
    dialog.classList.remove("is-closing");
    dialog.showModal();
    activeRealityButtonRef.current?.focus({ preventScroll: true });
  };

  const finishRealityDialogClose = () => {
    window.clearTimeout(dialogExitTimer.current);
    dialogExitTimer.current = undefined;
    dialogRef.current?.close();
    dialogRef.current?.classList.remove("is-closing");
  };

  const closeRealityDialog = () => {
    const dialog = dialogRef.current;
    if (!dialog?.open || dialog.classList.contains("is-closing")) return false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishRealityDialogClose();
      return true;
    }

    dialog.classList.add("is-closing");
    // Keep the native modal in the top layer until its exit animation completes.
    dialogExitTimer.current = window.setTimeout(finishRealityDialogClose, REALITY_DIALOG_EXIT_MS);
    return true;
  };

  if (!present) return null;

  const wallpaperStyle =
    !hold.fracture && activeReality.phoneWallpaper
      ? { "--denkos-wallpaper": `url("${withSceneBasePath(activeReality.phoneWallpaper)}")` }
      : undefined;
  const poetrySecondary = latestPoem ? `“${latestPoem.title}”` : null;

  return (
    <section
      ref={overlayRef}
      className={`denkos-lockscreen${visible ? "" : " is-exiting"}`}
      aria-hidden={!visible}
    >
      <div
        ref={shellRef}
        className={`denkos-lockscreen-shell${hold.fracture ? " is-fractured" : ""}`}
        style={{
          ...wallpaperStyle,
          width: SCREEN_LOGICAL_WIDTH,
          height: SCREEN_LOGICAL_HEIGHT,
          visibility: "hidden",
        }}
      >
        {hold.fracture && (
          <FracturePortraitLayers subject="phone" base="/phone/pinscher-wallpaper.jpeg" />
        )}
        <header className="denkos-lockscreen-header">
          <p className="denkos-lockscreen-time">{time}</p>
          <p className="denkos-lockscreen-date">{date}</p>
        </header>
        <div className="denkos-notification-list">
          {poemsLoading && !latestPoem ? (
            <div className="denkos-notification denkos-notification-loading" aria-hidden="true">
              <span className="denkos-notification-icon">
                <PoetryIcon />
              </span>
              <span className="denkos-notification-body">
                <span className="denkos-notification-row">
                  <span className="denkos-notification-label">Poetry</span>
                </span>
                <span className="denkos-notification-primary denkos-notification-placeholder">
                  Loading latest poem…
                </span>
              </span>
            </div>
          ) : (
            latestPoem && (
              <NotificationCard
                className="denkos-notification-poetry"
                icon={<PoetryIcon />}
                label="Poetry"
                timestamp={formatPoetryTimestamp(latestPoem.date)}
                primary="New poem published"
                secondary={poetrySecondary ?? undefined}
                onSelect={onOpenPoetry}
              />
            )
          )}
          <NotificationCard
            className="denkos-notification-music"
            icon={<MusicIcon />}
            label="Music"
            primary="Now Playing"
            secondary={`${NOW_PLAYING_TRACK.title} — ${NOW_PLAYING_TRACK.artist}`}
            href={NOW_PLAYING_TRACK.url}
          />
          <button
            type="button"
            aria-disabled={Boolean(hold.fracture)}
            aria-haspopup="dialog"
            className={`denkos-notification denkos-notification-reality${hold.holding ? " is-holding" : ""}${hold.fracture ? " denkos-fracture-status" : ""}`}
            onClick={openRealityDialog}
            onContextMenu={(event) => event.preventDefault()}
            {...hold.button}
          >
            <NotificationCardContent
              icon={<RealityIcon />}
              label="Workspace"
              primary={hold.fracture ? "Error de realidad" : `Reality: ${activeReality.label}`}
              secondary={hold.fracture ? undefined : "Change reality"}
            />
          </button>
          <span className="denkos-fracture-announcement" role="status">
            {hold.fracture && "Error de realidad"}
          </span>
        </div>
        {hold.fracture && (
          <svg className="denkos-fracture-glass" viewBox="0 0 390 806" aria-hidden="true">
            <path
              d="M138 686 159 663 148 627 168 595 162 557 185 508 176 466 219 400
              224 365 266 311 255 271 287 241 294 192 327 151
              M148 627 112 609 84 570 47 544 31 502 4 481
              M138 686 101 699 78 727 44 728 19 765 0 776
              M138 686 172 707 184 758 219 773 228 806
              M159 663 201 657 225 633 273 616 292 579 344 561 390 568
              M219 400 187 364 133 351 97 307 52 293 36 229 0 193
              M168 595 197 567 221 535 265 546 292 579
              M224 365 254 385 282 380 318 413 360 416 390 445"
            />
          </svg>
        )}
        <p className="denkos-lockscreen-wordmark" aria-hidden="true">
          denkOS
        </p>
      </div>
      <dialog
        ref={dialogRef}
        className="denkos-reality-dialog"
        aria-labelledby={dialogTitleId}
        style={{ width: SCREEN_LOGICAL_WIDTH, height: SCREEN_LOGICAL_HEIGHT }}
        onKeyDown={(event) => event.stopPropagation()}
        onCancel={(event) => {
          event.preventDefault();
          closeRealityDialog();
        }}
        onAnimationEnd={(event) => {
          if (event.animationName === "denkos-reality-card-out") finishRealityDialogClose();
        }}
      >
        <div className="denkos-reality-card">
          <header className="denkos-reality-heading">
            <h2 id={dialogTitleId}>Reality</h2>
            <p>Choose a reality for DenkOS.</p>
          </header>
          {REALITIES.map(({ id, label }) => (
            <button
              key={id}
              ref={activeReality.id === id ? activeRealityButtonRef : undefined}
              type="button"
              className="denkos-reality-option"
              aria-pressed={activeReality.id === id}
              onClick={() => {
                if (closeRealityDialog()) onSelectReality(id);
              }}
            >
              {label}
              {activeReality.id === id && <span aria-hidden="true">✓</span>}
            </button>
          ))}
          <button
            type="button"
            className="denkos-reality-option denkos-reality-cancel"
            onClick={closeRealityDialog}
          >
            Cancel
          </button>
        </div>
      </dialog>
    </section>
  );
}
