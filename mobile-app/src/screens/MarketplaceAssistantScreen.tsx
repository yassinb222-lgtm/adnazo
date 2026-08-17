import React, { useState } from 'react';
import { useThemedStyles } from '../theme/useThemeColors';
import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import branding from '../config/branding';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

interface Props {
  onSendMessage?: (message: string) => Promise<string>;
  initialMessages?: Message[];
}

export default function MarketplaceAssistantScreen({ onSendMessage, initialMessages = [] }: Props) {
  const styles = useThemedStyles((colors) => StyleSheet.create({
    container: { flex: 1, padding: 16, backgroundColor: colors.backgroundSecondary },
    brand: { fontSize: 14, color: colors.primary, fontWeight: '600' },
    title: { fontSize: 22, fontWeight: '700', marginVertical: 8 },
    list: { flex: 1, marginBottom: 12 },
    bubble: { borderRadius: 12, padding: 12, marginBottom: 8, maxWidth: '85%' },
    userBubble: { backgroundColor: colors.primary, alignSelf: 'flex-end' },
    aiBubble: { backgroundColor: colors.card, alignSelf: 'flex-start' },
    userText: { color: colors.white },
    aiText: { color: colors.textPrimary },
    inputRow: { flexDirection: 'row', gap: 8 },
    input: { flex: 1, backgroundColor: colors.card, borderRadius: 10, padding: 12, fontSize: 16 },
    sendBtn: { backgroundColor: colors.primary, borderRadius: 10, paddingHorizontal: 16, justifyContent: 'center' },
    sendText: { color: colors.white, fontWeight: '600' }
  }));


  const [messages, setMessages] = useState<Message[]>(initialMessages.length ? initialMessages : [{
    id: '0', role: 'assistant', text: `Hi! I'm your ${branding.appName} assistant. Ask me to search, recommend, or optimize listings.`
  }]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  const send = async () => {
    if (!input.trim() || loading) return;
    const userMsg: Message = { id: Date.now().toString(), role: 'user', text: input.trim() };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setLoading(true);
    try {
      const reply = onSendMessage ? await onSendMessage(userMsg.text) : `Searching for "${userMsg.text}"...`;
      setMessages(prev => [...prev, { id: Date.now() + 'a', role: 'assistant', text: reply }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined} testID="marketplace-assistant-screen">
      <Text style={styles.brand}>{branding.appName} AI</Text>
      <Text style={styles.title}>Marketplace Assistant</Text>
      <FlatList
        data={messages}
        keyExtractor={item => item.id}
        style={styles.list}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.role === 'user' ? styles.userBubble : styles.aiBubble]}>
            <Text style={item.role === 'user' ? styles.userText : styles.aiText}>{item.text}</Text>
          </View>
        )}
      />
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={input}
          onChangeText={setInput}
          placeholder="Ask anything..."
          testID="assistant-input"
          accessibilityLabel="Voice-ready text input"
        />
        <TouchableOpacity style={styles.sendBtn} onPress={send} testID="assistant-send">
          <Text style={styles.sendText}>{loading ? '...' : 'Send'}</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}
