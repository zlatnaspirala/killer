/**
 * Installs a demo's methods on one EngineApp instance and returns an uninstall
 * callback. Passing a class remains supported for older extensions.
 */
export function registerExtension(target, ExtensionClass) {
  const destination = typeof target === 'function' ? target.prototype : target;
  const installed = [];

  for (const key of Object.getOwnPropertyNames(ExtensionClass.prototype)) {
    if (key === 'constructor') continue;

    const descriptor = Object.getOwnPropertyDescriptor(ExtensionClass.prototype, key);
    const previous = Object.getOwnPropertyDescriptor(destination, key);
    Object.defineProperty(destination, key, descriptor);
    installed.push({ key, descriptor, previous });
  }

  return () => {
    for (const { key, descriptor, previous } of installed.reverse()) {
      const current = Object.getOwnPropertyDescriptor(destination, key);
      if (current?.value !== descriptor.value) continue;

      if (previous) {
        Object.defineProperty(destination, key, previous);
      } else {
        delete destination[key];
      }
    }
  };
}
