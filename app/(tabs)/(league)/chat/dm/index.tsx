import { useAppColors, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useAuth } from "@/contexts/AuthContext";
import { useCachedResource } from "@/hooks/useCachedResource";
import { cacheKeys } from "@/services/cachedResources";
import { messagingAPI, ConversationSummary } from "@/services/messagingAPI";

export default function DMInboxScreen() {
  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const { user } = useAuth();

  // Shows the saved list at once, then refetches on every visit: a message may have come in
  const { data, loading, revalidate } = useCachedResource(
    user ? cacheKeys.user(user.username, "dm-conversations") : null,
    messagingAPI.getConversations,
    { staleTime: 0 },
  );
  useFocusEffect(
    useCallback(() => {
      revalidate();
    }, [revalidate])
  );
  const conversations = data ?? [];

  const renderItem = ({ item }: { item: ConversationSummary }) => (
    <Pressable
      style={styles.row}
      onPress={() => router.push(`/chat/dm/${item.partnerUsername}` as any)}
    >
      <View style={styles.avatar}>
        <MaterialCommunityIcons name="account-circle" size={44} color={themeColors.green} />
        {item.unread && <View style={styles.unreadDot} />}
      </View>
      <View style={styles.rowContent}>
        <Text style={styles.partnerName}>{item.partnerUsername}</Text>
        <View style={styles.previewRow}>
          {(item.lastKind === "GIF" || item.lastKind === "STICKER" || item.lastKind === "IMAGE") && (
            <MaterialCommunityIcons
              name={item.lastKind === "GIF" ? "file-gif-box" : item.lastKind === "IMAGE" ? "camera" : "sticker-emoji"}
              size={15}
              color={themeColors.muted}
              testID={`preview-icon-${item.lastKind}`}
            />
          )}
          <Text style={styles.preview} numberOfLines={1}>{item.lastMessage}</Text>
        </View>
      </View>
    </Pressable>
  );

  return (
    <LinearGradient colors={themeColors.canvasGradient} style={{ flex: 1 }}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <MaterialCommunityIcons name="arrow-left" size={24} color={themeColors.forest} />
        </Pressable>
        <Text style={styles.headerTitle}>Messages</Text>
        <View style={{ width: 40 }} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={themeColors.green} />
        </View>
      ) : conversations.length === 0 ? (
        <View style={styles.center}>
          <MaterialCommunityIcons name="chat-outline" size={48} color={themeColors.line} />
          <Text style={styles.emptyTitle}>No messages yet</Text>
          <Text style={styles.emptySub}>{'Tap "Message" on someone\'s profile to start a conversation.'}</Text>
        </View>
      ) : (
        <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
          data={conversations}
          keyExtractor={(item) => item.partnerUsername}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
        />
      )}
    </LinearGradient>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: themeColors.canvas,
  },
  backBtn: {
    width: 40,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: themeColors.forest,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 40,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: themeColors.muted,
  },
  emptySub: {
    fontSize: 14,
    color: themeColors.muted,
    textAlign: "center",
  },
  listContent: {
    paddingVertical: 8,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: themeColors.canvas,
    backgroundColor: themeColors.paper,
  },
  avatar: {
    position: "relative",
  },
  unreadDot: {
    position: "absolute",
    top: 2,
    right: 2,
    width: 11,
    height: 11,
    borderRadius: 6,
    backgroundColor: themeColors.primary,
    borderWidth: 2,
    borderColor: themeColors.paper,
  },
  rowContent: {
    flex: 1,
    gap: 3,
  },
  partnerName: {
    fontSize: 15,
    fontWeight: "700",
    color: themeColors.forest,
  },
  previewRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  preview: {
    flexShrink: 1,
    fontSize: 13,
    color: themeColors.muted,
  },
}));
