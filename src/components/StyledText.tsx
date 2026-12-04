import { Fragment, useMemo, type ReactNode } from "react";
import {
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";

import { parseMarkup, type MarkupNode } from "@/lib/markup";
import { splitPrTags } from "@/lib/records";
import {
  FontSize,
  FontWeight,
  font,
  primaryInk,
  primaryWash,
  withAlpha,
} from "@/lib/theme";
import { useBrand } from "@/providers/BoxProvider";

type Flags = { bold: boolean; italic: boolean; underline: boolean };

type TextRun = { type: "text"; text: string; flags: Flags };
type LoadRun = { type: "load"; kg: number; pct: string };
type Run = TextRun | LoadRun;

type Tag = {
  bg: string;
  ink: string;
  quiet: string;
  pctSize: number;
  padX: number;
  inset: number;
  radius: number;
};

const PLAIN: Flags = { bold: false, italic: false, underline: false };

/** Métriques de DM Sans, en em : hauteur des glyphes (992 + 310) et chasse de l'espace. */
const GLYPH_BOX = 1.302;
const SPACE = 0.244;

function markStyle(flags: Flags): TextStyle | undefined {
  if (!flags.bold && !flags.italic && !flags.underline) return undefined;
  const face =
    flags.bold && flags.italic
      ? font.boldItalic
      : flags.italic
        ? font.semiboldItalic
        : flags.bold
          ? font.bold
          : undefined;
  return {
    ...(face ? { fontFamily: face } : null),
    ...(flags.bold ? { fontWeight: FontWeight.EXTRA_BOLD } : null),
    ...(flags.italic ? { fontStyle: "italic" as const } : null),
    ...(flags.underline ? { textDecorationLine: "underline" as const } : null),
  };
}

/** Aplatit le balisage en morceaux stylés, en sortant les charges résolues. */
function flatten(nodes: MarkupNode[], flags: Flags, out: Run[] = []): Run[] {
  for (const node of nodes) {
    if (node.type === "mark") {
      flatten(node.children, { ...flags, [node.mark]: true }, out);
      continue;
    }
    for (const part of splitPrTags(node.text)) {
      out.push(
        part.type === "text"
          ? { type: "text", text: part.text, flags }
          : { type: "load", kg: part.kg, pct: part.pct },
      );
    }
  }
  return out;
}

function splitLines(runs: Run[]): Run[][] {
  const lines: Run[][] = [[]];
  for (const run of runs) {
    if (run.type === "load") {
      lines[lines.length - 1].push(run);
      continue;
    }
    run.text.split("\n").forEach((chunk, i) => {
      if (i > 0) lines.push([]);
      if (chunk) lines[lines.length - 1].push({ ...run, text: chunk });
    });
  }
  while (lines.length > 1 && lines[lines.length - 1].length === 0) lines.pop();
  return lines;
}

/** Mots d'une ligne : un mot peut mêler plusieurs styles, une charge reste seule. */
function splitWords(runs: Run[]): Run[][] {
  const words: Run[][] = [];
  let word: Run[] = [];
  const flush = () => {
    if (word.length) words.push(word);
    word = [];
  };
  for (const run of runs) {
    if (run.type === "load") {
      flush();
      words.push([run]);
      continue;
    }
    for (const chunk of run.text.split(/(\s+)/)) {
      if (!chunk) continue;
      if (/^\s+$/.test(chunk)) flush();
      else word.push({ ...run, text: chunk });
    }
  }
  flush();
  return words;
}

function inline(runs: TextRun[]): ReactNode[] {
  return runs.map((run, i) => {
    const style = markStyle(run.flags);
    return style ? (
      <Text key={i} style={style}>
        {run.text}
      </Text>
    ) : (
      run.text
    );
  });
}

function spoken(runs: Run[]): string {
  return runs
    .map((run) =>
      run.type === "text" ? run.text : `${run.kg} kg, ${run.pct} %`,
    )
    .join("");
}

/** Sépare les marges et retraits (posés sur le conteneur) du style de texte. */
function splitStyle(style: StyleProp<TextStyle>) {
  const box: Record<string, unknown> = {};
  const text: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(StyleSheet.flatten(style) ?? {})) {
    (/^(margin|padding)/.test(key) ? box : text)[key] = value;
  }
  return { box: box as ViewStyle, text: text as TextStyle };
}

