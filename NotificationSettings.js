import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, Switch, TouchableOpacity, StyleSheet, Alert, Linking } from 'react-native';
import {
    loadNotifSettings,
    saveNotifSettings,
    requestPermission,
    getPermissionStatus,
    sendTestNotification,
    evaluateNotifications,
    notificationsSupported,
} from './notifications';
import { getStoreState } from './dataStore';

const LEVELS = [25, 50, 80, 100];

function Stepper({ value, onChange, min, max, step = 1, format = (v) => String(v) }) {
    return (
        <View style={styles.stepper}>
            <TouchableOpacity style={styles.stepBtn} onPress={() => onChange(Math.max(min, value - step))}><Text style={styles.stepTxt}>−</Text></TouchableOpacity>
            <Text style={styles.stepVal}>{format(value)}</Text>
            <TouchableOpacity style={styles.stepBtn} onPress={() => onChange(Math.min(max, value + step))}><Text style={styles.stepTxt}>+</Text></TouchableOpacity>
        </View>
    );
}

export default function NotificationSettings() {
    const [settings, setSettings] = useState(null);
    const supported = notificationsSupported();

    useEffect(() => { loadNotifSettings().then(setSettings); }, []);

    const update = useCallback(async (next) => {
        setSettings(next);
        await saveNotifSettings(next);
        evaluateNotifications(await getStoreState());
    }, []);

    if (!supported) {
        return (
            <View style={styles.card}>
                <Text style={styles.title}>🔔 Notificaciones</Text>
                <Text style={styles.hint}>Las notificaciones solo están disponibles en la app móvil (Android / iOS).</Text>
            </View>
        );
    }
    if (!settings) return null;

    const toggleMaster = async (value) => {
        if (value) {
            const ok = await requestPermission();
            if (!ok) {
                const status = await getPermissionStatus();
                Alert.alert('Permiso necesario', 'Activa los permisos de notificaciones para Organizator en los ajustes del sistema.',
                    status === 'denied' ? [{ text: 'Cancelar', style: 'cancel' }, { text: 'Abrir ajustes', onPress: () => Linking.openSettings() }] : undefined);
                return;
            }
        }
        update({ ...settings, enabled: value });
    };
    const patch = (key, p) => update({ ...settings, [key]: { ...settings[key], ...p } });
    const toggleLevel = (l) => {
        const cur = settings.progress.levels;
        const levels = cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l].sort((a, b) => a - b);
        patch('progress', { levels });
    };
    const hh = (h) => `${String(h).padStart(2, '0')}:00`;
    const off = !settings.enabled;

    return (
        <View style={styles.card}>
            <View style={styles.row}>
                <View style={{ flex: 1 }}>
                    <Text style={styles.title}>🔔 Notificaciones</Text>
                    <Text style={styles.hint}>Avisos locales sobre tus metas. Se evalúan al abrir la app y tras cada registro.</Text>
                </View>
                <Switch value={settings.enabled} onValueChange={toggleMaster} />
            </View>

            <View style={[styles.block, off && styles.dim]} pointerEvents={off ? 'none' : 'auto'}>
                <View style={styles.row}>
                    <Text style={styles.label}>Progreso por porcentaje</Text>
                    <Switch value={settings.progress.enabled} onValueChange={(v) => patch('progress', { enabled: v })} />
                </View>
                <View style={styles.chips}>
                    {LEVELS.map((l) => {
                        const active = settings.progress.levels.includes(l);
                        return (
                            <TouchableOpacity key={l} style={[styles.chip, active && styles.chipOn]} onPress={() => toggleLevel(l)}>
                                <Text style={[styles.chipTxt, active && styles.chipTxtOn]}>{l}%</Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                <View style={styles.row}>
                    <Text style={styles.label}>Motivación (te falta poco)</Text>
                    <Switch value={settings.motivation.enabled} onValueChange={(v) => patch('motivation', { enabled: v })} />
                </View>
                <View style={styles.row}>
                    <Text style={styles.sub}>Hora del aviso</Text>
                    <Stepper value={settings.motivation.hour} min={6} max={23} format={hh} onChange={(hour) => patch('motivation', { hour })} />
                </View>
                <View style={styles.row}>
                    <Text style={styles.sub}>Avisar si falta ≤</Text>
                    <Stepper value={settings.motivation.minRemainingPct} min={5} max={40} step={5} format={(v) => `${v}%`} onChange={(minRemainingPct) => patch('motivation', { minRemainingPct })} />
                </View>

                <View style={styles.row}>
                    <Text style={styles.label}>Avisos preventivos</Text>
                    <Switch value={settings.warning.enabled} onValueChange={(v) => patch('warning', { enabled: v })} />
                </View>
                <View style={styles.row}>
                    <Text style={styles.sub}>Hora del aviso</Text>
                    <Stepper value={settings.warning.hour} min={6} max={23} format={hh} onChange={(hour) => patch('warning', { hour })} />
                </View>
                <View style={styles.row}>
                    <Text style={styles.sub}>Desviación tolerada</Text>
                    <Stepper value={settings.warning.margin} min={5} max={50} step={5} format={(v) => `${v}%`} onChange={(margin) => patch('warning', { margin })} />
                </View>

                <TouchableOpacity style={styles.testBtn} onPress={sendTestNotification}>
                    <Text style={styles.testTxt}>Enviar notificación de prueba</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    card: { backgroundColor: '#0F0F12', borderRadius: 18, borderWidth: 1, borderColor: '#1E1E24', padding: 16, marginTop: 18 },
    row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 10, gap: 10 },
    block: { marginTop: 6 },
    dim: { opacity: 0.4 },
    title: { color: '#FAFAFA', fontSize: 17, fontWeight: '700' },
    hint: { color: '#A1A1AA', fontSize: 12.5, lineHeight: 18, marginTop: 4 },
    label: { color: '#FAFAFA', fontSize: 14, fontWeight: '600', flex: 1 },
    sub: { color: '#A1A1AA', fontSize: 13, flex: 1 },
    chips: { flexDirection: 'row', gap: 8, marginTop: 8, flexWrap: 'wrap' },
    chip: { paddingVertical: 6, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: '#27272A' },
    chipOn: { backgroundColor: 'rgba(52,211,153,0.15)', borderColor: '#34D399' },
    chipTxt: { color: '#A1A1AA', fontWeight: '600' },
    chipTxtOn: { color: '#34D399' },
    stepper: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    stepBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#18181B', alignItems: 'center', justifyContent: 'center' },
    stepTxt: { color: '#FAFAFA', fontSize: 18, fontWeight: '700' },
    stepVal: { color: '#FAFAFA', minWidth: 52, textAlign: 'center', fontWeight: '600' },
    testBtn: { marginTop: 16, paddingVertical: 11, borderRadius: 12, borderWidth: 1, borderColor: '#27272A', alignItems: 'center' },
    testTxt: { color: '#E4E4E7', fontWeight: '600', fontSize: 13 },
});
