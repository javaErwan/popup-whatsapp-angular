export type Vector2 = {
  x: number;
  y: number;
};

export type PopupKinematics = {
  position: Vector2;
  velocity: Vector2;
  acceleration: Vector2;
};

// Recomputes velocity and acceleration from the latest drag sample.
export function updateMotionFromDrag(
  state: PopupKinematics,
  deltaX: number,
  deltaY: number,
  elapsedSeconds: number,
): void {
  const nextVelocityX = deltaX / elapsedSeconds;
  const nextVelocityY = deltaY / elapsedSeconds;

  state.acceleration.x = (nextVelocityX - state.velocity.x) / elapsedSeconds;
  state.acceleration.y = (nextVelocityY - state.velocity.y) / elapsedSeconds;

  state.velocity.x = nextVelocityX;
  state.velocity.y = nextVelocityY;
}

// Integrates inertia by applying friction and current acceleration to velocity.
export function integrateInertiaVelocity(
  state: PopupKinematics,
  elapsedSeconds: number,
  friction: number,
): void {
  const dampingFactor = Math.exp(-friction * elapsedSeconds);

  state.velocity.x = state.velocity.x * dampingFactor + state.acceleration.x * elapsedSeconds;
  state.velocity.y = state.velocity.y * dampingFactor + state.acceleration.y * elapsedSeconds;
}

// Gradually reduces acceleration to zero for a smooth stop.
export function dampAcceleration(state: PopupKinematics, dampingFactor: number): void {
  state.acceleration.x *= dampingFactor;
  state.acceleration.y *= dampingFactor;
}

export function isMotionStopped(
  state: PopupKinematics,
  velocityStopThreshold: number,
  accelerationStopThreshold: number,
): boolean {
  const speed = Math.hypot(state.velocity.x, state.velocity.y);
  const accelerationMagnitude = Math.hypot(state.acceleration.x, state.acceleration.y);

  return speed < velocityStopThreshold && accelerationMagnitude < accelerationStopThreshold;
}

export function scaleMotion(state: PopupKinematics, factor: number): void {
  state.velocity.x *= factor;
  state.velocity.y *= factor;
  state.acceleration.x *= factor;
  state.acceleration.y *= factor;
}

export function resetMotion(state: PopupKinematics): void {
  state.velocity = { x: 0, y: 0 };
  state.acceleration = { x: 0, y: 0 };
}

export function resetAxisMotion(state: PopupKinematics, axis: 'x' | 'y'): void {
  state.velocity[axis] = 0;
  state.acceleration[axis] = 0;
}