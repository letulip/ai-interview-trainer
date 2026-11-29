// Запись ответов в браузере – перенос english-karta/src/lib/recorder.ts.
// Chrome пишет webm/opus, Safari – mp4/aac; расшифровка (этап 3) понимает оба.
// Отличия от оригинала: микрофон отпускается после записи (гаснет значок записи), ошибки доступа переводятся
// в понятный текст, сигнал старта и индикатор уровня делят один AudioContext (его включает жест – нужно для iOS)
// и не роняют запись, если звук в браузере недоступен.

export interface MicInfo {
  label: string;
  settings: MediaTrackSettings;
}

let stream: MediaStream | null = null;
let pending: Promise<MediaStream> | null = null;
// Номер «включения»: releaseMic() его меняет, и запрос доступа, ответ на который пришёл позже, сразу гасится.
let generation = 0;

/** Есть ли в браузере всё для записи. */
export function micSupported(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';
}

/** Поток микрофона; одновременные вызовы делят один запрос доступа, а не открывают второй поток. */
export function getMic(): Promise<MediaStream> {
  if (stream && stream.getAudioTracks().some((t) => t.readyState === 'live')) return Promise.resolve(stream);
  if (pending) return pending;
  const gen = generation;
  const request = navigator.mediaDevices.getUserMedia({ audio: true }).then(
    (s) => {
      if (pending === request) pending = null;
      if (gen !== generation) {
        s.getTracks().forEach((t) => t.stop());
        throw new DOMException('Микрофон уже отпущен', 'AbortError');
      }
      stream = s;
      return s;
    },
    (e: unknown) => {
      if (pending === request) pending = null;
      throw e;
    },
  );
  pending = request;
  return request;
}

/** Отпустить микрофон: дорожки останавливаются, значок записи в браузере гаснет; запоздавший доступ – тоже. */
export function releaseMic(): void {
  generation += 1;
  pending = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
}

export function micInfo(s: MediaStream): MicInfo {
  const track = s.getAudioTracks()[0];
  return { label: track?.label ?? '', settings: track?.getSettings() ?? {} };
}

/** Почему не вышло включить микрофон – по-русски, с выходом: ответ без записи. */
export function micErrorText(e: unknown): string {
  const name = e instanceof Error || (typeof DOMException !== 'undefined' && e instanceof DOMException) ? (e as Error).name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Браузер не дал доступ к микрофону. Его можно разрешить в настройках сайта – значок слева от адреса.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'Микрофон не найден.';
  if (name === 'NotReadableError' || name === 'AbortError') return 'Микрофон занят другой программой или недоступен.';
  return 'Микрофон недоступен.';
}

export function pickMime(): string {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
  return candidates.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ?? '';
}

/** Расширение файла записи по её типу. */
export function extFor(mime: string | null | undefined): string {
  const m = (mime ?? '').toLowerCase();
  if (m.startsWith('audio/mp4') || m.startsWith('audio/aac') || m.startsWith('audio/x-m4a')) return 'mp4';
  if (m.startsWith('audio/ogg')) return 'ogg';
  return 'webm';
}

export class Recording {
  private recorder: MediaRecorder;
  private chunks: Blob[] = [];
  readonly mime: string;
  startedAt = 0;

  constructor(s: MediaStream) {
    this.mime = pickMime();
    // 64 кбит/с с запасом хватает речи и расшифровки, а архив не разрастается.
    this.recorder = new MediaRecorder(s, { ...(this.mime ? { mimeType: this.mime } : {}), audioBitsPerSecond: 64_000 });
    this.recorder.ondataavailable = (e) => {
      if (e.data.size) this.chunks.push(e.data);
    };
  }

  start(): void {
    this.startedAt = Date.now();
    this.recorder.start(1000);
  }

  stop(): Promise<Blob> {
    return new Promise((resolve) => {
      this.recorder.onstop = () => resolve(new Blob(this.chunks, { type: this.recorder.mimeType || this.mime }));
      if (this.recorder.state === 'inactive') this.recorder.onstop(new Event('stop'));
      else this.recorder.stop();
    });
  }
}

// Один AudioContext на всё приложение. iOS включает звук только из жеста пользователя: unlockAudio() зовут
// в обработчике нажатия, до первого await, – тогда сигнал старта и индикатор уровня работают и там.
let shared: AudioContext | null = null;

function audioContext(): AudioContext | null {
  try {
    shared ??= new AudioContext();
  } catch {
    return null;
  }
  if (shared.state === 'suspended') void shared.resume().catch(() => undefined);
  return shared;
}

export function unlockAudio(): void {
  audioContext();
}

// Уровень сигнала 0–1 для индикатора: видно, что микрофон слышит, и не нужно гадать, идёт ли запись.
export function levelMeter(s: MediaStream, onLevel: (v: number) => void): () => void {
  const ctx = audioContext();
  if (!ctx) return () => undefined;
  let source: MediaStreamAudioSourceNode;
  try {
    source = ctx.createMediaStreamSource(s);
  } catch {
    return () => undefined;
  }
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  source.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  let raf = 0;
  const tick = () => {
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (const v of buf) sum += v * v;
    onLevel(Math.min(1, Math.sqrt(sum / buf.length) * 4));
    raf = requestAnimationFrame(tick);
  };
  tick();
  return () => {
    cancelAnimationFrame(raf);
    source.disconnect();
    analyser.disconnect();
  };
}

// Короткий сигнал перед записью – старт ответа слышен, а не только виден.
export function beep(freq = 880, ms = 160): Promise<void> {
  const ctx = audioContext();
  if (!ctx) return Promise.resolve();
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = freq;
  gain.gain.value = 0.08;
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  return new Promise((resolve) =>
    setTimeout(() => {
      osc.stop();
      osc.disconnect();
      gain.disconnect();
      resolve();
    }, ms),
  );
}
