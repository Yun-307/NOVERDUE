import React, { useRef, useState } from 'react';
import { Animated, PanResponder, StyleSheet, View } from 'react-native';
import type { Product } from '../theme';
import EggBadgeButton from './EggBadgeButton';
import { DailyOmikuji } from './DailyOmikuji';
import { SheetModal } from './HeiseiUI';

const SIZE = 58;
const MARGIN = 12;
type Point = { x: number; y: number };

export function FloatingOmikuji({ using, onOpenProduct, onGoAdd }: {
  using: Product[];
  onOpenProduct: (id: string) => void;
  onGoAdd: () => void;
}) {
  const [visible, setVisible] = useState(false);
  const [ready, setReady] = useState(false);
  const position = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const current = useRef<Point>({ x: 0, y: 0 });
  const start = useRef<Point>({ x: 0, y: 0 });
  const bounds = useRef({ width: 0, height: 0 });
  const initialized = useRef(false);
  const clamp = (p: Point): Point => ({
    x: Math.min(Math.max(0, bounds.current.width - SIZE), Math.max(0, p.x)),
    y: Math.min(Math.max(0, bounds.current.height - SIZE), Math.max(0, p.y)),
  });
  const move = (p: Point) => {
    const next = clamp(p);
    current.current = next;
    position.setValue(next);
  };
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 6 || Math.abs(g.dy) > 6,
    onPanResponderGrant: () => { start.current = { ...current.current }; },
    onPanResponderMove: (_, g) => move({ x: start.current.x + g.dx, y: start.current.y + g.dy }),
    onPanResponderTerminationRequest: () => true,
  })).current;

  // This overlay is a sibling of the entire scrollable feed, not a
  // child of it. The measured bounds are the visible scrolling viewport.
  return (
    <View
      pointerEvents="box-none"
      style={styles.overlay}
      onLayout={({ nativeEvent: { layout } }) => {
        bounds.current = { width: layout.width, height: layout.height };
        if (layout.width <= 0 || layout.height <= 0) return;
        if (!initialized.current) {
          initialized.current = true;
          move({ x: layout.width - SIZE - MARGIN, y: layout.height - SIZE - MARGIN });
          setReady(true);
        } else move(current.current);
      }}
    >
      {ready && <Animated.View {...pan.panHandlers} style={[styles.egg, { transform: position.getTranslateTransform() }]}>
        <EggBadgeButton size={SIZE} isOpen={visible} accentColor="#FFFDF8"
          accessibilityLabel="今日靈籤" onPress={() => setVisible(true)} />
      </Animated.View>}
      <SheetModal visible={visible} onClose={() => setVisible(false)} title="今日靈籤">
        <View style={{ paddingVertical: 8 }}>
          <DailyOmikuji cosmetics={using}
            onOpenProduct={(p) => { setVisible(false); onOpenProduct(p.id); }}
            onGoAdd={() => { setVisible(false); onGoAdd(); }} />
        </View>
      </SheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 20 },
  egg: { position: 'absolute', top: 0, left: 0, width: SIZE, height: SIZE },
});
