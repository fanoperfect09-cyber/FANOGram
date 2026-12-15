import React, { useEffect, useRef, useState } from "react";
import { deleteStory, loadStoryMedia, readStory } from "../telegram.js";
import Avatar from "./Avatar.jsx";
import { Icon } from "./Icons.jsx";
import { ago, humanError } from "../utils.js";

const PHOTO_MS = 5000;

function startIndex(g) {
  if (g.mine) return 0;
  const i = g.items.findIndex((it) => it.id > g.maxReadId);
  return i === -1 ? 0 : i;
}

export default function StoryViewer({ groups, start, onClose, onChanged }) {
  const [gi, setGi] = useState(start);
  const [ii, setIi] = useState(() => startIndex(groups[start]));
  const [media, setMedia] = useState(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [p, setP] = useState(0);
  const [paused, setPaused] = useState(false);
  const videoRef = useRef(null);
  const group = groups[gi];
  const item = group.items[ii];

  function close() {
    onChanged?.();
    onClose();
  }

  function next() {
    if (ii < group.items.length - 1) setIi(ii + 1);
    else if (gi < groups.length - 1) {
      setGi(gi + 1);
      setIi(startIndex(groups[gi + 1]));
    } else close();
  }

  function prev() {
    if (ii > 0) setIi(ii - 1);
    else if (gi > 0) {
      setGi(gi - 1);
      setIi(0);
    } else setP(0);
  }

  // Chargement du média et marquage comme vu
  useEffect(() => {
    let alive = true;
    setMedia(null);
    setLoading(true);
    setFailed(false);
    setP(0);
    loadStoryMedia(item)
      .then((m) => {
        if (!alive) return;
        setMedia(m);
        setFailed(!m);
        setLoading(false);
      })
      .catch(() => {
        if (alive) {
          setFailed(true);
          setLoading(false);
        }
      });
    if (!group.mine) readStory(group.entity, item.id);
    return () => {
      alive = false;
    };
  }, [gi, ii]);

  // Minuteur des photos (5 secondes)
  useEffect(() => {
    if (!media || media.isVideo || paused) return;
    const t = setInterval(() => setP((x) => Math.min(1, x + 50 / PHOTO_MS)), 50);
    return () => clearInterval(t);
  }, [media, paused]);

  useEffect(() => {
    if (p >= 1) next();
  }, [p]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (paused) v.pause();
    else v.play().catch(() => {});
  }, [paused, media]);

  useEffect(() => {
    const k = (e) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  async function remove() {
    if (!window.confirm("Supprimer ce statut ?")) return;
    try {
      await deleteStory(item.id);
      close();
    } catch (e) {
      alert(humanError(e));
    }
  }

  return (
    <div className="story-overlay">
      <div className="story-frame">
        <div className="story-bars">
          {group.items.map((_, k) => (
            <span key={k}>
              <i style={{ width: `${k < ii ? 100 : k === ii ? p * 100 : 0}%` }} />
            </span>
          ))}
        </div>

        <div className="story-head">
          <Avatar entity={group.entity} title={group.name} size={36} />
          <div className="story-who">
            <b>{group.mine ? "Mon statut" : group.name}</b>
            <small>{ago(item.date)}</small>
          </div>
          <span className="grow" />
          {group.mine && (
            <button className="story-btn" onClick={remove} aria-label="Supprimer">
              🗑
            </button>
          )}
          <button className="story-btn" onClick={close} aria-label="Fermer">
            <Icon name="close" size={22} />
          </button>
        </div>

        <div className="story-media">
          {loading && <div className="spinner" />}
          {failed && <p className="muted">Impossible de charger ce statut.</p>}
          {media &&
            (media.isVideo ? (
              <video
                ref={videoRef}
                src={media.url}
                playsInline
                autoPlay
                onTimeUpdate={(e) => setP(Math.min(0.999, e.target.currentTime / (e.target.duration || 1)))}
                onEnded={next}
              />
            ) : (
              <img src={media.url} alt="" />
            ))}
        </div>

        <button className="story-zone left" onClick={prev} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} aria-label="Précédent" />
        <button className="story-zone right" onClick={next} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} aria-label="Suivant" />

        {item.caption && <div className="story-caption">{item.caption}</div>}
      </div>
    </div>
  );
}
