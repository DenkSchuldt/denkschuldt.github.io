"use client";

import { useEffect, useRef, useState } from "react";

import type { IncursionArtwork } from "./poemIncursions";

interface Props {
  imageUrl: string;
  title: string;
  artwork: readonly IncursionArtwork[];
}

export function PoemFractureArtwork({ imageUrl, title, artwork }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);
  const hasIncursions = artwork.length > 0;

  useEffect(() => {
    const root = rootRef.current;
    if (!root || !hasIncursions) return;
    const observer = new IntersectionObserver(([entry]) => setIsVisible(entry.isIntersecting));
    observer.observe(root);
    return () => observer.disconnect();
  }, [hasIncursions]);

  if (!hasIncursions) {
    return (
      <img
        className="poem-reader-image"
        src={imageUrl}
        alt={`Artwork for ${title}`}
        loading="lazy"
      />
    );
  }

  return (
    <div className="poem-fracture-artwork" ref={rootRef} data-visible={isVisible}>
      <img
        className="poem-reader-image"
        src={imageUrl}
        alt={`Artwork for ${title}`}
        loading="lazy"
      />
      <span className="fracture-portrait" aria-hidden="true">
        {artwork.map((layer) => (
          <PoemArtworkLayer key={layer.slug} layer={layer} />
        ))}
      </span>
    </div>
  );
}

function PoemArtworkLayer({ layer }: { layer: IncursionArtwork }) {
  const [hasAppeared, setHasAppeared] = useState(layer.active);
  const [isLoaded, setIsLoaded] = useState(false);
  if (layer.active && !hasAppeared) setHasAppeared(true);
  if (!hasAppeared) return null;

  return (
    <span
      className="poem-fracture-artwork-slot"
      data-source={layer.slug}
      data-active={layer.active}
      data-loaded={isLoaded}
    >
      <span className={`fracture-portrait-layer fracture-portrait-${layer.mask}`}>
        <img
          className="fracture-portrait-image"
          src={layer.imageUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setIsLoaded(true)}
        />
      </span>
    </span>
  );
}
