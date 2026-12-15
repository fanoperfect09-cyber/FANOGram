import React, { useEffect, useRef, useState } from "react";
import { downloadFile, getMessagesByIds, loadFullMedia, loadThumb } from "../telegram.js";
import { formatClock } from "../utils.js";
import { QUICK_REACTIONS } from "../emojis.js";

const replyCache = new Map();

function Linkify({ text }) {
  const parts = text.split(/(https?:\/\/[^\s]+)/g);
  return parts.map((p, i) =>
    /^https?:\/\//.test(p) ? (
      <a key={i} href={p} target="_blank" rel="noreferrer noopener">
        {p}
      </a>
    ) : (
      <React.Fragment key={i}>{p}</React.Fragment>
    )
  );
}

const SAFE_SCHEME = /^(https?:|mailto:|tel:)/i;

function hostOf(u) {
  try {
    return new URL(/^[a-z]+:/i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function Spoiler({ children }) {
  const [shown, setShown] = useState(false);
  return (
    <span className={`ent-spoiler ${shown ? "shown" : ""}`} onClick={() => setShown(true)}>
      {children}
    </span>
  );
}

function copyText(t) {
  navigator.clipboard?.writeText(t).catch(() => {});
}

// Affiche le texte avec la mise en forme Telegram (gras, italique, code, liens, mentions…)
function RichText({ text, entities, onCommand, onSearchTag, onMention }) {
  const ents = (entities || []).filter((e) => e && e.length > 0);
  if (!ents.length) return <Linkify text={text} />;

  const cuts = new Set([0, text.length]);
  ents.forEach((e) => {
    cuts.add(Math.max(0, Math.min(text.length, e.offset)));
    cuts.add(Math.max(0, Math.min(text.length, e.offset + e.length)));
  });
  const points = [...cuts].sort((a, b) => a - b);

  const out = [];
  for (let k = 0; k < points.length - 1; k++) {
    const a = points[k];
    const b = points[k + 1];
    if (a === b) continue;
    // Les blocs (code, citation) vont déjà à la ligne : on retire le saut de ligne en double autour d'eux
    const isBlockRun = (x, y) =>
      ents.some((e) => (e.className === "MessageEntityPre" || e.className === "MessageEntityBlockquote") && e.offset <= x && e.offset + e.length >= y);
    let chunk = text.slice(a, b);
    if (!isBlockRun(a, b)) {
      if (k + 1 < points.length && isBlockRun(b, points[k + 1]) && chunk.endsWith("\n")) chunk = chunk.slice(0, -1);
      if (k > 0 && isBlockRun(points[k - 1], a) && chunk.startsWith("\n")) chunk = chunk.slice(1);
    }
    if (!chunk) continue;
    const active = ents.filter((e) => e.offset <= a && e.offset + e.length >= b);
    const name = (e) => e.className;
    const has = (n) => active.find((e) => name(e) === n);

    let node = chunk;
    const link = has("MessageEntityTextUrl");
    const url = has("MessageEntityUrl");
    const mention = has("MessageEntityMention");
    const email = has("MessageEntityEmail");
    const phone = has("MessageEntityPhone");
    const tag = has("MessageEntityHashtag") || has("MessageEntityCashtag");
    const cmd = has("MessageEntityBotCommand");
    const insideCode = has("MessageEntityCode") || has("MessageEntityPre");

    if (link) {
      const href = link.url;
      node = SAFE_SCHEME.test(href) ? (
        <a
          href={href}
          target="_blank"
          rel="noreferrer noopener"
          title={href}
          onClick={(ev) => {
            const looksLikeUrl = /^[^\s]+\.[^\s]{2,}$/.test(chunk.trim());
            if (looksLikeUrl && hostOf(chunk) && hostOf(chunk) !== hostOf(href)) {
              if (!window.confirm(`Ce lien mène en réalité à :\n${href}\n\nContinuer ?`)) ev.preventDefault();
            }
          }}
        >
          {chunk}
        </a>
      ) : (
        chunk
      );
    } else if (url) {
      const full = text.slice(url.offset, url.offset + url.length);
      const href = /^[a-z]+:\/\//i.test(full) ? full : `https://${full}`;
      node = SAFE_SCHEME.test(href) ? (
        <a href={href} target="_blank" rel="noreferrer noopener">
          {chunk}
        </a>
      ) : (
        chunk
      );
    } else if (mention) {
      const name2 = text.slice(mention.offset, mention.offset + mention.length).replace(/^@/, "");
      node = (
        <button type="button" className="ent-tag ent-mention" onClick={() => onMention?.(name2)}>
          {chunk}
        </button>
      );
    } else if (has("MessageEntityMentionName")) {
      node = <span className="ent-mention">{chunk}</span>;
    } else if (email) {
      node = <a href={`mailto:${text.slice(email.offset, email.offset + email.length)}`}>{chunk}</a>;
    } else if (phone) {
      node = <a href={`tel:${text.slice(phone.offset, phone.offset + phone.length).replace(/[^+\d]/g, "")}`}>{chunk}</a>;
    } else if (tag) {
      const t = text.slice(tag.offset, tag.offset + tag.length);
      node = (
        <button type="button" className="ent-tag" onClick={() => onSearchTag?.(t)}>
          {chunk}
        </button>
      );
    } else if (cmd) {
      const t = text.slice(cmd.offset, cmd.offset + cmd.length);
      node = (
        <button type="button" className="ent-tag" onClick={() => onCommand?.(t)}>
          {chunk}
        </button>
      );
    } else if (!insideCode) {
      node = <Linkify text={chunk} />;
    }

    if (has("MessageEntityBold")) node = <b>{node}</b>;
    if (has("MessageEntityItalic")) node = <i>{node}</i>;
    if (has("MessageEntityUnderline")) node = <u>{node}</u>;
    if (has("MessageEntityStrike")) node = <s>{node}</s>;
    if (has("MessageEntityCode")) {
      node = (
        <code className="ent-code" title="Toucher pour copier" onClick={() => copyText(chunk)}>
          {node}
        </code>
      );
    }
    if (has("MessageEntityPre")) {
      node = (
        <pre className="ent-pre" title="Toucher pour copier" onClick={() => copyText(chunk)}>
          {node}
        </pre>
      );
    }
    if (has("MessageEntityBlockquote")) node = <blockquote className="ent-quote">{node}</blockquote>;
    if (has("MessageEntitySpoiler")) node = <Spoiler>{node}</Spoiler>;
    out.push(<React.Fragment key={k}>{node}</React.Fragment>);
  }
  return out;
}

function Player({ message, kind }) {
  const [src, setSrc] = useState(null);
  const [loading, setLoading] = useState(false);

  async function load() {
    setLoading(true);
    try {
      setSrc(await loadFullMedia(message));
    } finally {
      setLoading(false);
    }
  }

  if (src) {
    return kind === "video" ? (
      <video className="media-img" src={src} controls autoPlay playsInline />
    ) : (
      <audio src={src} controls autoPlay />
    );
  }
  const dur = message.file?.duration || message.document?.attributes?.find?.((a) => a.duration)?.duration;
  const label =
    kind === "video" ? "▶ Lire la vidéo" : message.voice ? "▶ Message vocal" : `▶ ${message.file?.name || "Audio"}`;
  return (
    <button className="file" onClick={load} disabled={loading}>
      <span>{loading ? "⏳" : kind === "video" ? "🎬" : "🎤"}</span>
      <span>
        {loading ? "Chargement…" : label}
        {dur ? <small> · {Math.floor(dur / 60)}:{String(Math.round(dur % 60)).padStart(2, "0")}</small> : null}
      </span>
    </button>
  );
}

function Media({ message, onOpenImage }) {
  const [src, setSrc] = useState(null);
  const isPhoto = Boolean(message.photo);
  const isVideo = Boolean(message.video) && !message.sticker && !message.gif;
  const isVoice = Boolean(message.voice) || Boolean(message.audio);
  const hasThumb = isPhoto || message.sticker || message.gif || isVideo;

  useEffect(() => {
    let alive = true;
    if (hasThumb && !isVideo) loadThumb(message).then((u) => alive && setSrc(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [message.id]);

  if (isVideo) return <Player message={message} kind="video" />;
  if (isVoice) return <Player message={message} kind="audio" />;
  if (hasThumb) {
    return src ? (
      <img
        className={`media-img ${message.sticker ? "sticker" : ""}`}
        src={src}
        alt=""
        onClick={isPhoto ? () => onOpenImage(message) : undefined}
        style={isPhoto ? { cursor: "zoom-in" } : undefined}
      />
    ) : (
      <div className="media-placeholder">Chargement…</div>
    );
  }
  if (message.document) {
    const name = message.file?.name || "Fichier";
    return (
      <button className="file" onClick={() => downloadFile(message)}>
        <span>📎</span>
        <span>
          {name}
          {message.file?.size ? <small> · {(Number(message.file.size) / 1024 / 1024).toFixed(2)} Mo</small> : null}
        </span>
      </button>
    );
  }
  return null;
}

function ReplyPreview({ message, entity, onJumpTo }) {
  const id = message.replyTo?.replyToMsgId;
  const [m, setM] = useState(id ? replyCache.get(`${entity.id}_${id}`) : null);

  useEffect(() => {
    if (!id || m) return;
    let alive = true;
    getMessagesByIds(entity, [id])
      .then((r) => {
        if (r[0]) replyCache.set(`${entity.id}_${id}`, r[0]);
        if (alive) setM(r[0] || false);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [id]);

  if (!id) return null;
  const who = m?.sender?.firstName || m?.sender?.title || "";
  return (
    <button className="reply-quote" onClick={() => onJumpTo(id)}>
      <b>{who || "Message"}</b>
      <span>{m === false ? "Message supprimé" : m?.message || (m ? "Média" : "…")}</span>
    </button>
  );
}

export default function Message({ message, album, entity, showSender, highlight, handlers }) {
  const { onReply, onEdit, onDelete, onForward, onReact, onOpenImage, onJumpTo, onCommand, onSearchTag, onMention } = handlers;
  const [menu, setMenu] = useState(false);
  const ref = useRef(null);
  const out = message.out;
  const sender = showSender && !out ? message.sender?.firstName || message.sender?.title : null;
  const reactions = message.reactions?.results || [];

  useEffect(() => {
    if (!menu) return;
    const close = (e) => !ref.current?.contains(e.target) && setMenu(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("touchstart", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("touchstart", close);
    };
  }, [menu]);

  const act = (fn) => () => {
    setMenu(false);
    fn();
  };

  return (
    <div id={`msg-${message.id}`} className={`msg ${out ? "out" : "in"} ${highlight ? "flash" : ""}`}>
      <div className="bubble" ref={ref}>
        <button className="more" onClick={() => setMenu((v) => !v)} aria-label="Actions">
          ⋯
        </button>

        {menu && (
          <div className={`ctx ${out ? "right" : "left"}`}>
            <div className="ctx-react">
              {QUICK_REACTIONS.map((e) => (
                <button key={e} onClick={act(() => onReact(message, e))}>
                  {e}
                </button>
              ))}
            </div>
            <button onClick={act(() => onReply(message))}>↩ Répondre</button>
            {message.message && (
              <button onClick={act(() => navigator.clipboard?.writeText(message.message))}>⧉ Copier</button>
            )}
            <button onClick={act(() => onForward(message))}>↪ Transférer</button>
            {out && message.message && !message.media && <button onClick={act(() => onEdit(message))}>✎ Modifier</button>}
            <button className="danger" onClick={act(() => onDelete(message, album))}>
              🗑 Supprimer
            </button>
          </div>
        )}

        {sender && <div className="sender">{sender}</div>}
        {message.fwdFrom && <div className="fwd">↪ Message transféré</div>}
        <ReplyPreview message={message} entity={entity} onJumpTo={onJumpTo} />
        {album && album.length > 1 ? (
          <div className={`album n${Math.min(album.length, 10)}`}>
            {album.map((m) => (
              <div className="album-cell" key={m.id}>
                <Media message={m} onOpenImage={onOpenImage} />
              </div>
            ))}
          </div>
        ) : (
          <Media message={message} onOpenImage={onOpenImage} />
        )}
        {message.message && (
          <div className="text">
            <RichText text={message.message} entities={message.entities} onCommand={onCommand} onSearchTag={onSearchTag} onMention={onMention} />
          </div>
        )}
        <div className="meta">
          {message.editDate ? "modifié · " : ""}
          {formatClock(message.date)}
        </div>
        {reactions.length > 0 && (
          <div className="reactions">
            {reactions.map((r, i) => {
              const emo = r.reaction?.emoticon;
              if (!emo) return null;
              const mine = r.chosenOrder !== undefined && r.chosenOrder !== null;
              return (
                <button
                  key={i}
                  className={mine ? "mine" : ""}
                  onClick={() => onReact(message, mine ? "" : emo)}
                >
                  {emo} {r.count}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
