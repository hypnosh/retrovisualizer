import { useCallback, useEffect, useRef, useState } from "react";

const BARS = 32;
const ROWS = 18;
const GAP = 2;

type Source = "mic" | "file" | "tab" | null;

// Color by row: green -> yellow-green -> yellow -> orange -> red
function rowColor(row: number): string {
  const t = row / (ROWS - 1);
  const hue = 130 - t * 130;
  return `hsl(${hue}, 95%, 52%)`;
}

// Logarithmic bin grouping: bass left, treble right
function buildBands(binCount: number): Array<[number, number]> {
  const bands: Array<[number, number]> = [];
  const min = 1;
  const max = Math.floor(binCount * 0.85);
  for (let i = 0; i < BARS; i++) {
    const a = Math.floor(min * Math.pow(max / min, i / BARS));
    let b = Math.floor(min * Math.pow(max / min, (i + 1) / BARS));
    if (b <= a) b = a + 1;
    bands.push([a, b]);
  }
  return bands;
}

export default function Visualizer() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const audioElRef = useRef<HTMLAudioElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<AudioNode | null>(null);
  const mediaElNodeRef = useRef<MediaElementAudioSourceNode | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);
  const peaksRef = useRef<number[]>(new Array(BARS).fill(0));
  const peakHoldRef = useRef<number[]>(new Array(BARS).fill(0));
  const objectUrlRef = useRef<string | null>(null);

  const [source, setSource] = useState<Source>(null);
  const [error, setError] = useState<string | null>(null);
  const [tabSupported, setTabSupported] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [fileName, setFileName] = useState<string | null>(null);

  useEffect(() => {
    setTabSupported(
      typeof navigator !== "undefined" &&
        !!navigator.mediaDevices &&
        typeof navigator.mediaDevices.getDisplayMedia === "function",
    );
  }, []);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const g = canvas.getContext("2d");
    if (!g) return;

    const width = Math.max(1, Math.floor(wrap.clientWidth));
    const block = Math.max(3, Math.floor((width - GAP * (BARS + 1)) / BARS));
    const cw = BARS * block + (BARS + 1) * GAP;
    const blockH = Math.max(3, Math.floor(block * 0.45));
    const ch = ROWS * blockH + (ROWS + 1) * GAP;
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }
    g.imageSmoothingEnabled = false;
    const styles = getComputedStyle(canvas);
    g.fillStyle = styles.getPropertyValue("--viz-bg") || "#05060f";
    g.fillRect(0, 0, cw, ch);

    const analyser = analyserRef.current;
    const levels = new Array<number>(BARS).fill(0);
    if (analyser) {
      const data = new Uint8Array(analyser.frequencyBinCount);
      analyser.getByteFrequencyData(data);
      const bands = buildBands(data.length);
      bands.forEach(([a, b], i) => {
        let sum = 0;
        for (let k = a; k < b; k++) sum += data[k] ?? 0;
        const avg = sum / (b - a) / 255;
        levels[i] = Math.round(avg * ROWS);
      });
    }

    const peaks = peaksRef.current;
    const hold = peakHoldRef.current;
    for (let i = 0; i < BARS; i++) {
      const lvl = Math.max(analyser ? 0 : 1, levels[i] ?? 0);
      const x = GAP + i * (block + GAP);
      if (lvl >= (peaks[i] ?? 0)) {
        peaks[i] = lvl;
        hold[i] = 30;
      } else if ((hold[i] ?? 0) > 0) {
        hold[i] = (hold[i] ?? 0) - 1;
      } else {
        peaks[i] = Math.max(0, (peaks[i] ?? 0) - 0.15);
      }
      for (let r = 0; r < ROWS; r++) {
        const y = ch - GAP - (r + 1) * blockH - r * GAP;
        if (r < lvl) {
          g.globalAlpha = 1;
          g.fillStyle = rowColor(r);
        } else {
          g.globalAlpha = 1;
          g.fillStyle = "#11142a";
        }
        g.fillRect(x, y, block, blockH);
      }
      const pr = Math.floor(peaks[i] ?? 0);
      if (analyser && pr > 0 && pr <= ROWS) {
        const r = pr - 1;
        const y = ch - GAP - (r + 1) * blockH - r * GAP;
        g.fillStyle = rowColor(r);
        g.fillRect(x, y, block, blockH);
        g.fillStyle = "rgba(255,255,255,0.55)";
        g.fillRect(x, y, block, Math.max(1, Math.floor(blockH / 3)));
      }
    }
    rafRef.current = requestAnimationFrame(draw);
  }, []);

  useEffect(() => {
    rafRef.current = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafRef.current);
  }, [draw]);

  const teardown = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (sourceNodeRef.current && sourceNodeRef.current !== mediaElNodeRef.current) {
      sourceNodeRef.current.disconnect();
    }
    sourceNodeRef.current = null;
    const el = audioElRef.current;
    if (el) el.pause();
    setPlaying(false);
    peaksRef.current.fill(0);
  }, []);

  useEffect(() => {
    return () => {
      teardown();
      mediaElNodeRef.current?.disconnect();
      analyserRef.current?.disconnect();
      ctxRef.current?.close();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, [teardown]);

  const ensureCtx = async () => {
    if (!ctxRef.current) {
      const Ctx =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.8;
      ctxRef.current = ctx;
      analyserRef.current = analyser;
    }
    if (ctxRef.current.state === "suspended") await ctxRef.current.resume();
    return { ctx: ctxRef.current, analyser: analyserRef.current! };
  };

  const connectStream = async (stream: MediaStream, kind: Source) => {
    const { ctx, analyser } = await ensureCtx();
    mediaElNodeRef.current?.disconnect();
    analyser.disconnect();
    const node = ctx.createMediaStreamSource(stream);
    node.connect(analyser); // not to destination: avoid feedback
    streamRef.current = stream;
    sourceNodeRef.current = node;
    setSource(kind);
  };

  const startMic = async () => {
    setError(null);
    teardown();
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("MIC NOT SUPPORTED IN THIS BROWSER");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      await connectStream(stream, "mic");
    } catch {
      setSource(null);
      setError("MIC ACCESS DENIED. ALLOW IT AND TRY AGAIN");
    }
  };

  const startTab = async () => {
    setError(null);
    teardown();
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ audio: true, video: true });
      stream.getVideoTracks().forEach((t) => t.stop());
      if (stream.getAudioTracks().length === 0) {
        stream.getTracks().forEach((t) => t.stop());
        setSource(null);
        setError("NO AUDIO SHARED. TICK 'SHARE TAB AUDIO'");
        return;
      }
      stream.getAudioTracks()[0]?.addEventListener("ended", () => {
        setSource(null);
      });
      await connectStream(stream, "tab");
    } catch {
      setSource(null);
      setError("TAB SHARE CANCELLED OR NOT SUPPORTED");
    }
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError(null);
    teardown();
    const el = audioElRef.current;
    if (!el) return;
    try {
      const { ctx, analyser } = await ensureCtx();
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      el.src = url;
      el.volume = volume;
      if (!mediaElNodeRef.current) {
        mediaElNodeRef.current = ctx.createMediaElementSource(el);
      }
      mediaElNodeRef.current.disconnect();
      analyser.disconnect();
      mediaElNodeRef.current.connect(analyser);
      analyser.connect(ctx.destination);
      sourceNodeRef.current = mediaElNodeRef.current;
      setFileName(file.name);
      setSource("file");
      await el.play();
      setPlaying(true);
    } catch {
      setError("COULD NOT PLAY THAT FILE");
    }
  };

  const togglePlay = async () => {
    const el = audioElRef.current;
    if (!el) return;
    if (el.paused) {
      await ensureCtx();
      await el.play();
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-3">
        <button className="pixel-btn" data-active={source === "mic"} onClick={startMic}>
          Microphone
        </button>
        <button
          className="pixel-btn"
          data-active={source === "file"}
          onClick={() => fileInputRef.current?.click()}
        >
          Upload file
        </button>
        {tabSupported && (
          <button className="pixel-btn" data-active={source === "tab"} onClick={startTab}>
            Tab audio
          </button>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={onFile}
        />
      </div>
      {tabSupported && (
        <p className="text-[9px] leading-relaxed text-muted-foreground">
          Tab audio: Choose a tab and tick 'Share tab audio' (Chrome/Edge desktop)
        </p>
      )}

      {error && (
        <div role="alert" className="pixel-panel border-destructive px-3 py-2 text-[10px] text-destructive">
          ! {error}
        </div>
      )}

      {source === "file" && (
        <div className="pixel-panel flex flex-wrap items-center gap-4 px-3 py-3 text-[10px]">
          <button className="pixel-btn" onClick={togglePlay}>
            {playing ? "Pause" : "Play"}
          </button>
          <label className="flex items-center gap-2">
            VOL
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                if (audioElRef.current) audioElRef.current.volume = v;
              }}
              className="pixel-range"
              aria-label="Volume"
            />
          </label>
          <span className="min-w-0 truncate text-muted-foreground">{fileName}</span>
        </div>
      )}
      <audio ref={audioElRef} hidden onEnded={() => setPlaying(false)} />

      <div ref={wrapRef} className="pixel-panel crt relative w-full overflow-hidden p-0">
        <canvas ref={canvasRef} className="block w-full" style={{ imageRendering: "pixelated" }} />
        {!source && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="blink bg-background/80 px-3 py-2 text-[10px] text-foreground sm:text-xs">
              PRESS A SOURCE TO START
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
