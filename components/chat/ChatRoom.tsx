import { useAppColors, useDisplay, useThemedStyles } from '@/contexts/DisplayContext';
import type { AppColors } from '@/constants/displayTheme';
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";


import { useAuth } from "@/contexts/AuthContext";
import { ChatRow, useChatMessages } from "@/hooks/useChatMessages";
import { useKeyboardHeight } from "@/hooks/useKeyboardHeight";
import { ChatChannel, ChatMessageResponse, ChatModerationSettings, messagingAPI, ReportReason } from "@/services/messagingAPI";
import { cacheKeys } from "@/services/cachedResources";
import { peekCached, writeCached } from "@/services/resourceCache";
import type { ConversationSummary } from "@/services/messagingAPI";
import { toChatActionError } from "@/utils/chatErrors";
import { PhotoPermissionError, PhotoSource, pickChatPhoto, PreparedPhoto } from "@/utils/chatPhotos";
import { confirmAsync } from "@/utils/confirm";

import ChatComposer from "./ChatComposer";
import { myReactionOf } from "./chatUtils";
import GifStickerPicker from "./GifStickerPicker";
import MessageActionsSheet from "./MessageActionsSheet";
import MessageBubble from "./MessageBubble";
import PhotoPreviewModal from "./PhotoPreviewModal";
import PhotoSourceSheet from "./PhotoSourceSheet";
import PhotoViewer from "./PhotoViewer";
import ReportMessageModal from "./ReportMessageModal";

const NOTICE_MS = 4000;
// iOS can't present a modal or alert while another modal is still animating closed
const AFTER_SHEET_MS = Platform.OS === "ios" ? 350 : 0;

interface ChatRoomProps {
  channel: ChatChannel;
  /** The other person, for DMs. */
  partner?: string;
  /** What sits between the back button and the right edge of the header. */
  title: React.ReactNode;
  placeholder: string;
  emptyText: string;
  /** Called for each live message from someone else. */
  onIncoming?: (message: ChatMessageResponse) => void;
}

/**
 * A chat screen: messages (newest at the bottom, older ones loading as you scroll up), the
 * composer with the photo button and the GIF/sticker picker, and long-press reactions, delete and report.
 */
