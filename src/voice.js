// Enregistrement de messages vocaux au format Telegram : Opus dans un conteneur Ogg (audio/ogg).
// Le MediaRecorder des navigateurs produit du WebM, que Telegram affiche comme un simple fichier audio.
// On capture donc le son brut, on l'encode en Opus (WebCodecs) et on écrit nous-mêmes le conteneur Ogg.

const RATE = 48000;
const FRAME = 960; // 20 ms à 48 kHz
const PRESKIP = 312;

export function voiceEncoderSupported() {
  return Boolean(
    typeof window !== "undefined" &&
      window.AudioEncoder &&
      window.AudioData &&
      (window.AudioContext || window.webkitAudioContext) &&
      navigator.mediaDevices?.getUserMedia
  );
}

// ---------- Conteneur Ogg ----------
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let crc = 0;
  for (let i = 0; i < bytes.length; i++) crc = ((crc << 8) ^ CRC_TABLE[((crc >>> 24) & 0xff) ^ bytes[i]]) >>> 0;
  return crc >>> 0;
}

function oggPage(packets, { serial, seq, granule, bos, eos, continued }) {
  const segs = [];
  for (const p of packets) {
    let n = p.length;
    while (n >= 255) {
      segs.push(255);
      n -= 255;
    }
    segs.push(n);
  }
  const bodyLen = packets.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(27 + segs.length + bodyLen);
  const dv = new DataView(out.buffer);
  out.set([0x4f, 0x67, 0x67, 0x53, 0], 0); // "OggS", version 0
  out[5] = (continued ? 1 : 0) | (bos ? 2 : 0) | (eos ? 4 : 0);
  dv.setUint32(6, granule >>> 0, true);
  dv.setUint32(10, Math.floor(granule / 4294967296) >>> 0, true);
  dv.setUint32(14, serial, true);
  dv.setUint32(18, seq, true);
  dv.setUint32(22, 0, true); // somme de contrôle, calculée ensuite
  out[26] = segs.length;
  out.set(segs, 27);
  let o = 27 + segs.length;
  for (const p of packets) {
    out.set(p, o);
    o += p.length;
  }
  dv.setUint32(22, crc32(out), true);
  return out;
}

export function buildOggOpus(packets, samplesPerPacket = FRAME) {
  const serial = (Math.random() * 0xffffffff) >>> 0;
  const head = new Uint8Array(19);
  head.set(new TextEncoder().encode("OpusHead"), 0);
  head[8] = 1;
  head[9] = 1; // mono
  new DataView(head.buffer).setUint16(10, PRESKIP, true);
  new DataView(head.buffer).setUint32(12, RATE, true);
  new DataView(head.buffer).setUint16(16, 0, true);
  head[18] = 0;
  const vendor = new TextEncoder().encode("FANOGram");
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  tags.set(new TextEncoder().encode("OpusTags"), 0);
  new DataView(tags.buffer).setUint32(8, vendor.length, true);
  tags.set(vendor, 12);
  new DataView(tags.buffer).setUint32(12 + vendor.length, 0, true);

  const pages = [
    oggPage([head], { serial, seq: 0, granule: 0, bos: true }),
    oggPage([tags], { serial, seq: 1, granule: 0 }),
  ];
  const PER_PAGE = 25;
  let seq = 2;
  let granule = 0;
  for (let i = 0; i < packets.length; i += PER_PAGE) {
    const group = packets.slice(i, i + PER_PAGE);
    granule += group.length * samplesPerPacket;
    const last = i + PER_PAGE >= packets.length;
    pages.push(oggPage(group, { serial, seq: seq++, granule: granule + PRESKIP, eos: last }));
  }
  const total = pages.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of pages) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

// ---------- Forme d'onde (5 bits par barre, comme dans Telegram) ----------
export function packWaveform(values) {
  const n = values.length;
  const bytes = new Uint8Array(Math.ceil((n * 5) / 8) + 1);
  for (let i = 0; i < n; i++) {
    const v = Math.max(0, Math.min(31, values[i] | 0));
    const bit = i * 5;
    const idx = bit >> 3;
    const shift = bit & 7;
    bytes[idx] |= (v << shift) & 0xff;
    bytes[idx + 1] |= v >> (8 - shift);
  }
  return bytes;
}

export function unpackWaveform(buf, bars = 40) {
  if (!buf || !buf.length) return null;
  const arr = Uint8Array.from(buf);
  const n = Math.floor((arr.length * 8) / 5);
  const vals = [];
  for (let i = 0; i < n; i++) {
    const bit = i * 5;
    const idx = bit >> 3;
    const shift = bit & 7;
    const word = arr[idx] | ((arr[idx + 1] || 0) << 8);
    vals.push((word >> shift) & 31);
  }
  const out = [];
  for (let i = 0; i < bars; i++) {
    const a = Math.floor((i * vals.length) / bars);
    const b = Math.max(a + 1, Math.floor(((i + 1) * vals.length) / bars));
    let m = 0;
    for (let k = a; k < b && k < vals.length; k++) m = Math.max(m, vals[k]);
    out.push(m / 31);
  }
  return out;
}

