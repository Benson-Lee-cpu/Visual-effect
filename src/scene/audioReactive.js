// Web Audio API analyzer for real-time Microphone & Audio File reactivity
export function createAudioReactive() {
  let audioCtx = null;
  let analyser = null;
  let freqData = null;

  let micStream = null;
  let micSource = null;

  let audioEl = null;
  let fileSource = null;
  let fileObjectUrl = null;

  let mode = 'off'; // 'off' | 'mic' | 'file'
  let sensitivity = 1.0;

  let smoothBass = 0;
  let smoothMid = 0;
  let smoothHigh = 0;
  let bassAvg = 0.15;
  let lastBeatTime = 0;

  function ensureContext() {
    if (!audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) {
        throw new Error('Web Audio API is not supported in this browser.');
      }
      audioCtx = new Ctx();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.78;
      freqData = new Uint8Array(analyser.frequencyBinCount);
    }
    if (audioCtx.state === 'suspended') {
      return audioCtx.resume();
    }
    return Promise.resolve();
  }

  function stopMic() {
    if (micSource) {
      try {
        micSource.disconnect();
      } catch {
        // ignore
      }
      micSource = null;
    }
    if (micStream) {
      micStream.getTracks().forEach((track) => track.stop());
      micStream = null;
    }
  }

  function stopFile() {
    if (audioEl) {
      audioEl.pause();
      audioEl.currentTime = 0;
    }
    if (fileSource) {
      try {
        fileSource.disconnect();
      } catch {
        // ignore
      }
      fileSource = null;
    }
    if (fileObjectUrl) {
      URL.revokeObjectURL(fileObjectUrl);
      fileObjectUrl = null;
    }
    audioEl = null;
  }

  function stop() {
    stopMic();
    stopFile();
    mode = 'off';
    smoothBass = 0;
    smoothMid = 0;
    smoothHigh = 0;
  }

  async function startMic() {
    stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('Microphone API unavailable (requires HTTPS or localhost).');
    }
    await ensureContext();
    micStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    micSource = audioCtx.createMediaStreamSource(micStream);
    micSource.connect(analyser);
    mode = 'mic';
  }

  async function startFile(file) {
    stop();
    await ensureContext();
    fileObjectUrl = URL.createObjectURL(file);
    audioEl = new Audio();
    audioEl.src = fileObjectUrl;
    audioEl.loop = true;
    audioEl.crossOrigin = 'anonymous';

    fileSource = audioCtx.createMediaElementSource(audioEl);
    fileSource.connect(analyser);
    analyser.connect(audioCtx.destination);
    await audioEl.play();
    mode = 'file';
  }

  function toggleFilePlayback() {
    if (mode !== 'file' || !audioEl) return false;
    if (audioEl.paused) {
      audioEl.play().catch(() => {});
      return true;
    }
    audioEl.pause();
    return false;
  }

  function setSensitivity(val) {
    sensitivity = Math.max(0.2, Math.min(3.0, Number(val) || 1.0));
  }

  function getMode() {
    return mode;
  }

  function isActive() {
    if (mode === 'mic') return true;
    if (mode === 'file' && audioEl && !audioEl.paused) return true;
    return false;
  }

  function update(nowMs) {
    if (!isActive() || !analyser || !freqData) {
      smoothBass *= 0.88;
      smoothMid *= 0.88;
      smoothHigh *= 0.88;
      return {
        active: false,
        bass: smoothBass,
        mid: smoothMid,
        high: smoothHigh,
        level: (smoothBass + smoothMid + smoothHigh) / 3,
        beat: false
      };
    }

    analyser.getByteFrequencyData(freqData);
    const len = freqData.length;

    let bassSum = 0;
    const bassEnd = Math.min(10, len);
    for (let i = 0; i < bassEnd; i += 1) bassSum += freqData[i];
    const rawBass = Math.min(1, (bassSum / (bassEnd * 255)) * sensitivity * 1.25);

    let midSum = 0;
    const midEnd = Math.min(44, len);
    for (let i = bassEnd; i < midEnd; i += 1) midSum += freqData[i];
    const rawMid = Math.min(1, (midSum / (Math.max(1, midEnd - bassEnd) * 255)) * sensitivity * 1.35);

    let highSum = 0;
    for (let i = midEnd; i < len; i += 1) highSum += freqData[i];
    const rawHigh = Math.min(1, (highSum / (Math.max(1, len - midEnd) * 255)) * sensitivity * 1.6);

    smoothBass += (rawBass - smoothBass) * 0.35;
    smoothMid += (rawMid - smoothMid) * 0.28;
    smoothHigh += (rawHigh - smoothHigh) * 0.25;

    bassAvg = bassAvg * 0.96 + smoothBass * 0.04;
    let beat = false;
    if (smoothBass > Math.max(0.32, bassAvg * 1.38) && nowMs - lastBeatTime > 260) {
      beat = true;
      lastBeatTime = nowMs;
    }

    return {
      active: true,
      bass: smoothBass,
      mid: smoothMid,
      high: smoothHigh,
      level: Math.min(1, smoothBass * 0.5 + smoothMid * 0.3 + smoothHigh * 0.2),
      beat
    };
  }

  return {
    startMic,
    startFile,
    toggleFilePlayback,
    stop,
    setSensitivity,
    getMode,
    isActive,
    update
  };
}
