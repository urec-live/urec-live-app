import { useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import React, { useMemo } from "react";
import { Linking, StyleSheet, Text } from "react-native";
import Markdown, { type ASTNode, type RenderRules } from "react-native-markdown-display";

import { createEntityMatcher, type AssistantEntity } from "@/utils/assistantEntities";
import { assistantDisplayText } from "@/utils/assistantDisplayText";

const labelOf = (node: ASTNode): string => node.content || node.children.map(labelOf).join("");
function openWebsite(url: string) {
  if (/^https:\/\/urec\.charlotte\.edu\//i.test(url)) void Linking.openURL(url).catch(() => {});
}

export default function AssistantMessage({ content, entities, onExplore }: {
  content: string;
  entities: AssistantEntity[];
  onExplore: (entity: AssistantEntity) => void;
}) {
  const s = useThemedStyles(createS);
  const markdownStyles = useThemedStyles(createMarkdownStyles);

  const matchEntities = useMemo(() => createEntityMatcher(entities), [entities]);
  const rules = useMemo<RenderRules>(() => ({
    link: (node, children, _parents, styles) => {
      const label = labelOf(node);
      const mentions = matchEntities(label);
      const entity = mentions.length === 1 && mentions[0].start === 0 && mentions[0].end === label.length
        ? mentions[0].entity : undefined;
      return <Text key={node.key} accessibilityRole="link" style={styles.link}
        accessibilityLabel={entity ? `Explore ${entity.kind === "exercise" ? "exercise" : "equipment"}: ${entity.name}` : label}
        onPress={() => entity ? onExplore(entity) : openWebsite(node.attributes.href)}>{children}</Text>;
    },
    text: (node, _children, parents, styles) => {
      // Preserve code and explicit Markdown links without nested press handlers.
      if (parents.some(parent => ["link", "blocklink", "code_inline", "fence", "code_block"].includes(parent.type))) {
        return <Text key={node.key} style={parents.some(parent => ["link", "blocklink"].includes(parent.type)) ? styles.link : styles.text}>{node.content}</Text>;
      }
      const parts: React.ReactNode[] = [];
      let offset = 0;
      for (const mention of matchEntities(node.content)) {
        parts.push(node.content.slice(offset, mention.start));
        parts.push(<Text key={mention.start} accessibilityRole="link"
          accessibilityLabel={`Explore ${mention.entity.kind === "exercise" ? "exercise" : "equipment"}: ${mention.entity.name}`}
          style={s.link} onPress={() => onExplore(mention.entity)}>
          {node.content.slice(mention.start, mention.end)}
        </Text>);
        offset = mention.end;
      }
      parts.push(node.content.slice(offset));
      return <Text key={node.key} style={styles.text}>{parts}</Text>;
    },
    // Replies are text: never fetch model-supplied remote images.
    image: () => null,
  }), [matchEntities, onExplore, s.link]);

  return <Markdown rules={rules} style={markdownStyles} onLinkPress={url => {
    // Entity navigation is resolved from catalog data, never model-supplied routes.
    openWebsite(url);
    return false;
  }}>{assistantDisplayText(content)}</Markdown>;
}

const createS = (themeColors: AppColors) => (StyleSheet.create({ link: { color: themeColors.green, textDecorationLine: "underline" } }));
const createMarkdownStyles = (themeColors: AppColors) => (StyleSheet.create({
  body: { color: themeColors.forest, fontSize: 15, lineHeight: 22, flexShrink: 1 },
  text: { color: themeColors.forest },
  bullet_list_icon: { color: themeColors.forest },
  ordered_list_icon: { color: themeColors.forest },
  paragraph: { marginTop: 0, marginBottom: 10 },
  strong: { fontWeight: "700" },
  em: { fontStyle: "italic" },
  heading1: { fontSize: 21, lineHeight: 28, fontWeight: "700", marginBottom: 8 },
  heading2: { fontSize: 19, lineHeight: 26, fontWeight: "700", marginBottom: 8 },
  heading3: { fontSize: 17, lineHeight: 24, fontWeight: "700", marginBottom: 6 },
  bullet_list: { marginBottom: 8 },
  ordered_list: { marginBottom: 8 },
  code_inline: { backgroundColor: themeColors.pale, color: themeColors.forest },
  fence: { backgroundColor: themeColors.pale, color: themeColors.forest },
  blockquote: { backgroundColor: themeColors.pale, borderColor: themeColors.green },
  link: { color: themeColors.green, textDecorationLine: "underline" },
}));
