// Préparation des fichiers avant envoi à Telegram.
// GramJS n'accepte pas toujours un objet File du navigateur (surtout sur mobile) : on le convertit en
// CustomFile + Buffer. Les photos sont réduites (comme dans Telegram), les vidéos reçoivent leur durée
// et leurs dimensions pour être lisibles sans téléchargement.
import { Api } from "telegram";
import { CustomFile } from "telegram/client/uploads";
import { Buffer } from "buffer";

const MAX_SIDE = 2560;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Image illisible"));
    };
    img.src = url;
  });
}

async function compressImage(file) {
  const img = await loadImage(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const blob = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.87));
  if (!blob) throw new Error("Compression impossible");
  return blob;
}

function videoInfo(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = (info) => {
      URL.revokeObjectURL(url);
      resolve(info);
    };
    v.onloadedmetadata = () => done({ duration: v.duration || 0, w: v.videoWidth || 0, h: v.videoHeight || 0 });
    v.onerror = () => done(null);
    setTimeout(() => done(null), 6000);
    v.src = url;
  });
}

async function toCustomFile(blobOrFile, name) {
  const buffer = Buffer.from(await blobOrFile.arrayBuffer());
  return new CustomFile(name, buffer.length, "", buffer);
}

// Photo de profil : recadrage carré au centre, 640 px, JPEG (format attendu par Telegram)
export async function prepareProfilePhoto(file) {
  const img = await loadImage(file);
  const side = Math.min(img.naturalWidth, img.naturalHeight);
  const out = Math.min(640, side);
  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = out;
  const sx = (img.naturalWidth - side) / 2;
  const sy = (img.naturalHeight - side) / 2;
  canvas.getContext("2d").drawImage(img, sx, sy, side, side, 0, 0, out, out);
  const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", 0.92));
  if (!blob) throw new Error("Image illisible");
  return toCustomFile(blob, "profil.jpg");
}

// Renvoie { file, kind: "photo" | "video" | "document", opts }
export async function prepareFile(file, { asFile = false } = {}) {
  const type = (file.type || "").toLowerCase();
  const name = file.name || "fichier";

  if (!asFile && type.startsWith("image/") && type !== "image/gif" && type !== "image/svg+xml") {
    try {
      const blob = await compressImage(file);
      const base = name.replace(/\.[^.]+$/, "") || "photo";
      return { file: await toCustomFile(blob, `${base}.jpg`), kind: "photo", opts: { forceDocument: false } };
    } catch {
      // format non lisible par le navigateur (ex. HEIC) : on l'envoie tel quel, en fichier
    }
  }

  if (!asFile && type.startsWith("video/")) {
    const info = await videoInfo(file);
    const attrs = [];
    if (info) {
      attrs.push(
        new Api.DocumentAttributeVideo({
          duration: Math.max(1, Math.round(info.duration)),
          w: info.w,
          h: info.h,
          supportsStreaming: true,
        })
      );
    }
    return {
      file: await toCustomFile(file, name),
      kind: "video",
      opts: { forceDocument: false, mimeType: type || "video/mp4", attributes: attrs, supportsStreaming: true },
    };
  }

  return {
    file: await toCustomFile(file, name),
    kind: "document",
    opts: { forceDocument: asFile || !type.startsWith("image/"), mimeType: type || "application/octet-stream" },
  };
}
