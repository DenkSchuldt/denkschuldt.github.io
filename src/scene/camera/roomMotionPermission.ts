export type RoomMotionPermission = "unknown" | "pending" | "granted" | "denied";

type PermissionRequest = () => Promise<PermissionState>;

// A native request without activation resolves an existing decision or rejects
// when a prompt would be needed. Never turn the latter into a denial.
export async function probeRoomMotionPermission(
  request: PermissionRequest,
  hasActivation: boolean,
): Promise<RoomMotionPermission> {
  if (hasActivation) return "unknown";
  try {
    const result = await request();
    return result === "granted" || result === "denied" ? result : "unknown";
  } catch {
    return "unknown";
  }
}
