import { useEffect, useRef } from 'react';
import { Animated, Keyboard, PanResponder } from 'react-native';

// Attach panHandlers to the top grabber/header ONLY. The ScrollView below
// keeps normal vertical scrolling, and tapping the close button still works.
export function useSheetDrag(visible: boolean, onClose: () => void) {
  const translateY = useRef(new Animated.Value(0)).current;
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    translateY.stopAnimation();
    translateY.setValue(0);
  }, [visible, translateY]);
  const reset = () => Animated.spring(translateY, { toValue: 0, useNativeDriver: true }).start();
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 4,
    onPanResponderMove: (_, g) => translateY.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > 90 || (g.dy > 18 && g.vy > 0.8)) {
        Keyboard.dismiss();
        Animated.timing(translateY, { toValue: 1000, duration: 180, useNativeDriver: true })
          .start(({ finished }) => { if (finished) closeRef.current(); });
      } else reset();
    },
    onPanResponderTerminate: reset,
    onPanResponderTerminationRequest: () => true,
  })).current;
  return { translateY, panHandlers: pan.panHandlers };
}
