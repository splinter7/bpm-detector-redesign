import MusicTempo from "music-tempo";

const TARGET_SAMPLE_RATE = 11025;

/**
 * Compute BPM from PCM audio samples.
 * @param {Float32Array|number[]} channelData - Mono or mixed channel samples (e.g. from AudioBuffer)
 * @param {number} sampleRate - Original sample rate in Hz
 * @returns {{ tempo: number, beats: number[] }} - Detected BPM and optional beat times
 * @throws {Error} If no audio data or tempo could not be detected
 */
export function calcTempoFromSamples(channelData, sampleRate) {
  let audioData = Array.isArray(channelData) ? channelData : Array.from(channelData);

  if (audioData.length === 0) {
    throw new Error("No audio data provided.");
  }

  const downsampleFactor = Math.floor(sampleRate / TARGET_SAMPLE_RATE);
  if (downsampleFactor > 1) {
    const downsampledData = [];
    for (let i = 0; i < audioData.length; i += downsampleFactor) {
      downsampledData.push(audioData[i]);
    }
    audioData = downsampledData;
  }

  const mt = new MusicTempo(audioData);

  if (!mt.tempo) {
    throw new Error(
      "Could not detect tempo. The audio might be too short or have no clear beat."
    );
  }

  return {
    tempo: mt.tempo,
    beats: mt.beats || [],
  };
}

/**
 * Compute BPM from an AudioBuffer (Web Audio API or web-audio-api).
 * @param {{ getChannelData: (i: number) => Float32Array, numberOfChannels: number, sampleRate: number }} buffer
 * @returns {{ tempo: number, beats: number[] }}
 */
export function calcTempoFromBuffer(buffer) {
  const sampleRate = buffer.sampleRate;
  let audioData = [];

  if (buffer.numberOfChannels === 2) {
    const channel1Data = buffer.getChannelData(0);
    const channel2Data = buffer.getChannelData(1);
    const { length } = channel1Data;
    for (let i = 0; i < length; i += 1) {
      audioData[i] = (channel1Data[i] + channel2Data[i]) / 2;
    }
  } else {
    const channelData = buffer.getChannelData(0);
    audioData = Array.from(channelData);
  }

  return calcTempoFromSamples(audioData, sampleRate);
}
