import { defineGame } from 'mise-engine';

/** An all-English game: any Chinese left on screen is an interface string that was never translated. */
export default defineGame({
  id: 'mise-en-checks',
  version: 1,
  title: 'Harbor',
  start: 'Dock',
  clock: { start: '06:30' },
  stats: { gold: { label: 'Gold', min: 0, max: 50, start: 5 } },
  state: { bag: ['rope', 'lamp'] },
  strings: { Saves: 'Journal' },
});
