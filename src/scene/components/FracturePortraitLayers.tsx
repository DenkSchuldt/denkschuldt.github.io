import { withSceneBasePath } from "../camera/sceneRoutes";
import { FRACTURE_PORTRAITS } from "../reality/RealityProvider";

export function FracturePortraitLayers({
  subject,
  base,
}: {
  subject: keyof typeof FRACTURE_PORTRAITS;
  base: string;
}) {
  const { anime, blueprint } = FRACTURE_PORTRAITS[subject];

  return (
    <span className={`fracture-portrait fracture-portrait-${subject}`} aria-hidden="true">
      {Object.entries({ gray: base, anime, blueprint }).map(([reality, image]) => (
        <span
          key={reality}
          className={`fracture-portrait-layer fracture-portrait-${reality}`}
          style={{ backgroundImage: `url("${withSceneBasePath(image)}")` }}
        />
      ))}
    </span>
  );
}
