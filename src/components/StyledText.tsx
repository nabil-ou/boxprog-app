import type { ReactNode } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';

import { parseMarkup, type MarkupNode } from '@/lib/markup';
import { FontWeight, font } from '@/lib/theme';

type Flags = { bold: boolean; italic: boolean; underline: boolean };

const PLAIN: Flags = { bold: false, italic: false, underline: false };

function markStyle(flags: Flags): TextStyle {
  const face = flags.bold && flags.italic ? font.boldItalic : flags.italic ? font.semiboldItalic : flags.bold ? font.bold : undefined;
  return {
    ...(face ? { fontFamily: face } : null),
    ...(flags.bold ? { fontWeight: FontWeight.EXTRA_BOLD } : null),
    ...(flags.italic ? { fontStyle: 'italic' as const } : null),
    ...(flags.underline ? { textDecorationLine: 'underline' as const } : null),
  };
}

function render(nodes: MarkupNode[], flags: Flags): ReactNode[] {
  return nodes.map((node, i) => {
    if (node.type === 'text') return node.text;
    const next = { ...flags, [node.mark]: true };
    return <Text key={i} style={markStyle(next)}>{render(node.children, next)}</Text>;
  });
}

/** Texte de bloc : gras, italique, souligné. Le style du parent (corps, tip) reste la base. */
export function StyledText({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  return <Text style={style}>{render(parseMarkup(text), PLAIN)}</Text>;
}
