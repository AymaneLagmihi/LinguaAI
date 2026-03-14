import React, { useEffect, useState } from 'react';
import { View, Text, Button, FlatList, StyleSheet, TouchableOpacity } from 'react-native';
import { StackNavigationProp } from '@react-navigation/stack';
import { RootStackParamList } from '../navigation/AppNavigator';
import { supabase } from '../lib/supabase';
import { useStore } from '../lib/store';

type HomeScreenNavigationProp = StackNavigationProp<RootStackParamList, 'Home'>;

type Props = {
  navigation: HomeScreenNavigationProp;
};

const TOPICS = [
  'Free conversation',
  'Ordering at a restaurant',
  'Asking for directions',
  'Shopping at the market',
  'Booking a hotel',
  'Talking about your family'
];

export default function HomeScreen({ navigation }: Props) {
  const { user } = useStore();
  const [conversations, setConversations] = useState<any[]>([]);

  useEffect(() => {
    fetchConversations();
  }, []);

  const fetchConversations = async () => {
    const { data, error } = await supabase
      .from('conversations')
      .select('*')
      .order('created_at', { ascending: false });
    
    if (data) setConversations(data);
  };

  const startConversation = async (topic: string) => {
    const { data, error } = await supabase
      .from('conversations')
      .insert({ topic, user_id: user?.id })
      .select()
      .single();
    
    if (data) {
      navigation.navigate('Conversation', { topic });
    }
  };

  React.useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Button onPress={() => navigation.navigate('Settings')} title="Settings" />
      ),
    });
  }, [navigation]);

  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Ready to practice {user?.target_language}, {user?.email}?</Text>
      
      <Text style={styles.sectionTitle}>Start New Conversation</Text>
      <FlatList
        data={TOPICS}
        keyExtractor={item => item}
        horizontal
        showsHorizontalScrollIndicator={false}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.topicCard} onPress={() => startConversation(item)}>
            <Text style={styles.topicText}>{item}</Text>
          </TouchableOpacity>
        )}
        style={styles.topicList}
      />

      <Text style={styles.sectionTitle}>Past Conversations</Text>
      <FlatList
        data={conversations}
        keyExtractor={item => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity style={styles.historyCard} onPress={() => navigation.navigate('Conversation', { topic: item.topic })}>
            <Text style={styles.historyTitle}>{item.topic}</Text>
            <Text style={styles.historyDate}>{new Date(item.created_at).toLocaleDateString()}</Text>
          </TouchableOpacity>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#fff',
  },
  greeting: {
    fontSize: 20,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    marginTop: 10,
    marginBottom: 10,
  },
  topicList: {
    maxHeight: 120,
    marginBottom: 20,
  },
  topicCard: {
    backgroundColor: '#007AFF',
    padding: 16,
    borderRadius: 12,
    marginRight: 10,
    justifyContent: 'center',
    alignItems: 'center',
    width: 140,
    height: 100,
  },
  topicText: {
    color: '#fff',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  historyCard: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  historyTitle: {
    fontSize: 16,
    fontWeight: '500',
  },
  historyDate: {
    fontSize: 12,
    color: '#666',
    marginTop: 4,
  },
});
