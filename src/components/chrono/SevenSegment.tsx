import { View } from 'react-native';
import Svg, { Circle, Polygon } from 'react-native-svg';

const MAP: Record<string, string> = {
  '0': 'abcdef',
  '1': 'bc',
  '2': 'abdeg',
  '3': 'abcdg',
  '4': 'bcfg',
  '5': 'acdfg',
  '6': 'acdefg',
  '7': 'abc',
  '8': 'abcdefg',
  '9': 'abcdfg',
  '-': 'g',
  ' ': '',
};

/** viewBox 0 0 60 100 */
const SEG: Record<string, string> = {
  a: '9,3 51,3 46,11 14,11',
  b: '55,7 55,44 51,48 47,44 47,13',
  c: '47,56 51,52 55,56 55,93 47,87',
  d: '14,89 46,89 51,97 9,97',
  e: '5,56 9,52 13,56 13,87 5,93',
  f: '5,7 13,13 13,44 9,48 5,44',
  g: '10,50 14,46 46,46 50,50 46,54 14,54',
};

const SEG_KEYS = Object.keys(SEG);
const DIGIT_RATIO = 0.6;
const COLON_RATIO = 0.22;
const SLASH_RATIO = 0.35;
const SKEW = '-6deg';

const charRatio = (ch: string) =>
  ch === ':' ? COLON_RATIO : ch === '/' ? SLASH_RATIO : DIGIT_RATIO;

export const segmentWidth = (value: string, height: number) => {
  let w = 0;
  for (const ch of value) w += height * charRatio(ch);
  return w + Math.max(0, value.length - 1) * height * 0.05;
};

export function SegmentDigit({
  char,
  height,
  on,
  off,
}: {
  char: string;
  height: number;
  on: string;
  off: string;
}) {
  const lit = MAP[char] ?? '';
  return (
    <View style={{ transform: [{ skewX: SKEW }] }}>
      <Svg width={height * DIGIT_RATIO} height={height} viewBox="0 0 60 100">
        {SEG_KEYS.map((k) => (
          <Polygon key={k} points={SEG[k]} fill={lit.includes(k) ? on : off} />
        ))}
      </Svg>
    </View>
  );
}

export function SegmentColon({ height, color }: { height: number; color: string }) {
  return (
    <Svg width={height * COLON_RATIO} height={height} viewBox="0 0 22 100">
      <Circle cx={11} cy={33} r={5} fill={color} />
      <Circle cx={9} cy={67} r={5} fill={color} />
    </Svg>
  );
}

export function SegmentSlash({ height, color }: { height: number; color: string }) {
  return (
    <Svg width={height * SLASH_RATIO} height={height} viewBox="0 0 35 100">
      <Polygon points="3,97 12,97 32,3 23,3" fill={color} />
    </Svg>
  );
}

export function SegmentDisplay({
  value,
  height,
  on,
  off,
  colon = off,
}: {
  value: string;
  height: number;
  on: string;
  off: string;
  colon?: string;
}) {
  return (
    <View
      accessible
      accessibilityLabel={value}
      style={{ flexDirection: 'row', alignItems: 'center', gap: height * 0.05 }}>
      {[...value].map((ch, i) =>
        ch === ':' ? (
          <SegmentColon key={i} height={height} color={colon} />
        ) : ch === '/' ? (
          <SegmentSlash key={i} height={height} color={on} />
        ) : (
          <SegmentDigit key={i} char={ch} height={height} on={on} off={off} />
        ),
      )}
    </View>
  );
}
