import React, { useRef, useState, useEffect } from 'react';
import { Modal, View, Text, FlatList, TouchableOpacity, StyleSheet, Animated, useWindowDimensions, SafeAreaView } from 'react-native';

export const TUTORIAL_STEPS = [
    { icon: '🏠', color: '#38BDF8', title: 'Inicio: anillos y metas', text: 'Tus anillos muestran de un vistazo cuánto llevas de calorías, horas de trabajo, entrenos y ahorro. Al completarlos celebrarás cada meta.' },
    { icon: '🥗', color: '#F59E0B', title: 'Dieta, macros y OCR', text: 'Registra comidas buscando alimentos o escanea la etiqueta nutricional con la cámara: la app lee calorías y macros por ti.' },
    { icon: '🏋️', color: '#FB7185', title: 'Entrenamiento', text: 'Anota series, pesos y duración, guarda rutinas y adjunta una foto de progreso a cada sesión.' },
    { icon: '💼', color: '#38BDF8', title: 'Trabajo y horas', text: 'Define tu horario semanal y la app calcula tus horas, extras e ingresos. Marca días sin jornada cuando lo necesites.' },
    { icon: '💶', color: '#34D399', title: 'Economía', text: 'Controla ingresos, gastos y el balance de tu ciclo (mes o nómina) para llegar a tu meta de ahorro.' },
    { icon: '🔔', color: '#A78BFA', title: 'Ajustes y notificaciones', text: 'Edita tu perfil y objetivos, y activa avisos de progreso, motivación y alertas preventivas. Puedes repetir este tutorial desde Ajustes.' },
];

function Slide({ step, width, active }) {
    const scale = useRef(new Animated.Value(0.7)).current;
    const fade = useRef(new Animated.Value(0)).current;
    useEffect(() => {
        if (!active) return;
        scale.setValue(0.7); fade.setValue(0);
        Animated.parallel([
            Animated.spring(scale, { toValue: 1, friction: 6, useNativeDriver: true }),
            Animated.timing(fade, { toValue: 1, duration: 350, useNativeDriver: true }),
        ]).start();
    }, [active, scale, fade]);
    return (
        <View style={[styles.slide, { width }]}>
            <Animated.View style={[styles.iconWrap, { borderColor: step.color, backgroundColor: `${step.color}22`, transform: [{ scale }] }]}>
                <Text style={styles.icon}>{step.icon}</Text>
            </Animated.View>
            <Animated.View style={{ opacity: fade, alignItems: 'center' }}>
                <Text style={styles.title}>{step.title}</Text>
                <Text style={styles.text}>{step.text}</Text>
            </Animated.View>
        </View>
    );
}

export default function TutorialModal({ visible, onClose }) {
    const { width } = useWindowDimensions();
    const w = Math.min(width, 520);
    const listRef = useRef(null);
    const [index, setIndex] = useState(0);
    const last = index === TUTORIAL_STEPS.length - 1;

    useEffect(() => { if (visible) setIndex(0); }, [visible]);

    const goTo = (i) => {
        setIndex(i);
        listRef.current?.scrollToOffset({ offset: i * w, animated: true });
    };

    return (
        <Modal visible={visible} animationType="fade" onRequestClose={onClose} statusBarTranslucent>
            <SafeAreaView style={styles.root}>
                <View style={styles.top}>
                    <Text style={styles.counter}>{index + 1} / {TUTORIAL_STEPS.length}</Text>
                    <TouchableOpacity onPress={onClose} accessibilityLabel="Saltar tutorial"><Text style={styles.skip}>Saltar</Text></TouchableOpacity>
                </View>
                <View style={{ width: w, alignSelf: 'center', flex: 1 }}>
                    <FlatList
                        ref={listRef}
                        data={TUTORIAL_STEPS}
                        keyExtractor={(s) => s.title}
                        horizontal
                        pagingEnabled
                        showsHorizontalScrollIndicator={false}
                        scrollEventThrottle={16}
                        onScroll={(e) => {
                            const i = Math.round(e.nativeEvent.contentOffset.x / w);
                            if (i !== index && i >= 0 && i < TUTORIAL_STEPS.length) setIndex(i);
                        }}
                        getItemLayout={(_, i) => ({ length: w, offset: w * i, index: i })}
                        renderItem={({ item, index: i }) => <Slide step={item} width={w} active={i === index} />}
                    />
                </View>
                <View style={styles.dots}>
                    {TUTORIAL_STEPS.map((s, i) => (
                        <TouchableOpacity key={s.title} onPress={() => goTo(i)} hitSlop={8}>
                            <View style={[styles.dot, i === index && { width: 22, backgroundColor: TUTORIAL_STEPS[index].color }]} />
                        </TouchableOpacity>
                    ))}
                </View>
                <TouchableOpacity style={[styles.cta, { backgroundColor: TUTORIAL_STEPS[index].color }]} onPress={() => (last ? onClose() : goTo(index + 1))} activeOpacity={0.85}>
                    <Text style={styles.ctaTxt}>{last ? '¡Empezar!' : 'Siguiente'}</Text>
                </TouchableOpacity>
            </SafeAreaView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, backgroundColor: '#000', paddingBottom: 24 },
    top: { flexDirection: 'row', justifyContent: 'space-between', padding: 20 },
    counter: { color: '#71717A', fontWeight: '600' },
    skip: { color: '#A1A1AA', fontWeight: '600' },
    slide: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
    iconWrap: { width: 132, height: 132, borderRadius: 66, borderWidth: 2, alignItems: 'center', justifyContent: 'center', marginBottom: 36 },
    icon: { fontSize: 60 },
    title: { color: '#FAFAFA', fontSize: 25, fontWeight: '800', textAlign: 'center', marginBottom: 14 },
    text: { color: '#A1A1AA', fontSize: 15.5, lineHeight: 23, textAlign: 'center' },
    dots: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginVertical: 20 },
    dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#27272A' },
    cta: { marginHorizontal: 24, paddingVertical: 15, borderRadius: 14, alignItems: 'center', maxWidth: 480, alignSelf: 'stretch' },
    ctaTxt: { color: '#000', fontSize: 16, fontWeight: '800' },
});
