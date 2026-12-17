// Hands microphone audio to the page with the exact audio-clock frame each piece was captured at.
class MicTap extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(2048); this.n = 0; this.at = 0; }
  process(inputs) {
    const input = inputs[0];
    const len = input.length ? input[0].length : 128;
    if (!this.n) this.at = currentFrame;
    for (let i = 0; i < len; i++) {
      let v = 0;
      for (const ch of input) v += ch[i];
      this.buf[this.n++] = input.length > 1 ? v / input.length : v;
    }
    if (this.n >= this.buf.length) {
      const d = this.buf;
      this.port.postMessage({ at: this.at, d }, [d.buffer]);
      this.buf = new Float32Array(2048);
      this.n = 0;
    }
    return true;
  }
}
registerProcessor("mic-tap", MicTap);
