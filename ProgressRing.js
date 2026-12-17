import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

/**
 * Anillo de progreso con react-native-svg (idéntico en Android, iOS y Web).
 */
export default function ProgressRing({
    size = 68,
    strokeWidth = 6,
    progress = 0,
    color = '#34D399',
    trackColor = '#232329',
    completed = false,
    showLabel = true,
}) {
    const pct = Math.max(0, Math.min(100, Number(progress) || 0));
    const displayPct = Math.round(Number(progress) || 0);
    const activeColor = completed ? '#34D399' : color;

    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - pct / 100);
    const c = size / 2;

    return (
        <View style={[styles.container, { width: size, height: size }]}>
            <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
                <Circle cx={c} cy={c} r={radius} stroke={trackColor} strokeWidth={strokeWidth} fill="none" />
                {pct > 0 && (
                    <Circle
                        cx={c}
                        cy={c}
                        r={radius}
                        stroke={activeColor}
                        strokeWidth={strokeWidth}
                        fill="none"
                        strokeLinecap="round"
                        strokeDasharray={`${circumference} ${circumference}`}
                        strokeDashoffset={offset}
                        transform={`rotate(-90 ${c} ${c})`}
                    />
                )}
            </Svg>
            {showLabel && (
                completed ? (
                    <Text style={[styles.completedText, { color: activeColor }]}>✓</Text>
                ) : (
                    <Text style={[styles.percentText, size < 50 && { fontSize: 10 }]}>{displayPct}%</Text>
                )
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { justifyContent: 'center', alignItems: 'center' },
    percentText: { color: '#F4F4F5', fontSize: 13, fontWeight: '700' },
    completedText: { fontSize: 18, fontWeight: '800' },
});
