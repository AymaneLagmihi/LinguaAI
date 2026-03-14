import React, { useState } from 'react';
import { View, Text, StyleSheet, Button, TextInput, Alert } from 'react-native';
import { supabase } from '../lib/supabase';
import { useStore } from '../lib/store';

export default function SettingsScreen() {
  const { user, setUser } = useStore();
  
  const [targetLanguage, setTargetLanguage] = useState(user?.target_language || 'Spanish');
  const [proficiencyLevel, setProficiencyLevel] = useState(user?.proficiency_level || 'Beginner');

  const handleSave = async () => {
    if (!user) return;
    
    // Validate Level
    if (!['Beginner', 'Intermediate', 'Advanced'].includes(proficiencyLevel)) {
      Alert.alert('Error', 'Proficiency level must be Beginner, Intermediate, or Advanced');
      return;
    }

    const { data, error } = await supabase
      .from('users')
      .update({
        target_language: targetLanguage,
        proficiency_level: proficiencyLevel,
      })
      .eq('id', user.id)
      .select()
      .single();

    if (error) {
      Alert.alert('Error updating profile', error.message);
    } else if (data) {
      setUser(data);
      Alert.alert('Success', 'Profile updated');
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Target Language</Text>
      <TextInput 
        style={styles.input} 
        value={targetLanguage} 
        onChangeText={setTargetLanguage} 
        placeholder="e.g. Spanish"
      />

      <Text style={styles.label}>Proficiency Level</Text>
      <TextInput 
        style={styles.input} 
        value={proficiencyLevel} 
        onChangeText={setProficiencyLevel} 
        placeholder="Beginner, Intermediate, Advanced"
      />
      
      <View style={styles.buttonGroup}>
        <Button title="Save Preferences" onPress={handleSave} />
      </View>
      
      <View style={styles.buttonGroup}>
        <Button title="Sign Out" onPress={signOut} color="red" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#fff',
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    marginTop: 16,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: '#ccc',
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
  },
  buttonGroup: {
    marginTop: 24,
  },
});
