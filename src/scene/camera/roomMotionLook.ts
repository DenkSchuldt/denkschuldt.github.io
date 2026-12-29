import * as THREE from "three";

export const ROOM_MOTION_YAW_LIMIT = THREE.MathUtils.degToRad(42);
export const ROOM_MOTION_PITCH_LIMIT = THREE.MathUtils.degToRad(14);

const DEAD_ZONE = THREE.MathUtils.degToRad(0.7);
const SETTLE_EPSILON = THREE.MathUtils.degToRad(0.1);
const MIN_SAMPLE_INTERVAL_MS = 32;
const YAW_SENSITIVITY = 0.74;
const PITCH_SENSITIVITY = 0.65;
const MOTION_DAMPING = 5.2;

export interface OrientationReading {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
}

export function canOfferRoomMotion(
  coarsePointer: boolean,
  touchPoints: number,
  secureContext: boolean,
  orientationAvailable: boolean,
  reducedMotion: boolean,
  smartTv: boolean,
) {
  return (
    coarsePointer &&
    touchPoints > 0 &&
    secureContext &&
    orientationAvailable &&
    !reducedMotion &&
    !smartTv
  );
}

function validAngle(value: number | null): value is number {
  return value !== null && Number.isFinite(value);
}

// Device coordinates are converted to camera coordinates before computing
// a relative orientation. This avoids compass jumps at 0/360 degrees.
export class RoomMotionLook {
  private readonly orientation = new THREE.Quaternion();
  private readonly reference = new THREE.Quaternion();
  private readonly relative = new THREE.Quaternion();
  private readonly screen = new THREE.Quaternion();
  private readonly direction = new THREE.Vector3();
  private readonly right = new THREE.Vector3();
  private readonly aim = new THREE.Vector3();
  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly euler = new THREE.Euler(0, 0, 0, "YXZ");
  private readonly deviceToCamera = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    -Math.PI / 2,
  );
  private readonly screenAxis = new THREE.Vector3(0, 0, 1);
  private screenAngle: number | null = null;
  private lastSample = -Infinity;
  private previousYaw = 0;
  private previousRateAt: number | null = null;
  private motionYaw = 0;
  private motionPitch = 0;
  private unwrappedYaw = 0;
  private yaw = 0;
  private pitch = 0;
  private targetYaw = 0;
  private targetPitch = 0;

  get hasOffset() {
    return Math.abs(this.yaw) > SETTLE_EPSILON || Math.abs(this.pitch) > SETTLE_EPSILON;
  }

  sample(reading: OrientationReading, screenAngle: number, now: number) {
    const { alpha, beta, gamma } = reading;
    if (!validAngle(alpha) || !validAngle(beta) || !validAngle(gamma)) return null;

    if (this.screenAngle === screenAngle && now - this.lastSample < MIN_SAMPLE_INTERVAL_MS) {
      return false;
    }

    this.lastSample = now;
    this.euler.set(
      THREE.MathUtils.degToRad(beta),
      THREE.MathUtils.degToRad(alpha),
      -THREE.MathUtils.degToRad(gamma),
      "YXZ",
    );
    this.orientation.setFromEuler(this.euler).multiply(this.deviceToCamera);
    this.screen.setFromAxisAngle(this.screenAxis, -THREE.MathUtils.degToRad(screenAngle));
    this.orientation.multiply(this.screen);

    if (this.screenAngle !== screenAngle) {
      this.reference.copy(this.orientation);
      this.screenAngle = screenAngle;
      this.previousYaw = 0;
      this.unwrappedYaw = 0;
      this.targetYaw = 0;
      this.targetPitch = 0;
      return true;
    }

    this.relative.copy(this.reference).invert().multiply(this.orientation);
    this.euler.setFromQuaternion(this.relative, "YXZ");

    const yawDelta = this.euler.y - this.previousYaw;
    this.unwrappedYaw += Math.atan2(Math.sin(yawDelta), Math.cos(yawDelta));
    this.previousYaw = this.euler.y;
    const yaw = THREE.MathUtils.clamp(
      this.unwrappedYaw * YAW_SENSITIVITY,
      -ROOM_MOTION_YAW_LIMIT,
      ROOM_MOTION_YAW_LIMIT,
    );
    const pitch = THREE.MathUtils.clamp(
      this.euler.x * PITCH_SENSITIVITY,
      -ROOM_MOTION_PITCH_LIMIT,
      ROOM_MOTION_PITCH_LIMIT,
    );

    if (
      Math.abs(yaw - this.targetYaw) < DEAD_ZONE &&
      Math.abs(pitch - this.targetPitch) < DEAD_ZONE
    )
      return false;

    this.targetYaw = Math.abs(yaw) < DEAD_ZONE ? 0 : yaw;
    this.targetPitch = Math.abs(pitch) < DEAD_ZONE ? 0 : pitch;
    return true;
  }

  sampleRotationRate(reading: OrientationReading, screenAngle: number, now: number) {
    const { beta, gamma } = reading;
    if (!validAngle(beta) || !validAngle(gamma)) return false;

    if (this.screenAngle !== screenAngle || this.previousRateAt === null) {
      this.recenter();
      this.screenAngle = screenAngle;
      this.previousRateAt = now;
      return true;
    }
    const elapsed = (now - this.previousRateAt) / 1000;
    if (elapsed < MIN_SAMPLE_INTERVAL_MS / 1000) return false;
    this.previousRateAt = now;

    const angle = THREE.MathUtils.degToRad(screenAngle);
    const yawRate = gamma * Math.cos(angle) + beta * Math.sin(angle);
    const pitchRate = beta * Math.cos(angle) - gamma * Math.sin(angle);
    const seconds = Math.min(0.05, elapsed);
    if (Math.abs(yawRate) > 0.7) {
      this.motionYaw = THREE.MathUtils.clamp(
        this.motionYaw + THREE.MathUtils.degToRad(yawRate) * seconds * YAW_SENSITIVITY,
        -ROOM_MOTION_YAW_LIMIT,
        ROOM_MOTION_YAW_LIMIT,
      );
    }
    if (Math.abs(pitchRate) > 0.7) {
      this.motionPitch = THREE.MathUtils.clamp(
        this.motionPitch + THREE.MathUtils.degToRad(pitchRate) * seconds * PITCH_SENSITIVITY,
        -ROOM_MOTION_PITCH_LIMIT,
        ROOM_MOTION_PITCH_LIMIT,
      );
    }
    if (
      Math.abs(this.motionYaw - this.targetYaw) < DEAD_ZONE &&
      Math.abs(this.motionPitch - this.targetPitch) < DEAD_ZONE
    )
      return false;
    this.targetYaw = this.motionYaw;
    this.targetPitch = this.motionPitch;
    return true;
  }

  recenter() {
    this.screenAngle = null;
    this.lastSample = -Infinity;
    this.previousYaw = 0;
    this.previousRateAt = null;
    this.motionYaw = 0;
    this.motionPitch = 0;
    this.unwrappedYaw = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
  }

  reset() {
    this.recenter();
    this.yaw = 0;
    this.pitch = 0;
  }

  apply(camera: THREE.Camera, delta: number) {
    if (!this.hasOffset && this.targetYaw === 0 && this.targetPitch === 0) return false;

    // A wider landscape frustum needs a smaller pan to keep the view in front of the room.
    const halfHorizontalFov =
      camera instanceof THREE.PerspectiveCamera
        ? Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect)
        : 0;
    const yawLimit = Math.min(
      ROOM_MOTION_YAW_LIMIT,
      Math.max(0, THREE.MathUtils.degToRad(60) - halfHorizontalFov),
    );
    const yawTarget = THREE.MathUtils.clamp(this.targetYaw, -yawLimit, yawLimit);
    const step = THREE.MathUtils.clamp(delta, 1 / 120, 0.05);
    this.yaw = THREE.MathUtils.damp(this.yaw, yawTarget, MOTION_DAMPING, step);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, MOTION_DAMPING, step);

    if (Math.abs(this.yaw - yawTarget) < SETTLE_EPSILON) this.yaw = yawTarget;
    if (Math.abs(this.pitch - this.targetPitch) < SETTLE_EPSILON) this.pitch = this.targetPitch;

    if (this.hasOffset) {
      camera.getWorldDirection(this.direction);
      this.direction.applyAxisAngle(this.worldUp, this.yaw);
      this.right.crossVectors(this.direction, this.worldUp).normalize();
      this.direction.applyAxisAngle(this.right, this.pitch);
      camera.lookAt(this.aim.copy(camera.position).add(this.direction));
    }

    return this.yaw !== yawTarget || this.pitch !== this.targetPitch;
  }
}
