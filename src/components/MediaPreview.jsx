import React, { useEffect, useMemo, useRef, useState } from "react";

const MAX_BYTES = 2 * 1024 * 1024 * 1024; // 2 Go (limite Telegram sans Premium)

const sizeText = (n) =>
  n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} Mo` : `${Math.max(1, Math.round(n / 1024))} Ko`;

function Thumb({ file, url, onRemove }) {
  const [broken, setBroken] = useState(false);
  const isImg = file.type.startsWith("image/") && !broken;
  const isVid = file.type.startsWith("video/") && !broken;
  return (
    <div className="pv-item">
      {isImg ? (
        <img src={url} alt="" onError={() => setBroken(true)} />
      ) : isVid ? (
        <video src={url} muted preload="metadata" onError={() => setBroken(true)} />
      ) : (
        <div className="pv-file">
          <span>📎</span>
          <b>{file.name}</b>
          <small>{sizeText(file.size)}</small>
        </div>
      )}
      <button type="button" className="pv-x" onClick={onRemove} aria-label="Retirer ce fichier">
        ✕
      </button>
      {file.size > MAX_BYTES && <div className="pv-too-big">Trop lourd</div>}
    </div>
  );
}

export default function MediaPreview({ files, caption: initialCaption, onChange, onSend, onCancel }) {
  const [caption, setCaption] = useState(initialCaption || "");
  const [asFile, setAsFile] = useState(false);
  const addRef = useRef(null);

  // Adresses temporaires pour afficher les aperçus (libérées quand on ferme)
  const urls = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);

  const hasImage = files.some((f) => f.type.startsWith("image/"));
  const tooBig = files.some((f) => f.size > MAX_BYTES);
  const total = files.reduce((a, f) => a + f.size, 0);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onCancel(caption);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [caption]);

  const remove = (i) => {
    const next = files.filter((_, k) => k !== i);
    if (!next.length) onCancel(caption);
    else onChange(next);
  };

  return (
    <div className="overlay" onClick={() => onCancel(caption)}>
      <div className="modal pv-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <b>{files.length > 1 ? `Envoyer ${files.length} fichiers` : "Envoyer un fichier"}</b>
          <button type="button" className="icon-btn" onClick={() => onCancel(caption)} aria-label="Fermer">
            ✕
          </button>
        </div>

        <div className={`pv-grid ${files.length === 1 ? "single" : ""}`}>
          {files.map((f, i) => (
            <Thumb key={`${f.name}-${f.size}-${i}`} file={f} url={urls[i]} onRemove={() => remove(i)} />
          ))}
          <button type="button" className="pv-add" onClick={() => addRef.current?.click()} aria-label="Ajouter des fichiers">
            ＋
          </button>
          <input
            ref={addRef}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              const more = Array.from(e.target.files || []);
              e.target.value = "";
              if (more.length) onChange([...files, ...more]);
            }}
          />
        </div>

        {files.length > 10 && (
          <p className="pv-note">Plus de 10 fichiers : ils partiront en plusieurs albums.</p>
        )}
        {hasImage && (
          <label className="pv-check">
            <input type="checkbox" checked={asFile} onChange={(e) => setAsFile(e.target.checked)} />
            <span>Envoyer sans compression (qualité d’origine, en fichier)</span>
          </label>
        )}
        {tooBig && <p className="pv-error">Un fichier dépasse 2 Go : retirez-le pour pouvoir envoyer.</p>}

        <div className="pv-foot">
          <input
            className="pv-caption"
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Ajouter une légende…"
            maxLength={1024}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !tooBig) onSend({ files, caption: caption.trim(), asFile });
            }}
          />
          <div className="pv-actions">
            <span className="muted small">{sizeText(total)}</span>
            <span className="grow" />
            <button type="button" className="pv-btn ghost" onClick={() => onCancel(caption)}>
              Annuler
            </button>
            <button
              type="button"
              className="pv-btn"
              disabled={tooBig}
              onClick={() => onSend({ files, caption: caption.trim(), asFile })}
            >
              Envoyer{files.length > 1 ? ` (${files.length})` : ""}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
