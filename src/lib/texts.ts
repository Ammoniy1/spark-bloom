import type { Emotion, Stage } from './sparkLogic';

/** Реплики компаньона. На главной всегда показывается фраза с индексом 0. */
export const PHRASES: Record<Emotion, string[]> = {
  sad: [
    'It feels a little dark in here today… Walk with me?',
    'Even a short walk lights up a few sparks.',
    'I’ll wait. But it’s brighter with you.',
  ],
  sleepy: [
    'Still sleepy… A few more steps and I’ll wake up!',
    'I can feel it warming up inside. Keep going!',
    'Yawning, but glowing. Just a bit more?',
  ],
  happy: [
    'I feel great! We’re doing awesome today.',
    'The light inside is getting brighter. Thank you!',
    'A few more steps and I’ll really shine.',
  ],
  energetic: [
    'I’m shining! Today we’re lightning!',
    'So much energy my cracks are singing!',
    'What a day! Same again tomorrow?',
  ],
};

export const MOOD_RU: Record<Emotion, string> = {
  happy: 'In a good mood',
  sad: 'A little down',
  sleepy: 'Feeling sleepy',
  energetic: 'Full of energy',
};

export const STAGE_DESC: Record<Stage, string> = {
  ember: 'The first sparks break through the shell.',
  spark: 'The light spreads across the whole head.',
  glow: 'The glow flows through the whole body.',
  blaze: 'The shell starts to break away.',
  nova: 'Pure light. You’ve reached the top.',
};
