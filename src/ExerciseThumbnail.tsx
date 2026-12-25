import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from './ui';

const poses: Record<string, { head: [number, number]; body: string; equipment: string }> = {
  Bench: {
    head: [9, 26],
    body: 'M14 26H31L38 30V39H43M16 26L18 13',
    equipment: 'M5 31H32M10 32V40M28 32V40M10 12H26M12 8V16M24 8V16',
  },
  'Incline bench': {
    head: [10, 13],
    body: 'M13 18L23 32H35L39 41H43M15 20L24 8',
    equipment: 'M5 15L19 36H35M23 36V42M18 7H30M19 4V10M29 4V10',
  },
  'Shoulder press': {
    head: [24, 14],
    body: 'M24 20V32L17 42M24 32L31 42M24 21L13 17V7M24 21L35 17V7',
    equipment: 'M8 7H18M9 4V10M17 4V10M30 7H40M31 4V10M39 4V10',
  },
  'Triceps extension': {
    head: [26, 14],
    body: 'M26 20V32L20 42M26 32L32 42M25 21L18 6L10 16',
    equipment: 'M6 12L14 20M4 15L9 10M11 22L16 17',
  },
  'Lat pulldown': {
    head: [24, 17],
    body: 'M24 23V32M24 23L13 24L9 13M24 23L35 24L39 13M17 42V32H31V42',
    equipment: 'M24 3V10M6 14L15 10H33L42 14M21 36H27M24 36V43',
  },
  'Cable row': {
    head: [10, 14],
    body: 'M12 20L15 34L26 29L36 35M13 22L18 26L27 22',
    equipment: 'M6 39H21M30 19V26M30 23H42M42 10V38M34 38L39 30',
  },
  'Biceps curl': {
    head: [18, 9],
    body: 'M18 15V29L13 42M18 29L24 42M19 16L23 26L33 16',
    equipment: 'M28 11L38 21M25 14L31 8M35 24L41 18',
  },
  Crunch: {
    head: [10, 20],
    body: 'M13 25L23 34L32 21L39 34H43M14 25L21 20L15 18',
    equipment: 'M5 39H43',
  },
  Squat: {
    head: [27, 10],
    body: 'M24 16L14 29L32 27L28 40H36M23 17L28 22L34 15',
    equipment: 'M7 15H41M10 10V20M38 10V20',
  },
  Deadlift: {
    head: [34, 13],
    body: 'M29 17L11 24L19 30L15 41H22M28 18L29 35',
    equipment: 'M21 36H42M24 31V41M39 31V41',
  },
  'Leg press': {
    head: [8, 24],
    body: 'M11 29L20 37L23 22L34 14M12 29L20 28',
    equipment: 'M4 30L16 42H27M28 6L42 20M27 36L43 20',
  },
};

export function ExerciseThumbnail({ name }: { name: string }) {
  const { ink, mint, tint } = useTheme();
  const pose = poses[name];
  if (!pose) return null;
  return (
    <Svg width={40} height={40} viewBox="0 0 48 48" aria-hidden>
      <Rect width={48} height={48} rx={10} fill={tint} />
      <Circle cx={pose.head[0]} cy={pose.head[1]} r={4} fill={ink} />
      <Path d={pose.body} stroke={ink} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d={pose.equipment} stroke={mint} strokeWidth={2.5} strokeLinecap="round" fill="none" />
    </Svg>
  );
}
