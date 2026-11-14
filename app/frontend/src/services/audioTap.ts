/**
 * EMA — Real-time WebRTC Voice Sniffer & Analyser
 * شنود مستقیم لایه WebRTC برای دور زدن محدودیت‌های امنیتی و لب‌خوانی ۱۰۰٪ هماهنگ
 */

class AudioTapService {
  private audioCtx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private dataArray: any = null;
  private attachedStreams = new WeakSet<MediaStream>();
  private smoothedMouth = 0;
  private smoothedEnergy = 0;

  public init() {
    if (this.audioCtx) {
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume();
      return;
    }

    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;

    this.audioCtx = new AudioContextClass();
    this.analyser = this.audioCtx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.25;
    this.dataArray = new Uint8Array(this.analyser.frequencyBinCount);

    this.interceptWebRTC();
    this.pollAudioTags();
  }

  private interceptWebRTC() {
    const self = this;
    if (typeof RTCPeerConnection === 'undefined') return;

    const pcProto = RTCPeerConnection.prototype as any;
    const origAdd = pcProto.addEventListener;

    if (typeof origAdd === 'function') {
      pcProto.addEventListener = function (this: any, type: string, listener: any, options: any) {
        if (type === 'track') {
          const boundThis = this;
          const wrap = function (this: any, e: RTCTrackEvent) {
            try {
              if (e.receiver?.track?.kind === 'audio') {
                self.attachStream(new MediaStream([e.receiver.track]));
              } else if (e.streams && e.streams.length > 0) {
                self.attachStream(e.streams[0]);
              }
            } catch (_) {}
            if (typeof listener === 'function') return listener.apply(boundThis, arguments as any);
            if (listener && typeof listener.handleEvent === 'function') return listener.handleEvent(e);
          };
          return origAdd.call(this, type, wrap, options);
        }
        return origAdd.call(this, type, listener, options);
      };
    }

    const descriptor = Object.getOwnPropertyDescriptor(RTCPeerConnection.prototype, 'ontrack');
    if (descriptor && typeof descriptor.set === 'function') {
      const origSet = descriptor.set;
      Object.defineProperty(RTCPeerConnection.prototype, 'ontrack', {
        set: function (this: any, val: any) {
          const boundThis = this;
          const wrap = function (this: any, e: RTCTrackEvent) {
            try {
              if (e.receiver?.track?.kind === 'audio') {
                self.attachStream(new MediaStream([e.receiver.track]));
              } else if (e.streams && e.streams.length > 0) {
                self.attachStream(e.streams[0]);
              }
            } catch (_) {}
            if (typeof val === 'function') val.apply(boundThis, arguments as any);
          };
          origSet.call(this, wrap);
        },
        get: descriptor.get,
        configurable: true,
        enumerable: true,
      });
    }
  }

  private pollAudioTags() {
    setInterval(() => {
      document.querySelectorAll('audio, video').forEach((el) => {
        const mediaEl = el as HTMLMediaElement;
        if (mediaEl.srcObject instanceof MediaStream) {
          this.attachStream(mediaEl.srcObject);
        }
      });
    }, 1000);
  }

  private attachStream(stream: MediaStream) {
    if (!this.audioCtx || !this.analyser || this.attachedStreams.has(stream)) return;
    if (stream.getAudioTracks().length === 0) return;

    this.attachedStreams.add(stream);
    try {
      const source = this.audioCtx.createMediaStreamSource(stream);
      source.connect(this.analyser);
    } catch (_) {}
  }

  public getMetrics(): { mouth: number; energy: number; speaking: boolean } {
    if (!this.analyser || !this.dataArray) {
      return { mouth: 0, energy: 0, speaking: false };
    }

    (this.analyser as any).getByteFrequencyData(this.dataArray);

    let sumVowels = 0;
    let sumTotal = 0;
    const count = this.dataArray.length;

    for (let i = 0; i < count; i++) {
      const val = this.dataArray[i];
      sumTotal += val;
      if (i >= 2 && i <= 32) {
        sumVowels += val;
      }
    }

    const avgVowels = sumVowels / 31 / 255;
    const avgTotal = sumTotal / count / 255;

    const rawMouth = avgVowels > 0.05 ? Math.min(1.0, (avgVowels - 0.05) * 2.5) : 0;
    const isSpeaking = rawMouth > 0.03;

    if (rawMouth > this.smoothedMouth) {
      this.smoothedMouth += (rawMouth - this.smoothedMouth) * 0.75;
    } else {
      this.smoothedMouth += (rawMouth - this.smoothedMouth) * 0.35;
    }

    this.smoothedEnergy += (avgTotal - this.smoothedEnergy) * 0.4;

    return {
      mouth: Math.max(0, Math.min(1, this.smoothedMouth)),
      energy: Math.max(0, Math.min(1, this.smoothedEnergy * 2.0)),
      speaking: isSpeaking,
    };
  }
}

export const audioTap = new AudioTapService();
