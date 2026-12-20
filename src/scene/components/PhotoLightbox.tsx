"use client";

import { useEffect, useRef } from "react";

import { PUBLIC_LINKS } from "../../content/links";
import { withSceneBasePath } from "../camera/sceneRoutes";
import { useActiveReality, useRealityFracture } from "../reality";
import { FracturePortraitLayers } from "./FracturePortraitLayers";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function PhotoLightbox({ open, onClose }: Props) {
  const fracture = useRealityFracture();
  const activePhoto = useActiveReality(({ aboutPhoto }) => aboutPhoto ?? "/me.jpeg");
  const photo = withSceneBasePath(fracture ? "/me.jpeg" : activePhoto);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => panelRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    const panel = panelRef.current;
    panel?.addEventListener("keydown", handleKeyDown);
    return () => panel?.removeEventListener("keydown", handleKeyDown);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <section
      className="certificate-gallery-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Photo"
    >
      <div className="certificate-gallery-panel" ref={panelRef} tabIndex={-1}>
        <header className="certificate-gallery-header">
          <div>
            <p className="certificate-gallery-kicker">About me</p>
          </div>
          <button
            type="button"
            className="certificate-gallery-close"
            onClick={onClose}
            aria-label="Close photo"
            title="Close photo (ESC)"
          >
            <span aria-hidden="true">ESC</span>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>
        <div className="photo-lightbox-content">
          <figure className="certificate-gallery-figure">
            <a
              href={photo}
              target="_blank"
              rel="noopener noreferrer"
              className="certificate-gallery-image-link photo-lightbox-artwork"
              aria-label="Open photo in a new tab"
            >
              <img
                src={photo}
                alt="Denny outdoors"
                className="certificate-gallery-image"
                loading="eager"
                decoding="async"
              />
              {fracture && <FracturePortraitLayers subject="about" base="/me.jpeg" />}
            </a>
            <figcaption className="certificate-gallery-caption">
              <h2>Pinscher and me</h2>
            </figcaption>
          </figure>
          <nav className="photo-lightbox-socials" aria-label="Social media">
            <p className="certificate-gallery-kicker">Find me online</p>
            <ul>
              {PUBLIC_LINKS.map(({ label, href }) => (
                <li key={href}>
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {label}
                    <span aria-hidden="true">↗</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </section>
  );
}
