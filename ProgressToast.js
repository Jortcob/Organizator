import React, { useEffect, useRef } from 'react';
import { Animated, Text, StyleSheet, Platform, StatusBar } from 'react-native';

// Banner superior animado: avisa cuando el usuario está cerca de cumplir un objetivo.
export default function ProgressToast({ toast, onHide }) {
    const y = useRef(new Animated.Value(-120)).current;

    useEffect(() => {
        if (!toast) return undefined;
        y.setValue(-120);
        Animated.spring(y, { toValue: 0, friction: 7, useNativeDriver: true }).start();
        const timer = setTimeout(() => {
            Animated.timing(y, { toValue: -120, duration: 250, useNativeDriver: true }).start(() => onHide && onHide());
        }, 4500);
        return () => clearTimeout(timer);
    }, [toast?.key]);

    if (!toast) return null;
    return (
        <Animated.View
            pointerEvents="none"
            style={[styles.wrap, { borderLeftColor: toast.color || '#34D399', transform: [{ translateY: y }] }]}
        >
            <Text style={styles.title}>🔥 {toast.title}</Text>
            <Text style={styles.msg}>{toast.message}</Text>
        </Animated.View>
    );
}

const styles = StyleSheet.create({
    wrap: {
        position: 'absolute',
        top: (Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 44) + 6,
        left: 14,
        right: 14,
        backgroundColor: '#18181B',
        borderRadius: 14,
        borderLeftWidth: 4,
        padding: 14,
        zIndex: 50,
        elevation: 8,
    },
    title: { color: '#FAFAFA', fontSize: 14, fontWeight: '700' },
    msg: { color: '#A1A1AA', fontSize: 13, marginTop: 3 },
});
