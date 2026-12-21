import React, { useEffect, useRef } from 'react';
import {
  View,
  Image,
  StyleSheet,
  Animated,
  Easing,
} from 'react-native';

type LoadingScreenProps = {
  progress?: number;
  isFinished?: boolean;
  onFinish?: () => void;
};

export default function LoadingScreen({
  progress = 0,
  isFinished = false,
  onFinish,
}: LoadingScreenProps) {
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const progressAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progressAnim, {
      toValue: progress,
      duration: 120,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [progress, progressAnim]);

  useEffect(() => {
    if (isFinished) {
      const timer = setTimeout(() => {
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 400,
          useNativeDriver: true,
        }).start(() => {
          if (onFinish) onFinish();
        });
      }, 200);
      return () => clearTimeout(timer);
    }
  }, [isFinished, fadeAnim, onFinish]);

  const progressWidth = progressAnim.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
      <Image
        source={require('../assets/badges/cat.png')}
        style={styles.catImage}
        resizeMode="contain"
        fadeDuration={0}
      />

      <View style={styles.progressContainer}>
        <Animated.View style={[styles.progressBar, { width: progressWidth }]} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  catImage: {
    width: 100,
    height: 100,
    marginBottom: 24,
  },
  progressContainer: {
    width: 180,
    height: 6,
    backgroundColor: '#E9DFD1',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#A6886D',
    borderRadius: 999,
  },
});