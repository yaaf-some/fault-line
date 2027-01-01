// Every sound is synthesized here, and none of it loads until sound is turned on.
// Served requests tick, retries rattle, a collapse drones and a recovery resolves.

export type Heard = { ok: number; retries: number; down: boolean };

export class Instrument {
  private context = new AudioContext();
  private master = this.context.createGain();
  private drone = this.context.createGain();
  private noise: AudioBuffer;
  private wasDown = false;

  constructor() {
    this.master.gain.value = 0.25;
    this.master.connect(this.context.destination);
    this.drone.gain.value = 0;
    this.drone.connect(this.master);
    for (const frequency of [55, 58.3]) {
      const tone = this.context.createOscillator();
      tone.type = "triangle";
      tone.frequency.value = frequency;
      tone.connect(this.drone);
      tone.start();
    }
    const length = Math.floor(this.context.sampleRate * 0.04);
    this.noise = this.context.createBuffer(1, length, this.context.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    void this.context.resume();
  }

  private tone(at: number, frequency: number, length: number, volume: number): void {
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + length);
    oscillator.connect(gain).connect(this.master);
    oscillator.start(at);
    oscillator.stop(at + length);
  }

  private rattle(at: number): void {
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    source.buffer = this.noise;
    filter.type = "bandpass";
    filter.frequency.value = 1800;
    gain.gain.value = 0.5;
    source.connect(filter).connect(gain).connect(this.master);
    source.start(at);
  }

  /** The mechanical click of a switch or a slot. */
  click(): void {
    this.tone(this.context.currentTime, 2200, 0.025, 0.5);
  }

  /** Schedules the next half second from the rates per second just measured. */
  hear({ ok, retries, down }: Heard): void {
    const now = this.context.currentTime;
    const ticks = Math.min(8, Math.round(ok / 30));
    for (let i = 0; i < ticks; i++) this.tone(now + (i * 0.5) / ticks, 900, 0.03, 0.12);
    const rattles = Math.min(20, Math.round(retries / 15));
    for (let i = 0; i < rattles; i++) this.rattle(now + (i * 0.5) / rattles);
    this.drone.gain.setTargetAtTime(down ? 0.6 : 0, now, 0.3);
    if (this.wasDown && !down) {
      for (const [i, frequency] of [392, 494, 587].entries()) {
        this.tone(now + i * 0.12, frequency, 0.6, 0.35);
      }
    }
    this.wasDown = down;
  }

  hush(): void {
    this.drone.gain.setTargetAtTime(0, this.context.currentTime, 0.05);
  }

  close(): void {
    void this.context.close();
  }
}
