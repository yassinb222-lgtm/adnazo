import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  getConversationMessages,
  sendMessage,
  markMessageRead,
  searchChat,
  ChatMessage
} from '../api/chat';
import {
  connectChatSocket,
  joinConversation,
  leaveConversation,
  sendSocketMessage,
  sendTyping,
  onNewMessage,
  onTyping,
  onMessageRead
} from '../services/chat-socket';
import { MainStackParamList } from '../types';
import LoadingSpinner from '../components/LoadingSpinner';

type Props = NativeStackScreenProps<MainStackParamList, 'Chat'>;

export default function ChatScreen({ route, navigation }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.backgroundSecondary },
    searchInput: {
      margin: 8, padding: 10, backgroundColor: colors.card, borderRadius: 8,
      borderWidth: 1, borderColor: colors.border, fontSize: 14
    },
    messageList: { padding: 16 },
    bubble: { maxWidth: '80%', padding: 12, borderRadius: 16, marginBottom: 8 },
    sent: { alignSelf: 'flex-end', backgroundColor: colors.primary },
    received: { alignSelf: 'flex-start', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
    messageText: { fontSize: 15, color: colors.textPrimary },
    meta: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 4, gap: 4 },
    time: { fontSize: 10, color: colors.textSecondary },
    readReceipt: { fontSize: 10, color: colors.primary },
    typing: { paddingHorizontal: 16, fontSize: 12, color: colors.textSecondary, fontStyle: 'italic' },
    inputRow: {
      flexDirection: 'row', padding: 12, backgroundColor: colors.card,
      borderTopWidth: 1, borderTopColor: colors.border, alignItems: 'flex-end'
    },
    input: {
      flex: 1, borderWidth: 1, borderColor: colors.border, borderRadius: 20,
      paddingHorizontal: 16, paddingVertical: 8, maxHeight: 100, fontSize: 15
    },
    sendBtn: {
      marginLeft: 8, backgroundColor: colors.primary, borderRadius: 20,
      paddingHorizontal: 16, paddingVertical: 10, justifyContent: 'center'
    },
    sendDisabled: { opacity: 0.5 },
    sendText: { color: colors.white, fontWeight: '600' },
    loader: { padding: 8 }
  }));


  const { conversationId, otherUserName } = route.params;
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [typingUser, setTypingUser] = useState<number | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<ChatMessage[]>([]);
  const listRef = useRef<FlatList>(null);

  useEffect(() => {
    navigation.setOptions({ title: otherUserName || 'Chat' });
  }, [navigation, otherUserName]);

  const loadMessages = useCallback(async () => {
    try {
      const data = await getConversationMessages(conversationId, 1, 50);
      setMessages(data.messages);
      setHasMore(data.messages.length >= 50);
    } catch {
      setMessages([]);
    } finally {
      setIsLoading(false);
    }
  }, [conversationId]);

  const handleSearch = useCallback(async (query: string) => {
    setSearchQuery(query);
    if (!query.trim()) {
      setSearchResults([]);
      return;
    }
    try {
      const data = await searchChat({ keyword: query.trim(), conversation: conversationId });
      setSearchResults(data.messages);
    } catch {
      setSearchResults([]);
    }
  }, [conversationId]);

  useEffect(() => {
    connectChatSocket().then(() => joinConversation(conversationId));
    loadMessages();

    const unsubMsg = onNewMessage((msg) => {
      const m = msg as ChatMessage;
      if (m.conversationId === conversationId) {
        setMessages((prev) => [...prev, m]);
        markMessageRead(m.id).catch(() => {});
      }
    });

    const unsubTyping = onTyping((data) => {
      if (data.conversationId === conversationId) {
        setTypingUser(data.isTyping ? data.userId : null);
      }
    });

    const unsubRead = onMessageRead((data) => {
      setMessages((prev) =>
        prev.map((m) => m.id === data.messageId ? { ...m, deliveryStatus: 'read', isRead: true } : m)
      );
    });

    return () => {
      leaveConversation(conversationId);
      unsubMsg();
      unsubTyping();
      unsubRead();
    };
  }, [conversationId, loadMessages]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || isSending) return;

    setIsSending(true);
    setInput('');

    try {
      sendSocketMessage({ conversationId, content: text }, async (result) => {
        const res = result as { success?: boolean; message?: ChatMessage };
        if (res?.success && res.message) {
          setMessages((prev) => [...prev, res.message!]);
        } else {
          const msg = await sendMessage({ conversationId, content: text });
          setMessages((prev) => [...prev, msg]);
        }
        setIsSending(false);
      });

      if (!isConnected()) {
        const msg = await sendMessage({ conversationId, content: text });
        setMessages((prev) => [...prev, msg]);
        setIsSending(false);
      }
    } catch {
      setIsSending(false);
    }
  };

  function isConnected() {
    const { isConnected: connected } = require('../services/chat-socket');
    return connected();
  }

  const handleTextChange = (text: string) => {
    setInput(text);
    sendTyping(conversationId);
  };

  const loadMore = async () => {
    if (!hasMore || isLoading) return;
    const page = Math.floor(messages.length / 50) + 1;
    try {
      const data = await getConversationMessages(conversationId, page, 50);
      setMessages((prev) => [...data.messages, ...prev]);
      setHasMore(data.messages.length >= 50);
    } catch {}
  };

  const displayMessages = searchQuery.trim() ? searchResults : messages;

  if (isLoading) return <LoadingSpinner message="Loading chat..." />;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="chat-screen"
    >
      <TextInput
        style={styles.searchInput}
        placeholder="Search messages..."
        value={searchQuery}
        onChangeText={handleSearch}
        testID="message-search"
      />
      <FlatList
        ref={listRef}
        data={displayMessages}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={styles.messageList}
        onEndReached={loadMore}
        onEndReachedThreshold={0.3}
        renderItem={({ item }) => (
          <View
            style={[styles.bubble, item.senderId === item.receiverId ? styles.sent : styles.received]}
            testID={`message-${item.id}`}
          >
            <Text style={styles.messageText}>{item.content}</Text>
            <View style={styles.meta}>
              <Text style={styles.time}>
                {new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </Text>
              {item.deliveryStatus === 'read' && <Text style={styles.readReceipt}>✓✓</Text>}
            </View>
          </View>
        )}
        ListHeaderComponent={
          hasMore ? <ActivityIndicator style={styles.loader} color="colors.primary" /> : null
        }
      />

      {typingUser && (
        <Text style={styles.typing} testID="typing-indicator">Typing...</Text>
      )}

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={handleTextChange}
          placeholder="Type a message..."
          multiline
          testID="chat-input"
        />
        <TouchableOpacity
          style={[styles.sendBtn, !input.trim() && styles.sendDisabled]}
          onPress={handleSend}
          disabled={!input.trim() || isSending}
          testID="send-button"
        >
          <Text style={styles.sendText}>{isSending ? '...' : 'Send'}</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
