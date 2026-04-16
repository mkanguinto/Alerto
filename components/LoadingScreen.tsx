import React from 'react';
import { View, ActivityIndicator, StyleSheet, Animated } from 'react-native';
import { ScaledText } from '../app/ScaledText';

interface LoadingScreenProps {
  message?: string;
  subMessage?: string;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ 
  message = "Loading Alerto...", 
  subMessage = "Stay prepared, stay safe" 
}) => {
  const fadeAnim = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, []);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.inner, { opacity: fadeAnim }]}>
        <View style={styles.spinnerContainer}>
          <ActivityIndicator size="large" color="#D62828" />
        </View>
        <ScaledText variant="h3" style={styles.message}>{message}</ScaledText>
        <ScaledText variant="caption" style={styles.subMessage}>{subMessage}</ScaledText>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F7F7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inner: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  spinnerContainer: {
    marginBottom: 24,
    transform: [{ scale: 1.5 }],
  },
  message: {
    color: '#0D0D0D',
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  subMessage: {
    color: '#8E8E93',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
});
