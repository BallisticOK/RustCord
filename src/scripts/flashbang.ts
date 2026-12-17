const CHANCE = 0.05;
const VOLUME = 0.12;

/** Easter egg: once in a while, going from dark to light comes with a quiet flashbang */
export function maybeFlashbang() {
    if (Math.random() >= CHANCE) return;
    flashbang().catch(() => {});
}

/** A soft thump, then the ringing. Made on the spot, so there's no sound file to load. */
async function flashbang() {
    const ctx = new AudioContext();
    await ctx.resume();
    const now = ctx.currentTime;

    const master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);

    const samples = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
    const data = samples.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 4;

    const bang = new AudioBufferSourceNode(ctx, { buffer: samples });
    bang.connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 1400 })).connect(master);
    bang.start(now);

    const ring = new OscillatorNode(ctx, { type: "sine", frequency: 3800 });
    const ringGain = new GainNode(ctx, { gain: 0 });
    ringGain.gain.setValueAtTime(0, now + 0.05);
    ringGain.gain.linearRampToValueAtTime(0.25, now + 0.15);
    ringGain.gain.exponentialRampToValueAtTime(0.001, now + 1.8);
    ring.connect(ringGain).connect(master);
    ring.start(now);
    ring.stop(now + 1.8);
    ring.onended = () => ctx.close();
}