/**
 * Charge tirée du PR : `100 kg  72,5%`. Son texte a la taille et l'interligne
 * du paragraphe, donc la même ligne de base que les mots voisins ; le fond est
 * centré derrière les glyphes.
 */
function LoadTag({
  run,
  tag,
  text,
}: {
  run: LoadRun;
  tag: Tag;
  text: TextStyle;
}) {
  return (
    <View style={{ paddingHorizontal: tag.padX }}>
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            top: tag.inset,
            bottom: tag.inset,
            borderRadius: tag.radius,
            backgroundColor: tag.bg,
          },
        ]}
      />
      <Text style={[text, styles.kg, { color: tag.ink }]}>
        {`${run.kg} kg`}
        <Text
          style={[styles.pct, { fontSize: tag.pctSize, color: tag.quiet }]}
        >
          {`  ${run.pct}%`}
        </Text>
      </Text>
    </View>
  );
}

/**
 * Texte de bloc : gras, italique, souligné. Une charge résolue s'affiche en
 * pastille teintée de la couleur primaire ; sa ligne est alors posée mot à mot.
 * `ground` : fond sous le texte (surface du thème par défaut).
 */
export function StyledText({
  text,
  style,
  ground,
}: {
  text: string;
  style?: StyleProp<TextStyle>;
  ground?: string;
}) {
  const c = useBrand();
  const { fontScale } = useWindowDimensions();
  const runs = useMemo(() => flatten(parseMarkup(text), PLAIN), [text]);
  const hasLoad = runs.some((run) => run.type === "load");
  const { box, text: textStyle } = useMemo(() => splitStyle(style), [style]);
  const fontSize = textStyle.fontSize ?? FontSize.XS;

  const tag = useMemo<Tag | null>(() => {
    if (!hasLoad) return null;
    const size = fontSize * fontScale;
    const line = textStyle.lineHeight
      ? textStyle.lineHeight * fontScale
      : size * GLYPH_BOX;
    const base = ground ?? c.surface;
    const ink = primaryInk(c.primary, base);
    return {
      bg: primaryWash(c.primary, base),
      ink,
      quiet: withAlpha(ink, 0.7),
      pctSize: Math.round(fontSize * 0.8),
      padX: Math.round(size * 0.45),
      inset: (line - size * 1.38) / 2,
      radius: Math.round(size * 0.42),
    };
  }, [hasLoad, fontSize, fontScale, textStyle.lineHeight, ground, c.surface, c.primary]);

  if (!tag) {
    return <Text style={style}>{inline(runs as TextRun[])}</Text>;
  }

  const blocks: ReactNode[] = [];
  let pending: TextRun[][] = [];
  const flushText = () => {
    if (!pending.length) return;
    const lines = pending;
    pending = [];
    blocks.push(
      <Text key={blocks.length} style={textStyle}>
        {lines.map((line, i) => (
          <Fragment key={i}>
            {i > 0 ? "\n" : null}
            {inline(line)}
            {/* Une dernière ligne vide ne serait pas dessinée : un espace la garde. */}
            {i === lines.length - 1 && line.length === 0 ? " " : null}
          </Fragment>
        ))}
      </Text>,
    );
  };

  for (const line of splitLines(runs)) {
    if (!line.some((run) => run.type === "load")) {
      pending.push(line as TextRun[]);
      continue;
    }
    flushText();
    blocks.push(
      <View
        key={blocks.length}
        style={[styles.row, { columnGap: fontSize * fontScale * SPACE }]}
        accessible
        accessibilityLabel={spoken(line)}
      >
        {splitWords(line).map((word, i) =>
          word[0].type === "load" ? (
            <LoadTag key={i} run={word[0]} tag={tag} text={textStyle} />
          ) : (
            <Text key={i} style={textStyle}>
              {inline(word as TextRun[])}
            </Text>
          ),
        )}
      </View>,
    );
  }
  flushText();

  return <View style={box}>{blocks}</View>;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
  },
  kg: {
    fontFamily: font.semibold,
    fontWeight: FontWeight.SEMI_BOLD,
  },
  pct: {
    fontFamily: font.medium,
    fontWeight: FontWeight.MEDIUM,
  },
});