export default function ChatRoom({ channel, partner, title, placeholder, emptyText, onIncoming }: ChatRoomProps) {
  const { dark } = useDisplay();

  const themeColors = useAppColors();
  const styles = useThemedStyles(createStyles);

  const router = useRouter();
  const { user } = useAuth();
  const community = channel === "community";
  const accent = community ? themeColors.green : themeColors.green;
  const me = user?.username;
  const chat = useChatMessages({ channel, partner, me, onIncoming });
  const { upsert } = chat;

  const [moderation, setModeration] = useState<ChatModerationSettings | null>(null);
  const [blockPending, setBlockPending] = useState(false);
  const blockVersion = useRef(0);
  const isBlocked = !!partner && !!moderation?.blockedUsers.includes(partner);
  const visibleRows = chat.rows.filter(({ message }) =>
    !moderation?.blockedUsers.includes(message.senderUsername) &&
    !moderation?.blockedUsers.includes(message.recipientUsername ?? ""));

  useEffect(() => {
    if (!me) return;
    let active = true;
    const previousVersion = blockVersion.current;
    void messagingAPI.getModeration()
      .then((settings) => {
        if (active && previousVersion === blockVersion.current) setModeration(settings);
      })
      .catch(() => { /* Text chat remains available when settings can't load. */ });
    return () => { active = false; };
  }, [me, partner]);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [selected, setSelected] = useState<ChatMessageResponse | null>(null);
  const [reporting, setReporting] = useState<ChatMessageResponse | null>(null);
  const [photoSourceOpen, setPhotoSourceOpen] = useState(false);
  const [pickedPhoto, setPickedPhoto] = useState<PreparedPhoto | null>(null);
  const [viewing, setViewing] = useState<ChatMessageResponse | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sheetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // iOS: KeyboardAvoidingView compares its position within its parent against the keyboard's
  // position in the window, so it needs to know how far down the window this screen starts (the
  // root SafeAreaView's status bar inset, plus any banner shown above the stack).
  const rootRef = useRef<View>(null);
  const [windowTop, setWindowTop] = useState(0);
  const measureWindowTop = useCallback(() => {
    rootRef.current?.measureInWindow((_x, y) => setWindowTop(y));
  }, []);

  // Android: measureInWindow leaves out the status bar while the keyboard's position includes it,
  // so KeyboardAvoidingView stops short. Pad by the keyboard's height instead, which React Native
  // reports without the navigation bar that the root SafeAreaView already keeps this screen above.
  const keyboardHeight = useKeyboardHeight();

  useEffect(() => () => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    if (sheetTimer.current) clearTimeout(sheetTimer.current);
  }, []);

  const showNotice = useCallback((text: string) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(text);
    noticeTimer.current = setTimeout(() => setNotice(null), NOTICE_MS);
  }, []);

  const toggleReaction = useCallback(
    async (message: ChatMessageResponse, emoji: string) => {
      try {
        const updated =
          myReactionOf(message, me) === emoji
            ? await messagingAPI.unreact(channel, message.id)
            : await messagingAPI.react(channel, message.id, emoji);
        upsert(updated);
      } catch (e) {
        showNotice(toChatActionError(e, "react"));
      }
    },
    [channel, me, upsert, showNotice],
  );

  const deleteMessage = useCallback(
    async (message: ChatMessageResponse) => {
      const confirmed = await confirmAsync({
        title: "Delete message?",
        message: "It will be removed for everyone in this chat.",
        confirmText: "Delete",
        destructive: true,
      });
      if (!confirmed) return;
      try {
        upsert(await messagingAPI.deleteMessage(channel, message.id));
      } catch (e) {
        showNotice(toChatActionError(e, "delete"));
      }
    },
    [channel, upsert, showNotice],
  );

  const blockMember = async (username: string) => {
    if (!username || username === me || blockPending) return;
    const confirmed = await confirmAsync({
      title: `Block ${username}?`,
      message: "You won’t be able to message each other or see each other’s community posts. You can unblock them in Settings.",
      confirmText: "Block",
      destructive: true,
    });
    if (!confirmed) return;
    setBlockPending(true);
    try {
      await messagingAPI.blockUser(username);
      blockVersion.current++;
      if (me) {
        const key = cacheKeys.user(me, "dm-conversations");
        const cached = peekCached<ConversationSummary[]>(key);
        if (cached) writeCached(key, cached.data.filter((item) => item.partnerUsername !== username));
      }
      setModeration((settings) => ({
        mediaEnabled: settings?.mediaEnabled ?? false,
        blockedUsers: [...new Set([...(settings?.blockedUsers ?? []), username])],
      }));
      showNotice(`${username} is blocked.`);
    } catch {
      showNotice("Couldn’t block this member. Try again.");
    } finally {
      setBlockPending(false);
    }
  };

  const submitReport = async (reason: ReportReason, note: string) => {
    if (!reporting) return;
    try {
      await messagingAPI.reportMessage(channel, reporting.id, reason, note);
    } catch (e) {
      throw new Error(toChatActionError(e, "report"));
    }
  };

  /** Closes the actions sheet, then runs the action once it has gone (unless the screen closed first). */
  const fromSheet = (action: (message: ChatMessageResponse) => void) => () => {
    const message = selected;
    setSelected(null);
    if (!message) return;
    if (sheetTimer.current) clearTimeout(sheetTimer.current);
    sheetTimer.current = setTimeout(() => {
      sheetTimer.current = null;
      action(message);
    }, AFTER_SHEET_MS);
  };

  /** Closes the photo options, then opens the camera or library once the sheet has gone. */
  const pickPhoto = (source: PhotoSource) => {
    setPhotoSourceOpen(false);
    if (sheetTimer.current) clearTimeout(sheetTimer.current);
    sheetTimer.current = setTimeout(async () => {
      sheetTimer.current = null;
      try {
        const photo = await pickChatPhoto(source);
        if (photo) setPickedPhoto(photo);
      } catch (e) {
        showNotice(
          e instanceof PhotoPermissionError
            ? "Allow camera access in Settings to take photos."
            : "Couldn't open that photo. Try another one.",
        );
      }
    }, AFTER_SHEET_MS);
  };

  const sendPhoto = (caption: string) => {
    if (!pickedPhoto) return;
    chat.send({ kind: "IMAGE", photo: pickedPhoto, caption });
    setPickedPhoto(null);
  };

  const renderItem = ({ item }: { item: ChatRow }) => (
    <MessageBubble
      message={item.message}
      me={me}
      status={item.status}
      error={item.error}
      progress={item.progress}
      localUri={item.localUri}
      showSender={community}
      onOpenActions={() => setSelected(item.message)}
      onPressFailed={() => item.message.clientId && chat.retry(item.message.clientId)}
      onPressSender={(username) => router.push(`/users/${username}` as any)}
      onToggleReaction={(emoji) => toggleReaction(item.message, emoji)}
      onOpenPhoto={() => setViewing(item.message)}
    />
  );

  return (
    <View ref={rootRef} style={styles.root} onLayout={measureWindowTop}>
      {community && <StatusBar style={dark ? "light" : "dark"} />}
      <LinearGradient colors={community ? ["transparent", "transparent"] : [themeColors.paper, themeColors.canvas, themeColors.paper]} style={styles.root}>
        <View style={[styles.header, community && styles.communityHeader]}>
          <Pressable onPress={() => router.back()} style={[styles.backBtn, community && styles.communityBack]} accessibilityRole="button" accessibilityLabel="Back">
            <MaterialCommunityIcons name={community ? "chevron-left" : "arrow-left"} size={community ? 26 : 24} color={community ? themeColors.green : themeColors.forest} />
          </Pressable>
          {title}
          <Pressable style={styles.backBtn} accessibilityRole="link" accessibilityLabel="Help & support"
            onPress={() => router.push("/support")}>
            <MaterialCommunityIcons name="help-circle-outline" size={22} color={accent} />
          </Pressable>
          {!community && partner && (
            <Pressable style={styles.backBtn} accessibilityRole="button" accessibilityLabel="Block member"
              disabled={blockPending || isBlocked} onPress={() => void blockMember(partner)}>
              <MaterialCommunityIcons name="block-helper" size={20} color={isBlocked ? themeColors.muted : themeColors.green} />
            </Pressable>
          )}
        </View>

        <KeyboardAvoidingView
          style={[styles.root, Platform.OS === "android" && { paddingBottom: keyboardHeight }]}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          enabled={Platform.OS === "ios"}
          keyboardVerticalOffset={windowTop}
          testID="chat-body"
        >
          {chat.loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={accent} accessibilityLabel="Loading messages" />
            </View>
          ) : chat.loadError && visibleRows.length === 0 ? (
            <View style={styles.center} accessibilityRole="alert">
              <Text style={[styles.emptyText, community && styles.communityMuted]}>{"Couldn't load messages."}</Text>
              <Pressable onPress={chat.reload} style={[styles.retryBtn, community && styles.communityRetry]} accessibilityRole="button">
                <Text style={styles.retryText}>Try again</Text>
              </Pressable>
            </View>
          ) : visibleRows.length === 0 ? (
            <View style={styles.center}>
              <View style={community && styles.emptyIcon}>
                <MaterialCommunityIcons name="chat-outline" size={community ? 30 : 44} color={community ? themeColors.green : themeColors.line} />
              </View>
              <Text style={[styles.emptyText, community && styles.communityMuted]}>{isBlocked ? "This member is blocked. You can unblock them in Settings." : emptyText}</Text>
            </View>
          ) : (
            <FlatList showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false}
              inverted
              data={visibleRows}
              keyExtractor={(row) => row.key}
              renderItem={renderItem}
              contentContainerStyle={[styles.listContent, community && styles.communityList]}
              onEndReached={chat.loadOlder}
              onEndReachedThreshold={0.3}
              ListFooterComponent={
                chat.loadingOlder ? <ActivityIndicator color={accent} style={styles.older} accessibilityLabel="Loading older messages" /> : null
              }
            />
          )}

          {notice && (
            <View style={styles.notice} accessibilityRole="alert">
              <Text style={styles.noticeText}>{notice}</Text>
            </View>
          )}

          {!isBlocked && <ChatComposer
            community={community}
            placeholder={placeholder}
            onSendText={(content) => chat.send({ kind: "TEXT", content })}
            onOpenPicker={moderation?.mediaEnabled ? () => setPickerOpen(true) : undefined}
            leading={moderation?.mediaEnabled && (
              <Pressable
                style={styles.photoBtn}
                onPress={() => setPhotoSourceOpen(true)}
                accessibilityRole="button"
                accessibilityLabel="Send a photo"
                hitSlop={6}
              >
                <MaterialCommunityIcons name="camera-outline" size={26} color={accent} />
              </Pressable>
            )}
          />}
        </KeyboardAvoidingView>

        <GifStickerPicker
          visible={pickerOpen}
          onClose={() => setPickerOpen(false)}
          onSelect={(kind, item) =>
            chat.send({
              kind,
              media: {
                url: item.url,
                previewUrl: item.previewUrl,
                width: item.width,
                height: item.height,
                providerId: item.id,
              },
            })
          }
        />

        <MessageActionsSheet
          visible={!!selected}
          isMine={!!selected && selected.senderUsername === me}
          myReaction={selected ? myReactionOf(selected, me) : undefined}
          onReact={(emoji) => fromSheet((message) => toggleReaction(message, emoji))()}
          onDelete={fromSheet(deleteMessage)}
          onReport={fromSheet(setReporting)}
          onBlock={fromSheet((message) => void blockMember(message.senderUsername))}
          onClose={() => setSelected(null)}
        />

        <PhotoSourceSheet visible={photoSourceOpen} onPick={pickPhoto} onClose={() => setPhotoSourceOpen(false)} />

        <PhotoPreviewModal photo={pickedPhoto} onSend={sendPhoto} onClose={() => setPickedPhoto(null)} />

        <PhotoViewer message={viewing} onClose={() => setViewing(null)} />

        <ReportMessageModal
          visible={!!reporting}
          senderUsername={reporting?.senderUsername ?? ""}
          onSubmit={submitReport}
          onClose={() => setReporting(null)}
        />
      </LinearGradient>
    </View>
  );
}

const createStyles = (themeColors: AppColors) => (StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 30,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: themeColors.canvas,
  },
  communityHeader: {
    justifyContent: "flex-start",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 18,
    borderBottomColor: themeColors.line,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  communityBack: { width: 30, height: 44 },
  communityMuted: { color: themeColors.muted },
  communityRetry: { backgroundColor: themeColors.primary },
  communityList: { paddingHorizontal: 20 },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: themeColors.pale,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    paddingHorizontal: 40,
  },
  emptyText: { fontSize: 15, color: themeColors.muted, textAlign: "center" },
  retryBtn: { backgroundColor: themeColors.primary, borderRadius: 18, paddingVertical: 8, paddingHorizontal: 18 },
  retryText: { color: themeColors.onPrimary, fontWeight: "700" },
  listContent: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
  },
  older: { marginVertical: 12 },
  photoBtn: { width: 38, height: 42, alignItems: "center", justifyContent: "center" },
  notice: {
    marginHorizontal: 12,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: themeColors.errorFill,
  },
  noticeText: { color: themeColors.error, fontSize: 13, fontWeight: "600" },
}));
