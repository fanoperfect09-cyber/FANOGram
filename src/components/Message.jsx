import React, { useEffect, useMemo, useRef, useState } from "react";
import { unpackWaveform } from "../voice.js";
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

const fmtDur = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const RATES = [1, 1.5, 2];

// Lecteur de messages vocaux et de fichiers audio (style Telegram).
// Sur Android, le navigateur refuse de lancer un son « tout seul » après un téléchargement :
// on lance donc la lecture dès que le son est prêt, et si c'est refusé, le bouton ▶ reste actif.
function VoicePlayer({ message }) {
  const [src, setSrc] = useState(null);
  const [loading, setLoading] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [pos, setPos] = useState(0);
  const [rateIdx, setRateIdx] = useState(0);
  const [error, setError] = useState(false);
  const ref = useRef(null);
  const wantPlay = useRef(false);
  const attr = message.document?.attributes?.find?.((a) => a.className === "DocumentAttributeAudio");
  const isVoice = Boolean(attr?.voice || message.voice);
  const total = attr?.duration || message.file?.duration || 0;
  const bars = useMemo(() => {
    const w = unpackWaveform(attr?.waveform, 36);
    if (w) return w;
    return Array.from({ length: 36 }, (_, i) => 0.25 + 0.6 * Math.abs(Math.sin(i * 1.7 + (message.id % 7))));
  }, [message.id]);

  async function toggle() {
    const el = ref.current;
    if (src && el) {
      if (el.paused) el.play().catch(() => setError(true));
      else el.pause();
      return;
    }
    setLoading(true);
    setError(false);
    try {
      const url = await loadFullMedia(message);
      if (!url) throw new Error("vide");
      wantPlay.current = true;
      setSrc(url);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }

  function onReady() {
    const el = ref.current;
    if (el && wantPlay.current) {
      wantPlay.current = false;
      el.play().catch(() => {});
    }
  }

  function seek(e) {
    const el = ref.current;
    const dur = el?.duration && isFinite(el.duration) ? el.duration : total;
    if (!el || !dur) return;
    const r = e.currentTarget.getBoundingClientRect();
    el.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * dur;
  }

  function cycleRate() {
    const next = (rateIdx + 1) % RATES.length;
    setRateIdx(next);
    if (ref.current) ref.current.playbackRate = RATES[next];
  }

  const dur = (ref.current?.duration && isFinite(ref.current.duration) ? ref.current.duration : total) || 0;
  const frac = dur ? Math.min(1, pos / dur) : 0;
  return (
    <div className={`voice ${isVoice ? "" : "audio-file"}`}>
      <button className="voice-play" onClick={toggle} disabled={loading} aria-label={playing ? "Pause" : "Lecture"}>
        {loading ? "⏳" : playing ? "❚❚" : "▶"}
      </button>
      <div className="voice-body">
        {isVoice ? (
          <div className="voice-wave" onClick={seek} role="slider" aria-label="Position">
            {bars.map((b, i) => (
              <span key={i} className={i / bars.length < frac ? "on" : ""} style={{ height: `${Math.max(12, b * 100)}%` }} />
            ))}
          </div>
        ) : (
          <div className="voice-title">{message.file?.name || attr?.title || "Audio"}</div>
        )}
        <div className="voice-meta">
          <span>{playing || pos > 0 ? fmtDur(pos) : fmtDur(dur)}</span>
          {src && (
            <button type="button" className="voice-rate" onClick={cycleRate}>
              {RATES[rateIdx]}×
            </button>
          )}
        </div>
        {error && <div className="voice-err">Lecture impossible sur cet appareil.</div>}
      </div>
      {src && (
        <audio
          ref={ref}
          src={src}
          preload="auto"
          playsInline
          onCanPlay={onReady}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setPos(0);
          }}
          onTimeUpdate={(e) => setPos(e.currentTarget.currentTime)}
          onError={() => setError(true)}
        />
      )}
    </div>
  );
}

function fmtSize(n) {
  const v = Number(n || 0);
  if (!v) return "";
  return v >= 1048576 ? (v / 1048576).toFixed(1) + " Mo" : Math.max(1, Math.round(v / 1024)) + " Ko";
}

function Player({ message, kind }) {
  const [src, setSrc] = useState(null);
  const [poster, setPoster] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pct, setPct] = useState(0);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let alive = true;
    if (kind === "video") loadThumb(message).then((u) => alive && setPoster(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [message.id]);

  async function load() {
    setLoading(true);
    setErr(false);
    setPct(0);
    try {
      const url = await loadFullMedia(message, setPct);
      if (!url) throw new Error("vide");
      setSrc(url);
    } catch {
      setErr(true);
    } finally {
      setLoading(false);
    }
  }

  if (src) {
    return (
      <video
        className={"media-img" + (message.videoNote ? " round-video" : "")}
        src={src}
        poster={poster || undefined}
        controls
        playsInline
        preload="auto"
        ref={(el) => el && el.paused && !el.dataset.started && ((el.dataset.started = "1"), el.play().catch(() => {}))}
      />
    );
  }
  const dur = message.file?.duration || message.document?.attributes?.find?.((a) => a.duration)?.duration;
  const size = fmtSize(message.file?.size);
  if (kind === "video") {
    return (
      <div className={"video-poster" + (message.videoNote ? " round-video" : "")} onClick={loading ? undefined : load} role="button">
        {poster ? <img src={poster} alt="" /> : <div className="vp-blank" />}
        <div className="vp-play">{loading ? `${pct}%` : err ? "↻" : "▶"}</div>
        {dur ? <span className="vp-dur">{fmtDur(dur)}</span> : null}
        {!loading && size ? <span className="vp-size">{err ? "Échec — toucher pour réessayer" : size}</span> : null}
        {loading && <div className="vp-bar"><i style={{ width: pct + "%" }} /></div>}
      </div>
    );
  }
  if (err) {
    return (
      <button className="file" onClick={load}>
        <span>⚠️</span>
        <span>Échec du chargement. Toucher pour réessayer.</span>
      </button>
    );
  }
  const label = message.voice ? "▶ Message vocal" : `▶ ${message.file?.name || "Audio"}`;
  return (
    <button className="file" onClick={load} disabled={loading}>
      <span>{loading ? "⏳" : "🎤"}</span>
      <span>
        {loading ? `Chargement… ${pct}%` : label}
        {dur ? <small> · {fmtDur(dur)}</small> : null}
      </span>
    </button>
  );
}

