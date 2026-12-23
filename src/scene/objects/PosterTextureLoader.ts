import { ImageLoader, Loader, SRGBColorSpace, Texture } from "three";

type PosterTexture = Texture<HTMLCanvasElement | HTMLImageElement>;

// Resize before the first upload so the shared loader cache retains only the display size.
export class PosterTextureLoader extends Loader<PosterTexture> {
  override load(
    url: string,
    onLoad?: (texture: PosterTexture) => void,
    onProgress?: (event: ProgressEvent) => void,
    onError?: (error: unknown) => void,
  ) {
    const texture = new Texture<HTMLCanvasElement | HTMLImageElement>();
    texture.colorSpace = SRGBColorSpace;
    new ImageLoader(this.manager).load(
      url,
      (image) => {
        texture.image = posterSource(image);
        const aspect = image.width / image.height;
        const frameAspect = 1.18 / 0.67;
        texture.repeat.set(Math.min(1, frameAspect / aspect), Math.min(1, aspect / frameAspect));
        texture.offset.set((1 - texture.repeat.x) / 2, (1 - texture.repeat.y) / 2);
        texture.needsUpdate = true;
        onLoad?.(texture);
      },
      onProgress,
      onError,
    );
    return texture;
  }
}

function posterSource(image: HTMLImageElement) {
  if (image.width <= 960) return image;
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = Math.round((image.height * canvas.width) / image.width);
  const context = canvas.getContext("2d");
  if (!context) return image;
  context.imageSmoothingQuality = "high";
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}
