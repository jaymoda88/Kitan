import { defineGame } from 'mise-engine';

/** 0.0.7「聲音」的檢查用小遊戲。檢查寫在 ../checks-sound.js。 */
export default defineGame({
  id: 'mise-sound-checks',
  start: '起',
  settings: { 'volume.對白': { label: '對白', min: 0, max: 1, step: 0.05, start: 0.5 } },
  audio: {
    fade: '100ms',
    tracks: {
      海浪: '海浪.wav',
      雨: { src: '雨.wav', volume: 0.5, loop: true },
      備援: ['壞.mp3', '門.wav'],
      話: { src: '長.wav', channel: '對白' },
      全壞: '壞.mp3',
    },
    groups: { 環境: ['海浪', '雨'] },
    lists: { 旅店: ['bgm/甲.wav', { src: 'bgm/乙.wav', volume: 0.5 }, 'bgm/丙.wav'], 有壞的: ['壞.mp3', 'bgm/甲.wav'] },
  },
  layouts: { default: '<main data-panel="log"></main><div data-panel="choices"></div><button id="靜音鈕" data-action="mute">靜音</button>' },
});
