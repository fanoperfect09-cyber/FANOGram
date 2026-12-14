// Mini bus d'événements entre Messenger (qui écoute Telegram) et ChatView
const listeners = {};

export function on(type, fn) {
  (listeners[type] ||= new Set()).add(fn);
  return () => listeners[type].delete(fn);
}

export function emit(type, payload) {
  listeners[type]?.forEach((fn) => fn(payload));
}
