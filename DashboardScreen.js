import React, { useState, useEffect, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    RefreshControl,
    ActivityIndicator,
} from 'react-native';
import ProgressRing from './ProgressRing';
import GoalDetailModal from './GoalDetailModal';
import { fetchWeather } from './weather';
import { generateSmartAdvice } from './advice';
import { THEME } from './theme';
import {
    getStoreState,
    subscribeStore,
    computePeriodMetrics,
    evaluateGoalsAndAdvice,
} from './dataStore';

const PERIODS = [
    { id: 'diario', label: 'Hoy' },
    { id: 'semanal', label: 'Semana' },
    { id: 'mensual', label: 'Mes' },
    { id: 'anual', label: 'Año' },
];

export default function DashboardScreen({ onNavigate }) {
    const [storeState, setStoreState] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const [period, setPeriod] = useState('diario');
    const [weather, setWeather] = useState(null);
    const [selectedGoalId, setSelectedGoalId] = useState(null);

    const weatherPlace = storeState?.profile?.ciudad || storeState?.profile?.provincia;
    useEffect(() => {
        let alive = true;
        fetchWeather(weatherPlace).then((w) => alive && setWeather(w));
        return () => { alive = false; };
    }, [weatherPlace]);

    useEffect(() => {
        let mounted = true;
        // App already syncs Supabase when a session starts. Use the store's
        // hydrated state here so the dashboard does not launch a second full
        // network sync while the first one is still settling on mobile.
        getStoreState().then((s) => {
            if (mounted) {
                setStoreState({ ...s });
            }
        });
        const unsub = subscribeStore((s) => {
            if (mounted) {
                setStoreState({ ...s });
            }
        });
        return () => {
            mounted = false;
            unsub();
        };
    }, []);

    const onRefresh = async () => {
        setRefreshing(true);
        const s = await getStoreState(true);
        setStoreState({ ...s });
        setRefreshing(false);
    };

    const greeting = useMemo(() => {
        const hour = new Date().getHours();
        const base = hour < 13 ? 'Buenos días' : hour < 20 ? 'Buenas tardes' : 'Buenas noches';
        const name = storeState?.profile?.nombre?.trim();
        return name ? `${base}, ${name}` : base;
    }, [storeState?.profile?.nombre]);

    const todayLabel = useMemo(() => {
        try {
            const d = new Date();
            const raw = d.toLocaleDateString('es-ES', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
            });
            return raw.charAt(0).toUpperCase() + raw.slice(1);
        } catch {
            return 'Hoy';
        }
    }, []);

    const todayMetrics = useMemo(() => computePeriodMetrics(storeState, 'diario'), [storeState]);
    const periodMetrics = useMemo(() => computePeriodMetrics(storeState, period), [storeState, period]);
    const { goals, advice, completedCount } = useMemo(
        () => evaluateGoalsAndAdvice(storeState),
        [storeState]
    );

    const smartAdvice = useMemo(() => generateSmartAdvice(storeState), [storeState]);

    // Tendencias frente al objetivo esperado a fecha de hoy
    const trends = useMemo(() => {
        const p = storeState?.profile || {};
        const list = [];
        const w = Number(p.peso_actual) || 0;
        const wPrev = Number(p.peso_anterior) || 0;
        const wGoal = Number(p.peso_objetivo) || 0;
        if (w > 0) {
            let good = null;
            if (wPrev > 0 && wGoal > 0 && w !== wPrev) good = Math.abs(w - wGoal) < Math.abs(wPrev - wGoal);
            list.push({ id: 'peso', label: `${w} kg`, arrow: w > wPrev && wPrev > 0 ? '📈' : w < wPrev ? '📉' : '', good });
        }
        const goal = Number(p.objetivo_ahorro_mensual) || 0;
        if (goal > 0) {
            const cycle = computePeriodMetrics(storeState, 'balance');
            const start = new Date(`${cycle.startStr}T00:00:00`);
            const total = Math.round((new Date(`${cycle.endStr}T00:00:00`) - start) / 86400000) + 1;
            const elapsed = Math.min(total, Math.floor((new Date() - start) / 86400000) + 1);
            const expected = Math.round(goal * elapsed / total);
            const good = cycle.economy.netBalance >= expected;
            list.push({ id: 'ahorro', label: `${cycle.economy.netBalance}/${expected} €`, arrow: good ? '📈' : '📉', good });
        }
        return list;
    }, [storeState]);

    // 6 Módulos en estructura de 2 cuadrados por fila
    const modules = useMemo(() => {
        if (!todayMetrics || !periodMetrics) return [];
        const targetKcal = Number(storeState?.profile?.objetivo_calorico_diario || 0);
        const kcalSubtitle = targetKcal > 0
            ? `${todayMetrics.health.caloriesIn} / ${targetKcal} kcal`
            : `${todayMetrics.health.caloriesIn} kcal hoy`;

        const monthMetrics = computePeriodMetrics(storeState, 'balance');

        return [
            {
                id: 'workout',
                title: 'Entrenamiento',
                icon: '🏋️‍♂️',
                color: '#E11D48',
                subtitle: todayMetrics.training.sessionsCount > 0
                    ? (todayMetrics.training.caloriesBurned == null ? `${todayMetrics.training.sessionsCount} sesión(es) · calorías sin medir` : `${todayMetrics.training.caloriesBurned} kcal hoy`)
                    : 'Registrar sesión',
            },
            {
                id: 'meal',
                title: 'Dieta',
                icon: '🥩',
                color: '#EA580C',
                subtitle: kcalSubtitle,
            },
            {
                id: 'work',
                title: 'Jornada',
                icon: '⏱️',
                color: '#0284C7',
                subtitle: `${todayMetrics.work.hours} h trabajadas hoy`,
            },
            {
                id: 'finance',
                title: 'Economía',
                icon: '💳',
                color: '#059669',
                subtitle: `${monthMetrics.economy.netBalance >= 0 ? '+' : ''}${monthMetrics.economy.netBalance} € este periodo`,
            },
            {
                id: 'calendar',
                title: 'Agenda',
                icon: '📅',
                color: '#7C3AED',
                subtitle: 'Tu día en orden',
            },
            {
                id: 'profile',
                title: 'Configuración',
                icon: '⚙️',
                color: '#52525B',
                subtitle: 'Objetivos y perfil',
            },
        ];
    }, [storeState, todayMetrics, periodMetrics]);

    if (!storeState || !todayMetrics || !periodMetrics) {
        return (
            <View style={styles.loadingWrap}>
                <ActivityIndicator color="#34D399" />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor="#A1A1AA"
                    />
                }
            >
                <View style={styles.innerWrap}>
                    {/* Cabecera cálida y simple */}
                    <View style={styles.header}>
                        <View>
                            <Text style={styles.dateText}>{todayLabel}</Text>
                            <Text style={styles.greetingText}>{greeting}</Text>
                            <View style={styles.contextBar}>
                                {Number(storeState?.profile?.altura_cm) > 0 && (
                                    <Text style={styles.contextChip}>📏 {storeState.profile.altura_cm} cm</Text>
                                )}
                                {weather && <Text style={styles.contextChip}>{weather.icon} {weather.temp}°C · {weather.city}</Text>}
                                {trends.map((t) => (
                                    <Text
                                        key={t.id}
                                        style={[styles.contextChip, t.good === true && { color: '#34D399' }, t.good === false && { color: '#FB7185' }]}
                                    >
                                        {t.id === 'peso' ? '⚖️' : '💰'} {t.label} {t.arrow}
                                    </Text>
                                ))}
                            </View>
                        </View>
                    </View>

                    {/* Recordatorio suave si el usuario saltó el perfil inicial */}
                    {storeState?.profile?.onboarding_skipped && (
                        <TouchableOpacity
                            style={styles.onboardingReminder}
                            activeOpacity={0.8}
                            onPress={() => onNavigate && onNavigate('onboarding')}
                        >
                            <View style={{ flex: 1 }}>
                                <Text style={styles.onboardingReminderTitle}>
                                    ✨ Completa tu perfil ({storeState.profile.onboarding_step || 1}/4)
                                </Text>
                                <Text style={styles.onboardingReminderSub}>
                                    Completa tus datos de economía, dieta o entreno cuando quieras para personalizar tu experiencia.
                                </Text>
                            </View>
                            <Text style={styles.onboardingReminderArrow}>›</Text>
                        </TouchableOpacity>
                    )}

                    {/* ANILLOS DE OBJETIVOS (solo si hay objetivos configurados) */}
                    {goals.length > 0 ? (
                        <View style={styles.section}>
                            <View style={styles.sectionHeaderRow}>
                                <Text style={styles.sectionTitle}>Tus objetivos</Text>
                                <TouchableOpacity onPress={() => onNavigate && onNavigate('profile')}>
                                    <Text style={styles.sectionAction}>
                                        {completedCount > 0 ? `${completedCount}/${goals.length} completados · Editar` : 'Editar'}
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.ringsGrid}>
                                {goals.map((g) => (
                                    <TouchableOpacity
                                        key={g.id}
                                        style={styles.ringCard}
                                        activeOpacity={0.8}
                                        onPress={() => setSelectedGoalId(g.id)}
                                    >
                                        <ProgressRing
                                            size={64}
                                            strokeWidth={6}
                                            progress={g.progress}
                                            color={g.color}
                                            completed={g.completed}
                                        />
                                        <View style={styles.ringInfo}>
                                            <Text style={styles.ringTitle}>{g.title}</Text>
                                            <Text style={styles.ringValues}>
                                                {g.current} / {g.target} {g.unit}
                                            </Text>
                                            {g.completed && (
                                                <View style={styles.completedPill}>
                                                    <Text style={styles.completedPillText}>Completado</Text>
                                                </View>
                                            )}
                                        </View>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    ) : (
                        <TouchableOpacity
                            style={styles.emptyGoalsBanner}
                            onPress={() => onNavigate && onNavigate('profile')}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.emptyGoalsTitle}>Define tus objetivos</Text>
                            <Text style={styles.emptyGoalsSub}>
                                Configura tus metas diarias o semanales para ver tu progreso aquí.
                            </Text>
                        </TouchableOpacity>
                    )}

                    {/* CUADRÍCULA DE MÓDULOS: 2 CUADRADOS POR FILA */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Tu espacio</Text>
                        <View style={styles.modulesGrid}>
                            {modules.map((mod) => (
                                <TouchableOpacity
                                    key={mod.id}
                                    style={[styles.moduleSquare, { backgroundColor: mod.color }]}
                                    activeOpacity={0.8}
                                    onPress={() => onNavigate && onNavigate(mod.id)}
                                >
                                    <Text style={styles.moduleWatermark}>{mod.icon}</Text>
                                    <View>
                                        <Text style={styles.moduleTitle}>{mod.title}</Text>
                                        <Text style={styles.moduleSubtitle} numberOfLines={1}>
                                            {mod.subtitle}
                                        </Text>
                                    </View>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    {/* RESUMEN POR PERIODO (Hoy / Semana / Mes / Año) */}
                    <View style={styles.section}>
                        <View style={styles.sectionHeaderRow}>
                            <Text style={styles.sectionTitle}>Resumen</Text>
                            <TouchableOpacity onPress={() => onNavigate && onNavigate('analytics')}>
                                <Text style={styles.sectionAction}>Ver historial →</Text>
                            </TouchableOpacity>
                        </View>

                        <View style={styles.periodBar}>
                            {PERIODS.map((p) => {
                                const active = period === p.id;
                                return (
                                    <TouchableOpacity
                                        key={p.id}
                                        style={[styles.periodBtn, active && styles.periodBtnActive]}
                                        onPress={() => setPeriod(p.id)}
                                    >
                                        <Text style={[styles.periodText, active && styles.periodTextActive]}>
                                            {p.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={styles.quickSummaryCard}>
                            <View style={styles.quickSummaryItem}>
                                <Text style={styles.quickLabel}>Balance</Text>
                                <Text
                                    style={[
                                        styles.quickValue,
                                        { color: periodMetrics.economy.netBalance >= 0 ? '#34D399' : '#FB7185' },
                                    ]}
                                >
                                    {periodMetrics.economy.netBalance >= 0 ? '+' : ''}
                                    {periodMetrics.economy.netBalance} €
                                </Text>
                            </View>
                            <View style={styles.quickDivider} />
                            <View style={styles.quickSummaryItem}>
                                <Text style={styles.quickLabel}>Trabajo</Text>
                                <Text style={[styles.quickValue, { color: '#38BDF8' }]}>
                                    {periodMetrics.work.hours} h
                                </Text>
                            </View>
                            <View style={styles.quickDivider} />
                            <View style={styles.quickSummaryItem}>
                                <Text style={styles.quickLabel}>Calorías</Text>
                                <Text style={[styles.quickValue, { color: '#F59E0B' }]}>
                                    {periodMetrics.health.caloriesIn.toLocaleString('es-ES')}
                                </Text>
                            </View>
                        </View>
                    </View>

                    {/* MENSAJES DE AYUDA Y CONSEJOS PERSONALIZADOS */}
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Consejos y seguimiento</Text>
                        <View style={styles.adviceList}>
                            {smartAdvice.map((item) => (
                                <View key={item.id} style={[styles.adviceCard, { borderLeftColor: item.color, borderLeftWidth: 4 }]}>
                                    <View style={styles.adviceHeader}>
                                        <Text style={[styles.adviceBadge, { color: item.color, marginLeft: 0, marginRight: 8 }]}>{item.icon} {item.label}</Text>
                                        <Text style={styles.adviceTitle}>{item.title}</Text>
                                    </View>
                                    <Text style={[styles.adviceMetric, { color: item.color }]}>{item.metric}</Text>
                                    <Text style={styles.adviceMessage}>{item.message}</Text>
                                    {item.action && (
                                        <TouchableOpacity style={[styles.adviceAction, { backgroundColor: item.color }]} onPress={() => onNavigate && onNavigate(item.action.screen)}>
                                            <Text style={styles.adviceActionText}>{item.action.label} →</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            ))}
                            {smartAdvice.length === 0 && <Text style={styles.adviceMessage}>Registra comidas, entrenos o movimientos y te daré consejos personalizados.</Text>}
                        </View>
                    </View>
                </View>
            </ScrollView>
            <GoalDetailModal
                goal={goals.find((g) => g.id === selectedGoalId) || null}
                storeState={storeState}
                onClose={() => setSelectedGoalId(null)}
                onNavigate={onNavigate}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: THEME.dashboard.bg,
    },
    loadingWrap: {
        flex: 1,
        backgroundColor: THEME.dashboard.bg,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingTop: 16,
        paddingBottom: 40,
    },
    innerWrap: {
        width: '100%',
        maxWidth: 520,
        alignSelf: 'center',
    },
    header: {
        marginBottom: 22,
    },
    dateText: {
        color: '#A1A1AA',
        fontSize: 13,
        fontWeight: '500',
        marginBottom: 2,
    },
    greetingText: {
        color: '#FAFAFA',
        fontSize: 28,
        fontWeight: '700',
        letterSpacing: -0.5,
    },
    onboardingReminder: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: 'rgba(56, 189, 248, 0.08)',
        borderWidth: 1,
        borderColor: 'rgba(56, 189, 248, 0.3)',
        borderRadius: 16,
        padding: 14,
        marginBottom: 16,
        gap: 10,
    },
    onboardingReminderTitle: {
        color: '#38BDF8',
        fontSize: 13.5,
        fontWeight: '700',
        marginBottom: 2,
    },
    onboardingReminderSub: {
        color: '#A1A1AA',
        fontSize: 12,
        lineHeight: 16,
    },
    onboardingReminderArrow: {
        color: '#38BDF8',
        fontSize: 22,
        fontWeight: '600',
    },
    section: {
        marginBottom: 24,
    },
    sectionHeaderRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    sectionTitle: {
        color: '#FAFAFA',
        fontSize: 17,
        fontWeight: '700',
        marginBottom: 12,
    },
    sectionAction: {
        color: '#A1A1AA',
        fontSize: 13,
        fontWeight: '500',
        marginBottom: 12,
    },

    // Anillos de objetivos
    ringsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 12,
    },
    ringCard: {
        width: '48%',
        backgroundColor: THEME.dashboard.card,
        borderRadius: 20,
        padding: 14,
        borderWidth: 1,
        borderColor: THEME.dashboard.border,
        alignItems: 'center',
    },
    ringInfo: {
        alignItems: 'center',
        marginTop: 10,
    },
    ringTitle: {
        color: '#F4F4F5',
        fontSize: 13,
        fontWeight: '600',
    },
    ringValues: {
        color: '#A1A1AA',
        fontSize: 12,
        marginTop: 2,
    },
    completedPill: {
        marginTop: 6,
        backgroundColor: 'rgba(52, 211, 153, 0.14)',
        paddingHorizontal: 8,
        paddingVertical: 2,
        borderRadius: 10,
    },
    completedPillText: {
        color: '#34D399',
        fontSize: 11,
        fontWeight: '600',
    },
    emptyGoalsBanner: {
        backgroundColor: THEME.dashboard.card,
        borderRadius: 18,
        padding: 16,
        borderWidth: 1,
        borderColor: THEME.dashboard.border,
        marginBottom: 24,
    },
    emptyGoalsTitle: {
        color: '#FAFAFA',
        fontSize: 15,
        fontWeight: '600',
    },
    emptyGoalsSub: {
        color: '#A1A1AA',
        fontSize: 13,
        marginTop: 4,
    },

    // Grid de 2 cuadrados por fila
    modulesGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 12,
    },
    moduleSquare: {
        width: '48%',
        minHeight: 132,
        borderRadius: 22,
        padding: 16,
        overflow: 'hidden',
        justifyContent: 'flex-end',
    },
    moduleWatermark: {
        position: 'absolute',
        top: -6,
        right: -4,
        fontSize: 64,
        opacity: 0.9,
    },
    contextBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
    contextChip: {
        color: '#D4D4D8',
        fontSize: 12,
        fontWeight: '600',
        backgroundColor: '#18181B',
        borderRadius: 10,
        paddingHorizontal: 9,
        paddingVertical: 4,
        overflow: 'hidden',
    },
    moduleIconCircle: {
        width: 42,
        height: 42,
        borderRadius: 14,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 14,
    },
    moduleIcon: {
        fontSize: 20,
    },
    moduleTitle: {
        color: '#FFFFFF',
        fontSize: 18,
        fontWeight: '800',
    },
    moduleSubtitle: {
        color: 'rgba(255,255,255,0.88)',
        fontSize: 12,
        marginTop: 3,
    },

    // Selector temporal y resumen rápido
    periodBar: {
        flexDirection: 'row',
        backgroundColor: THEME.dashboard.card,
        borderRadius: 12,
        padding: 4,
        borderWidth: 1,
        borderColor: THEME.dashboard.border,
        marginBottom: 10,
    },
    periodBtn: {
        flex: 1,
        paddingVertical: 7,
        alignItems: 'center',
        borderRadius: 9,
    },
    periodBtnActive: {
        backgroundColor: '#27272E',
    },
    periodText: {
        color: '#71717A',
        fontSize: 12,
        fontWeight: '600',
    },
    periodTextActive: {
        color: '#FAFAFA',
        fontWeight: '700',
    },
    quickSummaryCard: {
        flexDirection: 'row',
        backgroundColor: THEME.dashboard.card,
        borderRadius: 18,
        paddingVertical: 14,
        paddingHorizontal: 12,
        borderWidth: 1,
        borderColor: THEME.dashboard.border,
    },
    quickSummaryItem: {
        flex: 1,
        alignItems: 'center',
    },
    quickDivider: {
        width: 1,
        backgroundColor: '#232329',
    },
    quickLabel: {
        color: '#71717A',
        fontSize: 11,
        marginBottom: 4,
    },
    quickValue: {
        fontSize: 16,
        fontWeight: '700',
    },

    // Consejos y seguimiento
    adviceList: {
        gap: 10,
    },
    adviceCard: {
        backgroundColor: THEME.dashboard.card,
        borderRadius: 16,
        padding: 15,
        borderWidth: 1,
        borderColor: THEME.dashboard.border,
    },
    adviceCardCompleted: {
        backgroundColor: 'rgba(52, 211, 153, 0.06)',
        borderColor: 'rgba(52, 211, 153, 0.25)',
    },
    adviceHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    adviceTitle: {
        color: '#FAFAFA',
        fontSize: 14,
        fontWeight: '600',
        flex: 1,
    },
    adviceBadge: {
        color: '#34D399',
        fontSize: 11,
        fontWeight: '600',
        marginLeft: 8,
    },
    adviceMetric: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
    adviceAction: { alignSelf: 'flex-start', borderRadius: 10, paddingVertical: 7, paddingHorizontal: 12, marginTop: 10 },
    adviceActionText: { color: '#0B0B0F', fontWeight: '700', fontSize: 12 },
    adviceMessage: {
        color: '#A1A1AA',
        fontSize: 13,
        lineHeight: 19,
    },
});
