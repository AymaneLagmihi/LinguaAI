import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { RouteProp } from '@react-navigation/native';
import { RootStackParamList } from '../navigation/AppNavigator';
import { useStore } from '../lib/store';
import { supabase } from '../lib/supabase';
import { useAudioRecorder } from '../hooks/useAudioRecorder';
import { Audio } from 'expo-av';

type ConversationScreenRouteProp = RouteProp<RootStackParamList, 'Conversation'>;

type Props = {
  route: ConversationScreenRouteProp;
};

export default function ConversationScreen({ route }: Props) {
  const { topic } = route.params;
  const { user } = useStore();
  const [messages, setMessages] = useState<any[]>([]);
  const [micState, setMicState] = useState<'idle' | 'recording' | 'processing'>('idle');
  const [currentConversationId, setCurrentConversationId] = useState<string | null>(null);

  const { startRecording, stopRecording, isRecording } = useAudioRecorder();

  useEffect(() => {
    // Determine the current conversation ID
    initializeConversation();
  }, []);

  const initializeConversation = async () => {
    if (!user) return;
    const { data } = await supabase
      .from('conversations')
      .select('id')
      .eq('user_id', user.id)
      .eq('topic', topic)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    if (data) {
      setCurrentConversationId(data.id);
      fetchMessages(data.id);
    }
  };

  const fetchMessages = async (convId: string) => {
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', convId)
      .order('created_at', { ascending: true });
    
    if (data) {
      setMessages(data);
    }
  };

  const callConverse = async (audioUri: string) => {
    if (!currentConversationId || !user) return;
    try {
      const formData = new FormData();
      formData.append("audio", { uri: audioUri, name: "voice.m4a", type: "audio/m4a" } as any);
      formData.append("conversation_id", currentConversationId);
      formData.append("target_language", user.target_language || 'Spanish');
      formData.append("proficiency_level", user.proficiency_level || 'Beginner');

      const { data, error } = await supabase.functions.invoke("converse", {
        body: formData,
      });

      if (error) {
        console.error("Invoke Error:", error);
        return;
      }

      if (data) {
        // Fetch newly added messages from DB
        fetchMessages(currentConversationId);
        
        if (data.audio_base64) {
          await playAudioFromBase64(data.audio_base64);
        } else {
          setMicState('idle');
        }
      } else {
        setMicState('idle');
      }
    } catch (e) {
      console.error(e);
      setMicState('idle');
    }
  };

  const playAudioFromBase64 = async (base64: string) => {
    try {
      const uri = `data:audio/mp3;base64,${base64}`;
      const { sound } = await Audio.Sound.createAsync({ uri });
      await sound.playAsync();
      
      sound.setOnPlaybackStatusUpdate((status) => {
        if (status.isLoaded && status.didJustFinish) {
          sound.unloadAsync();
          setMicState("idle"); 
        }
      });
    } catch (err) {
      console.error("Audio playback failed", err);
      setMicState('idle');
    }
  };

  const handleMicPress = async () => {
    if (micState === 'idle') {
      setMicState('recording');
      await startRecording();
    } else if (micState === 'recording') {
      setMicState('processing');
      const uri = await stopRecording();
      if (uri) {
        await callConverse(uri);
      } else {
        setMicState('idle');
      }
    }
  };

  return (
    <View style={styles.container}>
      <ScrollView style={styles.chatArea}>
        {messages.length === 0 && (
          <Text style={styles.emptyText}>Start speaking about: {topic}</Text>
        )}
        {messages.map((msg, idx) => (
          <View key={idx} style={[styles.messageBubble, msg.role === 'user' ? styles.userMsg : styles.aiMsg]}>
            <Text style={msg.role === 'user' ? styles.userText : styles.aiText}>{msg.content}</Text>
            {msg.grammar_correction && (
              <View style={styles.correctionCard}>
                <Text style={styles.correctionLabel}>Correction:</Text>
                <Text style={styles.correctionText}>{msg.grammar_correction}</Text>
              </View>
            )}
          </View>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        <TouchableOpacity 
          style={[
            styles.micButton, 
            micState === 'recording' && styles.micRecording,
            micState === 'processing' && styles.micProcessing
          ]} 
          onPress={handleMicPress}
          disabled={micState === 'processing'}
        >
          {micState === 'processing' ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.micIcon}>{micState === 'recording' ? '⏹' : '🎤'}</Text>
          )}
        </TouchableOpacity>
        <Text style={styles.micLabel}>
          {micState === 'idle' ? 'Tap to speak' : micState === 'recording' ? 'Listening...' : 'Thinking...'}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#FAFAFA' },
  chatArea: { flex: 1, padding: 16 },
  emptyText: { textAlign: 'center', color: '#888', marginTop: 40 },
  messageBubble: { padding: 12, borderRadius: 16, marginBottom: 12, maxWidth: '80%' },
  userMsg: { backgroundColor: '#007AFF', alignSelf: 'flex-end', borderBottomRightRadius: 4 },
  aiMsg: { backgroundColor: '#E5E5EA', alignSelf: 'flex-start', borderBottomLeftRadius: 4 },
  userText: { color: '#fff', fontSize: 16 },
  aiText: { color: '#000', fontSize: 16 },
  correctionCard: { marginTop: 8, padding: 8, backgroundColor: '#FFF3CD', borderRadius: 8, borderWidth: 1, borderColor: '#FFEEBA' },
  correctionLabel: { fontSize: 12, fontWeight: 'bold', color: '#856404' },
  correctionText: { fontSize: 14, color: '#856404', marginTop: 2 },
  footer: { padding: 24, alignItems: 'center', backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#eee' },
  micButton: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#007AFF', justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
  micRecording: { backgroundColor: '#FF3B30' },
  micProcessing: { backgroundColor: '#FF9500' },
  micIcon: { fontSize: 28 },
  micLabel: { fontSize: 14, color: '#666' }
});
