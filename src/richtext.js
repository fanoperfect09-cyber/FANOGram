// Texte enrichi : Markdown simple <-> entités Telegram.
// Syntaxe (la même que Telegram Desktop) :
//   **gras**  __italique__  ~~barré~~  ||spoiler||  `code`  ```bloc de code```  [texte](https://lien)
import { Api } from "telegram";

const TOGGLES = [
  ["**", "bold"],
  ["__", "italic"],
  ["~~", "strike"],
  ["||", "spoiler"],
];
const URL_AT = /^(?:https?:\/\/|tg:\/\/)[^\s]+/;
const LINK_AT = /^\[([^\]\n]+)\]\(((?:https?:\/\/|tg:\/\/|mailto:)[^\s)]+)\)/;

function make(type, offset, length, extra) {
  switch (type) {
    case "bold": return new Api.MessageEntityBold({ offset, length });
    case "italic": return new Api.MessageEntityItalic({ offset, length });
    case "strike": return new Api.MessageEntityStrike({ offset, length });
    case "spoiler": return new Api.MessageEntitySpoiler({ offset, length });
    case "code": return new Api.MessageEntityCode({ offset, length });
    case "pre": return new Api.MessageEntityPre({ offset, length, language: extra || "" });
    case "link": return new Api.MessageEntityTextUrl({ offset, length, url: extra });
    default: return null;
  }
}

// Markdown -> [texte sans marqueurs, entités]. Les décalages sont en unités UTF-16, comme Telegram.
export function parseMarkdown(src) {
  let out = "";
  const ents = [];
  const open = {};
  let i = 0;
  while (i < src.length) {
    const rest = src.slice(i);

    // Bloc de code ```langage\n...```
    if (rest.startsWith("```")) {
      const end = src.indexOf("```", i + 3);
      if (end > i + 3) {
        let body = src.slice(i + 3, end);
        let lang = "";
        const m = body.match(/^([a-zA-Z0-9+#_-]*)\n/);
        if (m) {
          lang = m[1];
          body = body.slice(m[0].length);
        }
        body = body.replace(/\n$/, "");
        if (body) {
          ents.push(make("pre", out.length, body.length, lang));
          out += body;
        }
        i = end + 3;
        continue;
      }
    }
    // Code en ligne `...`
    if (src[i] === "`") {
      const end = src.indexOf("`", i + 1);
      if (end > i + 1 && !src.slice(i + 1, end).includes("\n")) {
        const body = src.slice(i + 1, end);
        ents.push(make("code", out.length, body.length));
        out += body;
        i = end + 1;
        continue;
      }
    }
    // Lien [texte](adresse)
    if (src[i] === "[") {
      const m = LINK_AT.exec(rest);
      if (m) {
        ents.push(make("link", out.length, m[1].length, m[2]));
        out += m[1];
        i += m[0].length;
        continue;
      }
    }
    // Adresse brute : on la recopie telle quelle (les __ d'une adresse ne sont pas de l'italique)
    const u = URL_AT.exec(rest);
    if (u) {
      out += u[0];
      i += u[0].length;
      continue;
    }
    // Marqueurs ouvrants / fermants
    let handled = false;
    for (const [mk, type] of TOGGLES) {
      if (!rest.startsWith(mk)) continue;
      if (open[mk] !== undefined) {
        const length = out.length - open[mk];
        if (length > 0) ents.push(make(type, open[mk], length));
        delete open[mk];
        i += mk.length;
        handled = true;
      } else if (src.indexOf(mk, i + mk.length) > i + mk.length) {
        open[mk] = out.length;
        i += mk.length;
        handled = true;
      }
      break;
    }
    if (handled) continue;
    out += src[i];
    i += 1;
  }
  ents.sort((a, b) => a.offset - b.offset || b.length - a.length);
  return [out, ents];
}

// Objet « parseMode » pour GramJS (légendes d'albums)
export const MD = {
  parse: (t) => parseMarkdown(t),
  unparse: (t) => t,
};

// Entités Telegram -> Markdown (pour modifier un message sans perdre sa mise en forme)
export function entitiesToMarkdown(text, entities) {
  if (!text) return "";
  const marks = [];
  for (const e of entities || []) {
    const start = e.offset;
    const end = e.offset + e.length;
    let o = null;
    let c = null;
    switch (e.className) {
      case "MessageEntityBold": o = c = "**"; break;
      case "MessageEntityItalic": o = c = "__"; break;
      case "MessageEntityStrike": o = c = "~~"; break;
      case "MessageEntitySpoiler": o = c = "||"; break;
      case "MessageEntityCode": o = c = "`"; break;
      case "MessageEntityPre": o = "```" + (e.language || "") + "\n"; c = "\n```"; break;
      case "MessageEntityTextUrl": o = "["; c = `](${e.url})`; break;
      default: break;
    }
    if (o === null) continue;
    marks.push({ pos: start, kind: 1, len: e.length, str: o });
    marks.push({ pos: end, kind: 0, len: e.length, start, str: c });
  }
  // À position égale : fermer d'abord (la plus interne en premier), puis ouvrir (la plus longue en premier)
  marks.sort((a, b) => a.pos - b.pos || a.kind - b.kind || (a.kind === 0 ? b.start - a.start : b.len - a.len));
  let out = "";
  let last = 0;
  for (const m of marks) {
    out += text.slice(last, m.pos) + m.str;
    last = m.pos;
  }
  return out + text.slice(last);
}

// Entités reconnues à l'affichage
export const hasEntities = (m) => Array.isArray(m?.entities) && m.entities.length > 0;
