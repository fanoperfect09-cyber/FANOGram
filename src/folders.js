// Dossiers Telegram : quelles discussions appartiennent à quel dossier (calcul local)
export function inFolder(f, d) {
  if (f.exclude.includes(d.id)) return false;
  if (f.include.includes(d.id) || f.pinned.includes(d.id)) return !(d.archived && f.flags.excludeArchived);
  const fl = f.flags;
  const category =
    (fl.contacts && d.isUser && !d.isBot && d.isContact) ||
    (fl.nonContacts && d.isUser && !d.isBot && !d.isContact) ||
    (fl.groups && d.isGroup) ||
    (fl.broadcasts && d.isBroadcast) ||
    (fl.bots && d.isBot);
  if (!category) return false;
  if (fl.excludeMuted && d.muted) return false;
  if (fl.excludeRead && !(d.unread > 0 || d.unreadMark)) return false;
  if (fl.excludeArchived && d.archived) return false;
  return true;
}

// Nombre de messages non lus du dossier (discussions en sourdine ignorées, comme Telegram)
export function folderUnread(f, dialogs) {
  return dialogs.reduce((n, d) => (!d.muted && inFolder(f, d) ? n + (d.unread || 0) : n), 0);
}
