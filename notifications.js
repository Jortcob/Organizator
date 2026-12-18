// Servicio de notificaciones locales. En web todo es no-op controlado.
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { evaluateGoalsAndAdvice, getBalanceCycleRange, computePeriodMetrics } from './dataStore';

const IS_NATIVE = Platform.OS !== 'web';
const CHANNEL_ID = 'organizator-goals';
const SCHEDULED_IDS = ['org-motivation', 'org-warning'];

export const DEFAULT_NOTIF_SETTINGS = {
    enabled: false,
    progress: { enabled: true, levels: [50, 80, 100] },
    motivation: { enabled: true, hour: 19, minRemainingPct: 25 }, // avisa si falta ≤25 %
    warning: { enabled: true, hour: 20, margin: 20 },             // desviación tolerada (puntos %)
};

let Notifications = null;
function lib() {
    if (!IS_NATIVE) return null;
    if (!Notifications) {
        try {
            Notifications = require('expo-notifications');
            Notifications.setNotificationHandler({
                handleNotification: async () => ({
                    shouldShowBanner: true,
                    shouldShowList: true,
                    shouldPlaySound: false,
                    shouldSetBadge: false,
                }),
            });
        } catch {
            return null;
        }
    }
    return Notifications;
}

let currentUserId = null;
const settingsKey = () => `@organizator_notif_settings_${currentUserId}`;
const firedKey = () => `@organizator_notif_fired_${currentUserId}`;

export const notificationsSupported = () => IS_NATIVE;
export function setNotificationUser(userId) { currentUserId = userId || null; }

export async function loadNotifSettings() {
    if (!currentUserId) return DEFAULT_NOTIF_SETTINGS;
    try {
        const raw = await AsyncStorage.getItem(settingsKey());
        const saved = raw ? JSON.parse(raw) : {};
        return {
            ...DEFAULT_NOTIF_SETTINGS,
            ...saved,
            progress: { ...DEFAULT_NOTIF_SETTINGS.progress, ...saved.progress },
            motivation: { ...DEFAULT_NOTIF_SETTINGS.motivation, ...saved.motivation },
            warning: { ...DEFAULT_NOTIF_SETTINGS.warning, ...saved.warning },
        };
    } catch {
        return DEFAULT_NOTIF_SETTINGS;
    }
}

export async function saveNotifSettings(settings) {
    if (!currentUserId) return;
    await AsyncStorage.setItem(settingsKey(), JSON.stringify(settings));
}

export async function getPermissionStatus() {
    const N = lib();
    if (!N) return 'unsupported';
    const { status } = await N.getPermissionsAsync();
    return status; // 'granted' | 'denied' | 'undetermined'
}

export async function requestPermission() {
    const N = lib();
    if (!N) return false;
    if (Platform.OS === 'android') {
        await N.setNotificationChannelAsync(CHANNEL_ID, {
            name: 'Objetivos y avisos',
            importance: N.AndroidImportance.DEFAULT,
        });
    }
    const current = await N.getPermissionsAsync();
    if (current.status === 'granted') return true;
    if (!current.canAskAgain) return false;
    const res = await N.requestPermissionsAsync();
    return res.status === 'granted';
}

async function readFired() {
    try { return JSON.parse((await AsyncStorage.getItem(firedKey())) || '{}'); } catch { return {}; }
}

async function writeFired(map) {
    // Conserva solo ~60 días para que no crezca sin límite.
    const cutoff = Date.now() - 60 * 86400000;
    const pruned = Object.fromEntries(Object.entries(map).filter(([, t]) => t > cutoff));
    await AsyncStorage.setItem(firedKey(), JSON.stringify(pruned));
}

const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function weekStart(d) {
    const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
}

// Ciclo de cada meta: clave de ciclo + fracción transcurrida (0-1).
function cycleOf(goalId, profile, now) {
    if (goalId === 'goal-calories') {
        const hourFrac = now.getHours() + now.getMinutes() / 60;
        return { key: ymd(now), elapsed: Math.min(1, Math.max(0.05, (hourFrac - 6) / 18)) };
    }
    if (goalId === 'goal-work' || goalId === 'goal-workouts') {
        const start = weekStart(now);
        const dayFrac = (now.getDay() + 6) % 7 + (now.getHours() / 24);
        return { key: ymd(start), elapsed: Math.min(1, Math.max(0.05, dayFrac / 7)) };
    }
    const { startStr, endStr } = getBalanceCycleRange(profile, now);
    const s = new Date(`${startStr}T00:00:00`).getTime();
    const e = new Date(`${endStr}T23:59:59`).getTime();
    return { key: startStr, elapsed: Math.min(1, Math.max(0.05, (now.getTime() - s) / (e - s))) };
}

const fmt = (g) => `${Math.round(g.current * 10) / 10} / ${g.target} ${g.unit}`;

async function present(title, body) {
    const N = lib();
    if (!N) return;
    await N.scheduleNotificationAsync({
        content: { title, body, ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}) },
        trigger: null,
    });
}

async function scheduleToday(id, hour, title, body) {
    const N = lib();
    const when = new Date();
    when.setHours(hour, 0, 0, 0);
    if (when.getTime() <= Date.now()) return;
    await N.scheduleNotificationAsync({
        identifier: id, // mismo id => reemplaza, nunca duplica
        content: { title, body, ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}) },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: when, ...(Platform.OS === 'android' ? { channelId: CHANNEL_ID } : {}) },
    });
}

