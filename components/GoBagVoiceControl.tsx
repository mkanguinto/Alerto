import React, { useState } from 'react';
import { TouchableOpacity, Image, StyleSheet, View, Animated, Text } from 'react-native';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import * as ExpoSpeech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';

interface GoBagVoiceControlProps {
  onCommand: (action: 'add' | 'remove', itemName: string) => void;
  activeProfile: string;
}

export function GoBagVoiceControl({ onCommand, activeProfile }: GoBagVoiceControlProps) {
  const [isListening, setIsListening] = useState(false);
  const pulseAnim = React.useRef(new Animated.Value(1)).current;

  useSpeechRecognitionEvent('result', (event) => {
    const transcript = event.results[0]?.transcript?.toLowerCase() || '';
    if (!transcript) return;

    processCommand(transcript);
    stopListening();
  });

  useSpeechRecognitionEvent('error', () => stopListening());
  useSpeechRecognitionEvent('end', () => stopListening());

  const processCommand = (text: string) => {
    let action: 'add' | 'remove' | null = null;
    let target = '';

    const addMarkers = ['add', 'pack', 'packed', 'check', 'include'];
    const removeMarkers = ['remove', 'uncheck', 'unpack', 'delete', 'take out'];

    if (addMarkers.some(m => text.startsWith(m) || text.includes(` ${m} `))) {
      action = 'add';
      target = stripMarkers(text, addMarkers);
    } else if (removeMarkers.some(m => text.startsWith(m) || text.includes(` ${m} `))) {
      action = 'remove';
      target = stripMarkers(text, removeMarkers);
    }

    if (action && target) {
      onCommand(action, target.trim());
    } else {
      ExpoSpeech.speak("I didn't catch that. Try saying add water or remove meds.");
    }
  };

  const stripMarkers = (text: string, markers: string[]) => {
    let result = text;
    markers.forEach(m => {
      result = result.replace(new RegExp(`^${m}\\s+`, 'i'), '');
      result = result.replace(new RegExp(`\\s+${m}\\s+`, 'i'), ' ');
    });
    // Strip common filler words
    return result.replace(/^(the|my|some|a|an)\s+/i, '').trim();
  };

  const startListening = async () => {
    const { granted } = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!granted) return;

    setIsListening(true);
    Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.3, duration: 600, useNativeDriver: true }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      ])
    ).start();

    ExpoSpeechRecognitionModule.start({
      lang: 'en-US',
      interimResults: false,
    });
  };

  const stopListening = () => {
    setIsListening(false);
    pulseAnim.setValue(1);
    ExpoSpeechRecognitionModule.stop();
  };

  return (
    <View style={styles.container}>
      {isListening && (
        <Animated.View style={[styles.pulse, { transform: [{ scale: pulseAnim }] }]} />
      )}
      <TouchableOpacity 
        onPress={isListening ? stopListening : startListening}
        style={[styles.btn, isListening && styles.btnActive]}
        activeOpacity={0.7}
      >
        <Image 
          source={require('../assets/images/voice.png')} 
          style={styles.icon} 
          resizeMode="contain" 
        />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  btn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.1,
    shadowRadius: 5,
    elevation: 3,
    borderWidth: 1,
    borderColor: '#EBEBEB',
  },
  btnActive: {
    backgroundColor: '#D62828',
    borderColor: '#D62828',
  },
  icon: {
    width: 24,
    height: 24,
  },
  pulse: {
    position: 'absolute',
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(214, 40, 40, 0.2)',
  }
});
