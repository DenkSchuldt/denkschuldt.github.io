type Frame = readonly [scaleX: number, scaleY: number, offsetX: number, offsetY: number];

// Map each illustration back to the original crop, using the face and pet as anchors.
export const PORTRAIT_FRAMES = {
  about: {
    anime: [1.015, 0.97, -0.004, 0.038],
    blueprint: [1.015, 1.025, -0.003, 0.012],
    abyss: [1, 1, 0, 0],
  },
  phone: {
    anime: [1, 0.985, -0.01, 0.003],
    blueprint: [0.9, 1, 0.066, 0.005],
    abyss: [1, 1, 0, 0],
  },
} as const satisfies Record<string, { anime: Frame; blueprint: Frame; abyss: Frame }>;

export type PortraitFrames = (typeof PORTRAIT_FRAMES)[keyof typeof PORTRAIT_FRAMES];
