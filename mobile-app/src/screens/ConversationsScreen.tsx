import React, { useEffect, useCallback } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, TextInput } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getConversations, searchChat, Conversation } from '../api/chat';
import { connectChatSocket, onNewMessage } from '../services/chat-socket';
import { useRefreshControl } from '../hooks/useRefreshControl';
import { useThemeMode } from '../theme/useThemeColors';
import { getPalette, SPACING, RADIUS } from '../theme/designSystem';
import { Typography } from '../theme/typography';
import { MainStackParamList } from '../types';
import EmptyState from '../components/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { formatDate } from '../utils/formatters';

export default function ConversationsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<MainStackParamList>>();
  const { isDark } = useThemeMode();
  const palette = getPalette(isDark);
  const [conversations, setConversations] = React.useState<Conversation[]>([]);
  const [unreadTotal, setUnreadTotal] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState('');
  const [isSearching, setIsSearching] = React.useState(false);

  const loadConversations = useCallback(async () => {
    try {
      if (searchQuery.trim()) {
        setIsSearching(true);
        const data = await searchChat({ keyword: searchQuery.trim() });
        setConversations(data.conversations);
      } else {
        const data = await getConversations();
        setConversations(data.conversations);
        setUnreadTotal(data.unreadTotal);
      }
    } catch {
      setConversations([]);
    } finally {
      setIsLoading(false);
      setIsSearching(false);
    }
  }, [searchQuery]);

  const { refreshControl } = useRefreshControl(loadConversations);

  useEffect(() => {
    connectChatSocket().catch(() => {});
    loadConversations();
    const unsub = onNewMessage(() => {
      if (!searchQuery.trim()) loadConversations();
    });
    return unsub;
  }, [loadConversations, searchQuery]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery.trim()) loadConversations();
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, loadConversations]);

  const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: palette.backgroundSecondary },
    unreadBadge: { ...Typography.bodySm(palette.primary, false), padding: SPACING.sm, textAlign: 'center' },
    searchInput: {
      margin: SPACING.sm,
      padding: SPACING.sm,
      backgroundColor: palette.card,
      borderRadius: RADIUS.sm,
      borderWidth: 1,
      borderColor: palette.border,
      ...Typography.body(palette.text, false),
    },
    searchingText: { ...Typography.caption(palette.textSecondary, false), textAlign: 'center', paddingBottom: SPACING.xs },
    row: {
      flexDirection: 'row',
      padding: SPACING.md,
      backgroundColor: palette.card,
      borderBottomWidth: 1,
      borderBottomColor: palette.border,
      alignItems: 'center',
    },
    avatar: {
      width: SPACING.xxxl + SPACING.xs,
      height: SPACING.xxxl + SPACING.xs,
      borderRadius: SPACING.lg + SPACING.xs,
      backgroundColor: palette.primary,
      justifyContent: 'center',
      alignItems: 'center',
      marginRight: SPACING.sm,
    },
    avatarText: Typography.bodyLg(palette.white, false),
    content: { flex: 1 },
    header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: SPACING.xxs },
    name: Typography.bodyLg(palette.text, false),
    time: Typography.caption(palette.textSecondary, false),
    preview: Typography.bodySm(palette.textSecondary, false),
    badge: {
      backgroundColor: palette.primary,
      borderRadius: RADIUS.md,
      minWidth: SPACING.lg,
      height: SPACING.lg,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: SPACING.xxs + 2,
    },
    badgeText: Typography.caption(palette.white, false),
    skeletonWrap: { padding: SPACING.md, gap: SPACING.sm },
  });

  const handlePress = (conv: Conversation) => {
    navigation.navigate('Chat', {
      conversationId: conv.id,
      otherUserName: conv.otherUser.name,
    });
  };

  if (isLoading) {
    return (
      <View style={styles.container}>
        <View style={styles.skeletonWrap}>
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} height={SPACING.xxxl * 2} radius={RADIUS.sm} />
          ))}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container} testID="conversations-screen">
      {unreadTotal > 0 && !searchQuery.trim() && (
        <Text style={styles.unreadBadge} testID="unread-total">{unreadTotal} unread</Text>
      )}
      <TextInput
        style={styles.searchInput}
        placeholder="Search conversations..."
        placeholderTextColor={palette.textSecondary}
        value={searchQuery}
        onChangeText={setSearchQuery}
        testID="conversation-search"
        clearButtonMode="while-editing"
      />
      {isSearching && <Text style={styles.searchingText}>Searching...</Text>}
      <FlatList
        data={conversations}
        keyExtractor={(item) => String(item.id)}
        refreshControl={refreshControl}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.row} onPress={() => handlePress(item)} testID={`conversation-${item.id}`}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{(item.otherUser.name || '?').charAt(0).toUpperCase()}</Text>
            </View>
            <View style={styles.content}>
              <View style={styles.header}>
                <Text style={styles.name}>{item.otherUser.name}</Text>
                {item.lastMessageAt ? <Text style={styles.time}>{formatDate(item.lastMessageAt)}</Text> : null}
              </View>
              <Text style={styles.preview} numberOfLines={1}>
                {item.lastMessage || 'No messages yet'}
              </Text>
            </View>
            {item.unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{item.unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <EmptyState
            icon="💬"
            title="لا توجد محادثات"
            description="ابدأ محادثة مع البائعين من صفحة الإعلان"
            actionLabel="تصفح الإعلانات"
            onAction={() => navigation.navigate('Home' as never)}
          />
        }
      />
    </View>
  );
}