function DocFile({ message }) {
  const [pct, setPct] = useState(null);
  const name = message.file?.name || "Fichier";
  async function go() {
    if (pct !== null) return;
    setPct(0);
    try {
      await downloadFile(message, setPct);
    } finally {
      setPct(null);
    }
  }
  return (
    <button className="file" onClick={go}>
      <span>{pct === null ? "📎" : "⏳"}</span>
      <span>
        {name}
        {message.file?.size ? <small> · {fmtSize(message.file.size)}</small> : null}
        {pct !== null ? <small> · {pct}%</small> : null}
      </span>
    </button>
  );
}

function Media({ message, onOpenImage }) {
  const [src, setSrc] = useState(null);
  const isPhoto = Boolean(message.photo);
  const mime = message.file?.mimeType || message.document?.mimeType || "";
  const isVideo = (Boolean(message.video) || /^video\//.test(mime)) && !message.sticker && !message.gif;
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
  if (isVoice) return <VoicePlayer message={message} />;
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
  if (message.document) return <DocFile message={message} />;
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
  useEffect(() => {
    let alive = true;
    loadFullMedia(message).then((u) => alive && setSrc(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [message.id]);
  return src ? (
    <video className={className} src={src} autoPlay loop muted playsInline />
  ) : (
    <div className="media-placeholder">Chargement…</div>
  );
}

function StaticSticker({ message }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    let alive = true;
    loadFullMedia(message).then((u) => alive && setSrc(u)).catch(() => {});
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


function optionKey(value) {
  if (!value) return "";
  return Array.from(value).join(",");
}

function PollCard({ message, onVote }) {
  const media = message.media;
  const poll = media?.poll;
  const results = media?.results;
  if (!poll) return null;
  const answers = poll.answers || [];
  const counts = results?.results || [];
  const total = Number(results?.totalVoters || counts.reduce((sum, r) => sum + (r.voters || 0), 0));
  const voted = counts.some((r) => r.chosen);
  const closed = Boolean(poll.closed);
  return (
    <div className="poll-card">
      <div className="poll-label">📊 SONDAGE {poll.publicVoters ? "PUBLIC" : "ANONYME"}</div>
      <b className="poll-question">{poll.question?.text || poll.question || "Sondage"}</b>
      <div className="poll-options">
        {answers.map((answer, i) => {
          const stat = counts.find((r) => optionKey(r.option) === optionKey(answer.option));
          const votes = Number(stat?.voters || 0);
          const percent = total ? Math.round((votes / total) * 100) : 0;
          return (
            <button key={optionKey(answer.option) || i} type="button" className={`poll-option ${stat?.chosen ? "chosen" : ""}`} disabled={closed || voted || !onVote} onClick={() => onVote(message, answer.option)}>
              <span className="poll-option-top"><span>{stat?.chosen ? "● " : "◯ "}{answer.text}</span><b>{total ? `${percent}%` : ""}</b></span>
              {total > 0 && <span className="poll-bar"><i style={{ width: `${percent}%` }} /></span>}
            </button>
          );
        })}
      </div>
      <div className="poll-foot">{total} vote{total > 1 ? "s" : ""}{closed ? " · Terminé" : voted ? " · Votre vote est enregistré" : " · Touchez une réponse pour voter"}</div>
    </div>
  );
}

function StructuredMedia({ message, onVote }) {
  const media = message.media;
  if (!media) return null;
  if (media.className === "MessageMediaPoll") return <PollCard message={message} onVote={onVote} />;
  if (media.className === "MessageMediaGeo" || media.className === "MessageMediaGeoLive") {
    const geo = media.geo;
    if (!geo || !Number.isFinite(Number(geo.lat)) || !Number.isFinite(Number(geo.long))) return <div className="structured-card">📍 Position partagée</div>;
    const url = `https://www.openstreetmap.org/?mlat=${geo.lat}&mlon=${geo.long}#map=16/${geo.lat}/${geo.long}`;
    return <a className="structured-card" href={url} target="_blank" rel="noreferrer noopener"><span className="structured-icon">📍</span><span><b>Position partagée</b><small>Ouvrir la carte</small></span></a>;
  }
  if (media.className === "MessageMediaContact") {
    const name = [media.firstName, media.lastName].filter(Boolean).join(" ") || "Contact";
    return <div className="structured-card"><span className="structured-icon">👤</span><span><b>{name}</b><small>{media.phoneNumber}</small></span>{media.phoneNumber && <a className="contact-call" href={`tel:${media.phoneNumber}`}>Appeler</a>}</div>;
  }
  return null;
}

export default function Message({ message, entity, showSender, highlight, handlers }) {
  const { onReply, onEdit, onDelete, onForward, onReact, onOpenImage, onJumpTo, onVote } = handlers;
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
        {!web && <StructuredMedia message={message} onVote={onVote} />}
        {!web && !["MessageMediaPoll", "MessageMediaGeo", "MessageMediaGeoLive", "MessageMediaContact"].includes(message.media?.className) &&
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
