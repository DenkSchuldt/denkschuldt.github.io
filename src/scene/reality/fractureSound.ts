export function createFractureSound() {
  const Constructor = window.AudioContext;
  if (!Constructor) return null;

  const context = new Constructor();
  const resume = () => {
    if (context.state === "suspended") void context.resume().catch(() => undefined);
  };
  resume();

  return {
    resume,
    play() {
      const frames = Math.ceil(context.sampleRate * 0.27);
      const buffer = context.createBuffer(1, frames, context.sampleRate);
      const data = buffer.getChannelData(0);
      let previousNoise = 0;
      for (let i = 0; i < frames; i++) {
        const t = i / context.sampleRate;
        const noise = Math.random() * 2 - 1;
        const snap = (noise - previousNoise) * Math.exp(-t * 125) * 0.19;
        const splinter = t > 0.021 ? noise * Math.exp(-(t - 0.021) * 75) * 0.07 : 0;
        const ring = Math.sin(2 * Math.PI * 2660 * t) * Math.exp(-t * 34) * 0.075;
        const chime =
          t > 0.073 && t < 0.148
            ? Math.sin(2 * Math.PI * 698 * t) * Math.exp(-(t - 0.073) * 27) * 0.035
            : 0;
        data[i] = snap + splinter + ring + chime;
        previousNoise = noise;
      }

      const sound = context.createBufferSource();
      sound.buffer = buffer;
      sound.connect(context.destination);
      sound.onended = () => void context.close().catch(() => undefined);
      sound.start();
    },
    dispose() {
      void context.close().catch(() => undefined);
    },
  };
}