function downsamplePeaks(peaks, bars = 100) {
  const out = [];
  const max = Math.max(0.001, ...peaks);
  for (let i = 0; i < bars; i++) {
    const a = Math.floor((i * peaks.length) / bars);
    const b = Math.max(a + 1, Math.floor(((i + 1) * peaks.length) / bars));
    let m = 0;
    for (let k = a; k < b && k < peaks.length; k++) m = Math.max(m, peaks[k]);
    out.push(Math.round((m / max) * 31));
  }
  return out;
}

const WORKLET = `
class Grab extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor("fano-grab", Grab);
`;

// Démarre l'enregistrement. Renvoie { stop(), cancel() } ; stop() donne { bytes, mime, seconds, waveform }.
export async function startVoice() {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx({ sampleRate: RATE });
  if (ctx.state === "suspended") await ctx.resume();
  const realRate = ctx.sampleRate;

  const packets = [];
  const peaks = [];
  let pending = new Float32Array(0);
  let timestamp = 0;
  let encoderError = null;

  const encoder = new AudioEncoder({
    output: (chunk) => {
      const b = new Uint8Array(chunk.byteLength);
      chunk.copyTo(b);
      packets.push(b);
    },
    error: (e) => {
      encoderError = e;
    },
  });
  encoder.configure({
    codec: "opus",
    sampleRate: realRate,
    numberOfChannels: 1,
    bitrate: 32000,
    opus: { frameDuration: 20000, application: "voip", signal: "voice" },
  });

  const frameSize = Math.round(realRate * 0.02);
  function feed(samples) {
    let sum = 0;
    for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
    peaks.push(Math.sqrt(sum / Math.max(1, samples.length)));
    const merged = new Float32Array(pending.length + samples.length);
    merged.set(pending);
    merged.set(samples, pending.length);
    let off = 0;
    while (merged.length - off >= frameSize) {
      const frame = merged.slice(off, off + frameSize);
      off += frameSize;
      encoder.encode(
        new AudioData({
          format: "f32-planar",
          sampleRate: realRate,
          numberOfFrames: frameSize,
          numberOfChannels: 1,
          timestamp,
          data: frame,
        })
      );
      timestamp += 20000;
    }
    pending = merged.slice(off);
  }

  const source = ctx.createMediaStreamSource(stream);
  let node;
  let stopNodes;
  if (ctx.audioWorklet && window.AudioWorkletNode) {
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "application/javascript" }));
    await ctx.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    node = new AudioWorkletNode(ctx, "fano-grab", { numberOfOutputs: 0 });
    node.port.onmessage = (e) => feed(e.data);
    source.connect(node);
    stopNodes = () => node.disconnect();
  } else {
    node = ctx.createScriptProcessor(2048, 1, 1);
    node.onaudioprocess = (e) => feed(new Float32Array(e.inputBuffer.getChannelData(0)));
    const mute = ctx.createGain();
    mute.gain.value = 0;
    source.connect(node);
    node.connect(mute);
    mute.connect(ctx.destination);
    stopNodes = () => node.disconnect();
  }

  const started = Date.now();
  let finished = false;
  async function close() {
    if (finished) return;
    finished = true;
    try {
      stopNodes();
      source.disconnect();
    } catch {}
    stream.getTracks().forEach((t) => t.stop());
    try {
      await ctx.close();
    } catch {}
  }

  return {
    async stop() {
      await close();
      try {
        if (pending.length) {
          const padded = new Float32Array(frameSize);
          padded.set(pending);
          encoder.encode(
            new AudioData({
              format: "f32-planar",
              sampleRate: realRate,
              numberOfFrames: frameSize,
              numberOfChannels: 1,
              timestamp,
              data: padded,
            })
          );
        }
        await encoder.flush();
        encoder.close();
      } catch (e) {
        encoderError = encoderError || e;
      }
      if (encoderError || !packets.length) throw new Error("L'enregistrement audio a échoué.");
      const seconds = Math.max(1, Math.round(packets.length * 0.02));
      return {
        bytes: buildOggOpus(packets, FRAME),
        mime: "audio/ogg",
        seconds,
        waveform: packWaveform(downsamplePeaks(peaks, 100)),
        elapsed: (Date.now() - started) / 1000,
      };
    },
    async cancel() {
      await close();
      try {
        encoder.close();
      } catch {}
    },
  };
}
