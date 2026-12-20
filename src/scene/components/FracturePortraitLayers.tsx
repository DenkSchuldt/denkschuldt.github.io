import { withSceneBasePath } from "../camera/sceneRoutes";
import { PORTRAIT_FRAMES } from "../reality/portraitRegistration";
import { FRACTURE_PORTRAITS } from "../reality/RealityProvider";

export function FracturePortraitLayers({
  subject,
  base,
}: {
  subject: keyof typeof FRACTURE_PORTRAITS;
  base: string;
}) {
  const { anime, blueprint, abyss } = FRACTURE_PORTRAITS[subject];

  return (
    <span className={`fracture-portrait fracture-portrait-${subject}`} aria-hidden="true">
      {(["anime", "blueprint", "abyss", "gray"] as const).map((reality) => {
        const image = reality === "gray" ? base : { anime, blueprint, abyss }[reality];
        const frame = reality === "gray" ? null : PORTRAIT_FRAMES[subject][reality];
        const transform = frame
          ? `translate(${frame[2] * 100}%, ${frame[3] * 100}%) scale(${frame[0]}, ${frame[1]})`
          : undefined;

        return (
          <span key={reality} className={`fracture-portrait-layer fracture-portrait-${reality}`}>
            <span
              className="fracture-portrait-image"
              style={{ backgroundImage: `url("${withSceneBasePath(image)}")`, transform }}
            />
          </span>
        );
      })}
    </span>
  );
}
