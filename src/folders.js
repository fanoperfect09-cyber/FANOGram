// Règles de filtrage d'un dossier Telegram, appliquées aux discussions déjà chargées.

export function matchFolder(f, d) {
  if (f.exclude.includes(d.id)) return false;
  if (f.include.includes(d.id)) return true;

  if (f.excludeMuted && d.muted) return false;
  if (f.excludeRead && d.unread === 0) return false;

  if (d.isUser && !d.isBot) {
    if (d.isContact && f.contacts) return true;
    if (!d.isContact && f.nonContacts) return true;
    return false;
  }
  if (d.isUser && d.isBot) return f.bots;
  if (d.isGroup) return f.groups;
  if (d.isChannel) return f.broadcasts;
  return false;
}

// Renvoie les discussions du dossier : épinglées du dossier d'abord, puis par date
export function folderDialogs(f, dialogs) {
  const matched = dialogs.filter((d) => matchFolder(f, d));
  const pinnedOrder = f.pinned;
  const pinned = pinnedOrder
    .map((id) => matched.find((d) => d.id === id))
    .filter(Boolean)
    .map((d) => ({ ...d, folderPinned: true }));
  const rest = matched
    .filter((d) => !pinnedOrder.includes(d.id))
    .sort((a, b) => b.date - a.date)
    .map((d) => ({ ...d, folderPinned: false }));
  return [...pinned, ...rest];
}

// Nombre de messages non lus (hors discussions en sourdine) pour la pastille de l'onglet
export function unreadOf(list) {
  return list.reduce((n, d) => n + (d.muted ? 0 : d.unread), 0);
}

// La discussion fait-elle partie de ce dossier ? (utilisé par le menu « Dossiers… »)
export function inFolder(f, d) {
  return matchFolder(f, d);
}
