import React, { useEffect, useRef, useState } from "react";
import { downloadFile, getMessagesByIds, loadFullMedia, loadMediaBytes, loadThumb } from "../telegram.js";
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
  const [requested, setRequested] = useState(false);
  const isPhoto = Boolean(message.photo);
  const isVideo = Boolean(message.video) && !message.sticker && !message.gif;
  const isVoice = Boolean(message.voice) || Boolean(message.audio);
  const hasThumb = isPhoto || message.sticker || message.gif || isVideo;

  useEffect(() => {
    let alive = true;
    if (hasThumb && !isVideo && requested) loadThumb(message).then((u) => alive && setSrc(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [message.id, requested]);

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
      <button type="button" className="media-placeholder" onClick={() => setRequested(true)}>{requested ? "Chargement…" : "▶ Afficher la photo"}</button>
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

// Sticker animé Telegram (.tgs = animation Lottie compressée) : la bibliothèque est chargée à la demande
function LottieSticker({ message }) {
  const ref = useRef(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    let anim = null;
    (async () => {
      try {
        const [lot, pk, buf] = await Promise.all([
          import("lottie-web/build/player/lottie_light"),
          import("pako"),
          loadMediaBytes(message),
        ]);
        if (!alive || !buf) return;
        const lottie = lot.default || lot;
        const ungzip = pk.ungzip || pk.default?.ungzip;
        const data = JSON.parse(ungzip(buf, { to: "string" }));
        anim = lottie.loadAnimation({ container: ref.current, renderer: "svg", loop: true, autoplay: true, animationData: data });
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => {
      alive = false;
      anim?.destroy();
    };
  }, [message.id]);

  return failed ? <div className="media-placeholder">Sticker animé</div> : <div className="sticker lottie" ref={ref} />;
}

// GIF et stickers vidéo : lecture automatique en boucle, sans son
function LoopVideo({ message, className }) {
  const [src, setSrc] = useState(null);
  const [requested, setRequested] = useState(false);
  useEffect(() => {
    let alive = true;
    if (requested) loadFullMedia(message).then((u) => alive && setSrc(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [message.id, requested]);
  return src ? (
    <video className={className} src={src} autoPlay loop muted playsInline />
  ) : (
    <button type="button" className="media-placeholder" onClick={() => setRequested(true)}>{requested ? "Chargement…" : "▶ Charger l’animation"}</button>
  );
}

function StaticSticker({ message }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let alive = true;
    if (requested) loadFullMedia(message).then((u) => alive && setSrc(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [message.id]);
  return src ? <img className="sticker" src={src} alt="" /> : <div className="media-placeholder">…</div>;
}

function StickerMedia({ message }) {
  const mime = message.file?.mimeType || message.document?.mimeType || "";
  if (mime === "application/x-tgsticker") return <LottieSticker message={message} />;
  if (mime.startsWith("video/")) return <LoopVideo message={message} className="sticker" />;
  return <StaticSticker message={message} />;
}

// Carte d'aperçu d'un lien (titre, description, image), comme dans Telegram
function LinkPreview({ message, web }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let alive = true;
    if (web.photo) loadThumb(message).then((u) => alive && setSrc(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [message.id]);

  return (
    <a className="link-card" href={web.url} target="_blank" rel="noreferrer noopener">
      <div className="lc-text">
        {web.siteName && <b className="lc-site">{web.siteName}</b>}
        {web.title && <span className="lc-title">{web.title}</span>}
        {web.description && <span className="lc-desc">{web.description}</span>}
        {!web.title && !web.siteName && <span className="lc-desc">{web.displayUrl || web.url}</span>}
      </div>
      {src && <img className="lc-img" src={src} alt="" />}
    </a>
  );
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

export default function Message({ message, entity, showSender, highlight, handlers }) {
  const { onReply, onEdit, onDelete, onForward, onReact, onOpenImage, onJumpTo } = handlers;
  const [menu, setMenu] = useState(false);
  const ref = useRef(null);
  const out = message.out;
  const sender = showSender && !out ? message.sender?.firstName || message.sender?.title : null;
  const reactions = message.reactions?.results || [];
  const web = message.webPreview && message.webPreview.className === "WebPage" ? message.webPreview : null;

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
    <div id={`msg-${message.id}`} className={`msg ${out ? "out" : "in"} ${highlight ? "flash" : ""} ${message.sticker && !message.message ? "sticker-msg" : ""}`}>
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
            <button className="danger" onClick={act(() => onDelete(message))}>
              🗑 Supprimer
            </button>
          </div>
        )}

        {sender && <div className="sender">{sender}</div>}
        {message.fwdFrom && <div className="fwd">↪ Message transféré</div>}
        <ReplyPreview message={message} entity={entity} onJumpTo={onJumpTo} />
        {!web &&
          (message.sticker ? (
            <StickerMedia message={message} />
          ) : message.gif ? (
            <LoopVideo message={message} className="media-img" />
          ) : (
            <Media message={message} onOpenImage={onOpenImage} />
          ))}
        {message.message && (
          <div className="text">
            <Linkify text={message.message} />
          </div>
        )}
        {web && <LinkPreview message={message} web={web} />}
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
