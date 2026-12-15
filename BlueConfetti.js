import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Dimensions } from 'react-native';

const COLORS = ['#38BDF8', '#0EA5E9', '#60A5FA', '#3B82F6', '#93C5FD', '#BAE6FD'];
const COUNT = 40;

// Confeti azul que cae por toda la pantalla (como el de objetivos cumplidos).
export default function BlueConfetti({ active }) {
    const { width, height } = Dimensions.get('window');
    const particles = useRef(Array.from({ length: COUNT }).map((_, i) => ({
        x: new Animated.Value(0), y: new Animated.Value(0), r: new Animated.Value(0), o: new Animated.Value(0),
        size: 6 + (i % 4) * 2.5, round: i % 3 === 0, color: COLORS[i % COLORS.length], duration: 2400 + Math.random() * 1800,
    }))).current;

    useEffect(() => {
        if (!active) return;
        particles.forEach((p) => {
            const startX = Math.random() * width;
            p.x.setValue(startX); p.y.setValue(-20 - Math.random() * 200); p.r.setValue(0); p.o.setValue(1);
            Animated.parallel([
                Animated.timing(p.y, { toValue: height + 40, duration: p.duration, useNativeDriver: true }),
                Animated.timing(p.x, { toValue: startX + (Math.random() - 0.5) * 160, duration: p.duration, useNativeDriver: true }),
                Animated.timing(p.r, { toValue: 10, duration: p.duration, useNativeDriver: true }),
                Animated.timing(p.o, { toValue: 0, duration: p.duration, useNativeDriver: true }),
            ]).start();
        });
    }, [active]);

    if (!active) return null;
    return (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
            {particles.map((p, i) => (
                <Animated.View key={i} style={{
                    position: 'absolute', width: p.size, height: p.round ? p.size : p.size * 0.55,
                    borderRadius: p.round ? p.size / 2 : 2, backgroundColor: p.color, opacity: p.o,
                    transform: [{ translateX: p.x }, { translateY: p.y }, { rotate: p.r.interpolate({ inputRange: [0, 10], outputRange: ['0deg', '720deg'] }) }],
                }} />
            ))}
        </View>
    );
}