/** Evalúa el estado y dispara/programa avisos. Llamar tras cada cambio de datos. */
let running = false;
export async function evaluateNotifications(state) {
    const N = lib();
    if (!N || !currentUserId || !state || running) return;
    running = true;
    try {
        const settings = await loadNotifSettings();
        for (const id of SCHEDULED_IDS) await N.cancelScheduledNotificationAsync(id).catch(() => {});
        if (!settings.enabled || (await getPermissionStatus()) !== 'granted') return;

        const now = new Date();
        const profile = state.profile || {};
        const { goals } = evaluateGoalsAndAdvice(state);
        const fired = await readFired();
        let dirty = false;

        // 1) Progreso por porcentaje: solo el nivel más alto alcanzado y una vez por ciclo.
        if (settings.progress.enabled) {
            for (const g of goals) {
                const { key } = cycleOf(g.id, profile, now);
                const levels = [...settings.progress.levels].sort((a, b) => a - b).filter((l) => g.progress >= l);
                if (!levels.length) continue;
                const top = levels[levels.length - 1];
                const pending = levels.filter((l) => !fired[`p:${g.id}:${key}:${l}`]);
                levels.forEach((l) => { if (!fired[`p:${g.id}:${key}:${l}`]) { fired[`p:${g.id}:${key}:${l}`] = Date.now(); dirty = true; } });
                if (pending.includes(top)) {
                    await present(
                        top >= 100 ? `🎉 ${g.title}: ¡objetivo cumplido!` : `${g.title}: ${top}% alcanzado`,
                        `Llevas ${fmt(g)}.`,
                    );
                }
            }
        }

        // 2) Motivación: queda poco para cumplir.
        if (settings.motivation.enabled) {
            const close = goals.filter((g) => !g.completed && g.progress >= 100 - settings.motivation.minRemainingPct && g.progress > 0);
            const g = close.sort((a, b) => b.progress - a.progress)[0];
            if (g) {
                const { key } = cycleOf(g.id, profile, now);
                const dedup = `m:${g.id}:${key}:${ymd(now)}`;
                if (!fired[dedup]) {
                    await scheduleToday('org-motivation', settings.motivation.hour,
                        `¡Casi lo tienes! 💪`,
                        `${g.title}: ${fmt(g)} (${g.progress}%). Un último empujón y lo cierras.`);
                    if (new Date().setHours(settings.motivation.hour, 0, 0, 0) <= Date.now()) { fired[dedup] = Date.now(); dirty = true; }
                }
            }
        }

        // 3) Preventivo: ritmo por debajo del esperado o gasto proyectado alto.
        if (settings.warning.enabled) {
            let message = null;
            const behind = goals
                .filter((g) => !g.completed && g.id !== 'goal-savings')
                .map((g) => ({ g, gap: cycleOf(g.id, profile, now).elapsed * 100 - g.progress }))
                .filter((x) => x.gap > settings.warning.margin)
                .sort((a, b) => b.gap - a.gap)[0];
            if (behind) {
                message = `${behind.g.title}: ${fmt(behind.g)}. Con este ritmo no llegarás al objetivo; reserva tiempo hoy.`;
            } else {
                const sav = goals.find((g) => g.id === 'goal-savings');
                if (sav && !sav.completed) {
                    const { startStr, endStr } = getBalanceCycleRange(profile, now);
                    const eco = computePeriodMetrics(state, 'balance').economy;
                    const { elapsed } = cycleOf('goal-savings', profile, now);
                    const projected = elapsed > 0.15 ? eco.expenses / elapsed : 0;
                    const budget = eco.totalIncome - sav.target;
                    if (projected > 0 && budget > 0 && projected > budget * 1.1) {
                        message = `Al ritmo actual gastarás ~${Math.round(projected)} € este ciclo (${startStr} → ${endStr}) y tu meta de ahorro quedaría en riesgo.`;
                    }
                }
            }
            if (message) {
                const dedup = `w:${ymd(now)}`;
                if (!fired[dedup]) {
                    await scheduleToday('org-warning', settings.warning.hour, '⚠️ Ojo con tu ritmo', message);
                    if (new Date().setHours(settings.warning.hour, 0, 0, 0) <= Date.now()) { fired[dedup] = Date.now(); dirty = true; }
                }
            }
        }
        if (dirty) await writeFired(fired);
    } catch {
        // Las notificaciones nunca deben romper la app.
    } finally {
        running = false;
    }
}

export async function sendTestNotification() {
    await present('Organizator', 'Las notificaciones funcionan correctamente ✅');
}

export async function cancelAllNotifications() {
    const N = lib();
    if (!N) return;
    try { await N.cancelAllScheduledNotificationsAsync(); } catch { /* noop */ }
}

/** Borra ajustes y registro de avisos del usuario (cierre de sesión / borrado de cuenta). */
export async function clearNotificationData(userId) {
    await cancelAllNotifications();
    if (userId) {
        await AsyncStorage.multiRemove([`@organizator_notif_settings_${userId}`, `@organizator_notif_fired_${userId}`]).catch(() => {});
    }
}
