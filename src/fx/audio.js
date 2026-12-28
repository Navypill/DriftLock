export function createAudioSystem() {
	let ctx = null;
	let masterGain = null;
	let screechGain = null;
	let screechFilter = null;
	let noiseBuffer = null;

	function ensureContext() {
		if (ctx) {
			if (ctx.state === 'suspended') ctx.resume();
			return ctx;
		}
		const AudioCtx = window.AudioContext || window.webkitAudioContext;
		if (!AudioCtx) return null;
		ctx = new AudioCtx();
		masterGain = ctx.createGain();
		masterGain.gain.value = 0.35;
		masterGain.connect(ctx.destination);

		const bufferSize = ctx.sampleRate;
		noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
		const data = noiseBuffer.getChannelData(0);
		for (let i = 0; i < bufferSize; i += 1) data[i] = Math.random() * 2 - 1;

		const screechSource = ctx.createBufferSource();
		screechSource.buffer = noiseBuffer;
		screechSource.loop = true;

		screechFilter = ctx.createBiquadFilter();
		screechFilter.type = 'bandpass';
		screechFilter.frequency.value = 1100;
		screechFilter.Q.value = 4.5;

		screechGain = ctx.createGain();
		screechGain.gain.value = 0;

		screechSource.connect(screechFilter);
		screechFilter.connect(screechGain);
		screechGain.connect(masterGain);
		screechSource.start();
		return ctx;
	}

	function unlock() {
		ensureContext();
	}

	function playFire() {
		if (!ctx || ctx.state !== 'running') return;
		const now = ctx.currentTime;
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = 'triangle';
		osc.frequency.setValueAtTime(520, now);
		osc.frequency.exponentialRampToValueAtTime(140, now + 0.065);
		gain.gain.setValueAtTime(0.22, now);
		gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
		osc.connect(gain);
		gain.connect(masterGain);
		osc.start(now);
		osc.stop(now + 0.075);
	}

	function playHit() {
		if (!ctx || ctx.state !== 'running') return;
		const now = ctx.currentTime;
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = 'square';
		osc.frequency.setValueAtTime(880, now);
		osc.frequency.exponentialRampToValueAtTime(320, now + 0.04);
		gain.gain.setValueAtTime(0.14, now);
		gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
		osc.connect(gain);
		gain.connect(masterGain);
		osc.start(now);
		osc.stop(now + 0.05);
	}

	function playExplosion() {
		if (!ctx || ctx.state !== 'running' || !noiseBuffer) return;
		const now = ctx.currentTime;
		const src = ctx.createBufferSource();
		src.buffer = noiseBuffer;
		const filter = ctx.createBiquadFilter();
		filter.type = 'lowpass';
		filter.frequency.setValueAtTime(650, now);
		filter.frequency.exponentialRampToValueAtTime(90, now + 0.24);
		const gain = ctx.createGain();
		gain.gain.setValueAtTime(0.45, now);
		gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
		src.connect(filter);
		filter.connect(gain);
		gain.connect(masterGain);
		src.start(now);
		src.stop(now + 0.26);
	}

	function playPickup() {
		if (!ctx || ctx.state !== 'running') return;
		const now = ctx.currentTime;
		const osc = ctx.createOscillator();
		const gain = ctx.createGain();
		osc.type = 'sine';
		osc.frequency.setValueAtTime(660, now);
		osc.frequency.exponentialRampToValueAtTime(1120, now + 0.08);
		gain.gain.setValueAtTime(0.2, now);
		gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
		osc.connect(gain);
		gain.connect(masterGain);
		osc.start(now);
		osc.stop(now + 0.095);
	}

	function updateScreech(slipDeg, speed, isMoving) {
		if (!ctx || ctx.state !== 'running' || !screechGain || !screechFilter) return;
		const now = ctx.currentTime;
		const active = isMoving && speed > 2.5 && slipDeg > 14;
		const intensity = active ? Math.min(1, (slipDeg - 14) / 40) * Math.min(1, speed / 10) : 0;
		screechGain.gain.setTargetAtTime(intensity * 0.16, now, 0.04);
		screechFilter.frequency.setTargetAtTime(900 + intensity * 700, now, 0.04);
	}

	return {
		unlock,
		playFire,
		playHit,
		playExplosion,
		playPickup,
		updateScreech,
		dispose() {
			if (ctx) ctx.close();
			ctx = null;
		},
	};
}
