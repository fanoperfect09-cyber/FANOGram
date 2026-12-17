// Message vidéo rond (comme dans Telegram) : caméra → image carrée recadrée → MediaRecorder.
// Telegram attend du MP4 (H.264). Si l'appareil ne sait enregistrer qu'en WebM, le destinataire peut voir un fichier vidéo normal.

export function videoNoteSupported() {
  return Boolean(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && HTMLCanvasElement.prototype.captureStream);
}

function pickMime() {
  const list = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4",
    "video/webm;codecs=vp8,opus",
    "video/webm",
  ];
  return list.find((m) => MediaRecorder.isTypeSupported(m)) || "";
}

export const videoNoteIsMp4 = () => pickMime().startsWith("video/mp4");

export function openCamera(facing = "user") {
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: facing, width: { ideal: 720 }, height: { ideal: 720 } },
    audio: { echoCancellation: true, noiseSuppression: true },
  });
}

/** Enregistre la caméra (déjà ouverte dans videoEl) en vidéo carrée. Retourne { stop() → {bytes,mime,seconds,size}, cancel() }. */
export function recordSquare(stream, videoEl, { size = 480 } = {}) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const g = canvas.getContext("2d");
  let raf = 0;
  const draw = () => {
    const vw = videoEl.videoWidth;
    const vh = videoEl.videoHeight;
    if (vw && vh) {
      const s = Math.min(vw, vh);
      g.drawImage(videoEl, (vw - s) / 2, (vh - s) / 2, s, s, 0, 0, size, size);
    }
    raf = requestAnimationFrame(draw);
  };
  draw();
  const out = canvas.captureStream(30);
  stream.getAudioTracks().forEach((t) => out.addTrack(t));
  const mime = pickMime();
  const mr = new MediaRecorder(out, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 1_200_000, audioBitsPerSecond: 64000 });
  const chunks = [];
  mr.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const t0 = Date.now();
  mr.start(250);
  return {
    stop: () =>
      new Promise((resolve) => {
        mr.onstop = async () => {
          cancelAnimationFrame(raf);
          const type = (mr.mimeType || mime || "video/mp4").split(";")[0];
          const blob = new Blob(chunks, { type });
          resolve({ bytes: new Uint8Array(await blob.arrayBuffer()), mime: type, seconds: (Date.now() - t0) / 1000, size });
        };
        mr.stop();
      }),
    cancel: () => {
      mr.onstop = null;
      try {
        mr.stop();
      } catch {}
      cancelAnimationFrame(raf);
    },
  };
}
