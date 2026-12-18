export function getPhysicsWorkerUrl() {
  return typeof __KILLER_PHYSICS_WORKER_URL__ === 'undefined'
    ? './physics-worker.js'
    : __KILLER_PHYSICS_WORKER_URL__;
}
