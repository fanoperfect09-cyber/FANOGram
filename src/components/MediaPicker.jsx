import React, { useEffect, useRef, useState } from "react";
import EmojiPicker from "./EmojiPicker.jsx";
import {
  getRecentStickers,
  getSavedGifs,
  getStickerSet,
  getStickerSets,
  loadDocThumb,
  searchGifs,
} from "../telegram.js";

// Charge la miniature seulement quand l'élément devient visible (listes longues)
function LazyThumb({ doc, className, onClick, label }) {
  const [src, setSrc] = useState(null);
  const [seen, setSeen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: "120px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    let alive = true;
    if (seen) loadDocThumb(doc).then((u) => alive && setSrc(u)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [seen, doc.id?.toString()]);

  return (
    <button type="button" ref={ref} className={className} onClick={onClick} aria-label={label}>
      {src ? <img src={src} alt="" draggable={false} /> : <span className="thumb-ph" />}
    </button>
  );
}

function StickersTab({ onSticker }) {
  const [sets, setSets] = useState(null);
  const [recent, setRecent] = useState([]);
  const [active, setActive] = useState("recent");
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getStickerSets().then(setSets).catch(() => setSets([]));
    getRecentStickers().then(setRecent).catch(() => {});
  }, []);

  useEffect(() => {
    if (active === "recent") {
      setDocs(recent);
      return;
    }
    const set = sets?.find((s) => String(s.id) === active);
    if (!set) return;
    let alive = true;
    setLoading(true);
    getStickerSet(set)
      .then((d) => alive && setDocs(d))
      .catch(() => alive && setDocs([]))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [active, sets, recent]);

  // Si aucun récent, on ouvre le premier pack
  useEffect(() => {
    if (active === "recent" && recent.length === 0 && sets?.length) setActive(String(sets[0].id));
  }, [sets, recent]);

  return (
    <div className="sticker-pane">
      <div className="sticker-grid">
        {sets === null && <p className="muted pad small">Chargement des stickers…</p>}
        {sets && !sets.length && !recent.length && (
          <p className="muted pad small">
            Aucun pack de stickers. Ajoutez-en depuis l'application Telegram : ils apparaîtront ici.
          </p>
        )}
        {loading && <p className="muted pad small">Chargement…</p>}
        {docs.map((d) => (
          <LazyThumb key={String(d.id)} doc={d} className="sticker-cell" label="Envoyer ce sticker" onClick={() => onSticker(d)} />
        ))}
      </div>
      <div className="pack-row">
        <button type="button" className={active === "recent" ? "on" : ""} onClick={() => setActive("recent")} title="Récents">
          🕘
        </button>
        {(sets || []).map((s) => (
          <PackIcon key={String(s.id)} set={s} on={active === String(s.id)} onClick={() => setActive(String(s.id))} />
        ))}
      </div>
    </div>
  );
}

// Icône d'un pack = miniature de son premier sticker
function PackIcon({ set, on, onClick }) {
  const [first, setFirst] = useState(null);
  useEffect(() => {
    let alive = true;
    getStickerSet(set)
      .then((d) => alive && setFirst(d[0] || null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [String(set.id)]);
  return first ? (
    <LazyThumb doc={first} className={`pack-ico ${on ? "on" : ""}`} label={set.title} onClick={onClick} />
  ) : (
    <button type="button" className="pack-ico" onClick={onClick} title={set.title}>
      <span className="thumb-ph" />
    </button>
  );
}

function GifsTab({ entity, onGif }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    setError("");
    const s = q.trim();
    const t = setTimeout(
      () => {
        const p = s.length >= 2 ? searchGifs(s, entity) : getSavedGifs();
        p.then((r) => alive && setItems(r)).catch(() => {
          if (alive) {
            setItems([]);
            setError("Recherche de GIF indisponible pour le moment.");
          }
        });
      },
      s.length >= 2 ? 500 : 0
    );
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <div className="gif-pane">
      <input className="search full" placeholder="Rechercher un GIF" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="gif-grid">
        {items === null && <p className="muted pad small">Chargement…</p>}
        {items && !items.length && (
          <p className="muted pad small">{error || (q.trim().length >= 2 ? "Aucun GIF trouvé." : "Aucun GIF enregistré. Tapez un mot pour en chercher.")}</p>
        )}
        {(items || []).map((d) => (
          <LazyThumb key={String(d.id)} doc={d} className="gif-cell" label="Envoyer ce GIF" onClick={() => onGif(d)} />
        ))}
      </div>
    </div>
  );
}

export default function MediaPicker({ entity, onEmoji, onSticker, onGif }) {
  const [tab, setTab] = useState("emoji");
  return (
    <div className="media-picker">
      <div className="mp-tabs">
        <button type="button" className={tab === "emoji" ? "on" : ""} onClick={() => setTab("emoji")}>
          😊 Emojis
        </button>
        <button type="button" className={tab === "stickers" ? "on" : ""} onClick={() => setTab("stickers")}>
          🖼 Stickers
        </button>
        <button type="button" className={tab === "gif" ? "on" : ""} onClick={() => setTab("gif")}>
          GIF
        </button>
      </div>
      {tab === "emoji" && <EmojiPicker onPick={onEmoji} />}
      {tab === "stickers" && <StickersTab onSticker={onSticker} />}
      {tab === "gif" && <GifsTab entity={entity} onGif={onGif} />}
    </div>
  );
}
