import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, Modal, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { TextInput } from './DecimalTextInput';
import ProgressRing from './ProgressRing';
import PrimaryGoalPicker from './PrimaryGoalPicker';
import { computePeriodMetrics, updateProfileAndGoals, calculateNutritionTargets } from './dataStore';

const fmt = (n) => Number(n || 0).toLocaleString('es-ES', { maximumFractionDigits: 1 });
const pctOf = (cur, tgt) => (tgt > 0 ? Math.round((cur / tgt) * 100) : 0);

const GOAL_INFO = {
    'goal-calories': { screen: 'meal', link: 'Ver comidas de hoy', remaining: (n) => `Te faltan ${fmt(n)} kcal`, period: 'diario' },
    'goal-work': { screen: 'work', link: 'Ver mi jornada', remaining: (n) => `Te faltan ${fmt(n)} h`, period: 'semanal' },
    'goal-savings': { screen: 'finance', link: 'Ver movimientos', remaining: (n) => `Te faltan ${fmt(n)} €`, period: 'balance' },
    'goal-workouts': { screen: 'workout', link: 'Ver entrenos', remaining: (n) => `Te faltan ${fmt(n)} ${n === 1 ? 'sesión' : 'sesiones'}`, period: 'semanal' },
};

function MacroRow({ label, color, current, target }) {
    const pct = pctOf(current, target);
    const left = Math.max(0, Math.round(target - current));
    return (
        <View style={styles.macroRow}>
            <ProgressRing size={54} strokeWidth={6} progress={pct} color={color} completed={target > 0 && current >= target} />
            <View style={{ flex: 1, marginLeft: 14 }}>
                <Text style={styles.macroTitle}>{label}</Text>
                {target > 0 ? (
                    <>
                        <Text style={styles.macroValues}>{fmt(current)} / {fmt(target)} g · {pct}%</Text>
                        <Text style={[styles.macroLeft, { color }]}>
                            {left > 0 ? `${pct}% completado — te faltan ${left} g para llegar a tu objetivo` : '¡Objetivo cubierto!'}
                        </Text>
                    </>
                ) : (
                    <Text style={styles.macroValues}>{fmt(current)} g consumidos · sin meta definida</Text>
                )}
            </View>
        </View>
    );
}

function Stat({ label, value, color }) {
    return (
        <View style={styles.stat}>
            <Text style={[styles.statValue, color && { color }]}>{value}</Text>
            <Text style={styles.statLabel}>{label}</Text>
        </View>
    );
}

export default function GoalDetailModal({ goal, storeState, onClose, onNavigate }) {
    const [value, setValue] = useState('');
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState('');

    const profile = storeState?.profile || {};
    const info = goal ? GOAL_INFO[goal.id] : null;
    const baseValue = goal ? Number(profile[goal.profileField]) || 0 : 0;

    useEffect(() => {
        setValue(goal ? String(baseValue) : '');
        setMsg('');
    }, [goal?.id, baseValue]);

    const metrics = useMemo(
        () => (info && storeState ? computePeriodMetrics(storeState, info.period) : null),
        [info, storeState]
    );

    if (!goal || !info || !metrics) return null;

    const left = Math.max(0, Number((goal.target - goal.current).toFixed(1)));
    const pct = Math.max(0, Math.round(goal.progress));

    const save = async () => {
        const n = parseFloat(value);
        if (!(n >= 0)) { setMsg('Introduce un número válido.'); return; }
        setSaving(true);
        setMsg('');
        try {
            await updateProfileAndGoals({ [goal.profileField]: goal.id === 'goal-workouts' ? Math.round(n) : n });
            setMsg(n > 0 ? '✓ Meta guardada' : '✓ Meta eliminada (el anillo se ocultará)');
        } catch (e) {
            setMsg(e.message || 'No se pudo guardar.');
        } finally {
            setSaving(false);
        }
    };

    const h = metrics.health;
    const macroTargets = (() => {
        let p = Number(profile.objetivo_proteina_g) || 0;
        let c = Number(profile.objetivo_carbohidratos_g) || 0;
        let f = Number(profile.objetivo_grasas_g) || 0;
        if (!p && !c && !f) {
            const calc = calculateNutritionTargets(profile);
            p = calc.proteinG || 0; c = calc.carbsG || 0; f = calc.fatsG || 0;
        }
        return { p, c, f };
    })();

    const renderBreakdown = () => {
        switch (goal.id) {
            case 'goal-calories':
                return (
                    <>
                        <Text style={styles.sectionTitle}>Macronutrientes de hoy</Text>
                        <MacroRow label="Proteínas" color="#38BDF8" current={h.protein} target={macroTargets.p} />
                        <MacroRow label="Carbohidratos" color="#34D399" current={h.carbs} target={macroTargets.c} />
                        <MacroRow label="Grasas" color="#FB7185" current={h.fats} target={macroTargets.f} />
                        <Text style={styles.hint}>
                            Meta base {fmt(baseValue)} kcal
                            {goal.target > baseValue ? ` + ${fmt(goal.target - baseValue)} kcal por entrenamiento` : ''} · {h.mealsCount} comida(s) registrada(s).
                        </Text>
                    </>
                );
            case 'goal-work':
                return (
                    <>
                        <Text style={styles.sectionTitle}>Desglose semanal</Text>
                        <View style={styles.statsRow}>
                            <Stat label="Horas netas" value={`${fmt(metrics.work.hours)} h`} color="#38BDF8" />
                            <Stat label="Horas extra" value={`${fmt(metrics.work.overtimeHours)} h`} />
                            <Stat label="Generado" value={`${fmt(metrics.work.income)} €`} color="#34D399" />
                        </View>
                    </>
                );
            case 'goal-savings':
                return (
                    <>
                        <Text style={styles.sectionTitle}>Desglose del ciclo</Text>
                        <View style={styles.statsRow}>
                            <Stat label="Ingresos" value={`${fmt(metrics.economy.totalIncome)} €`} color="#34D399" />
                            <Stat label="Gastos" value={`${fmt(metrics.economy.expenses)} €`} color="#FB7185" />
                            <Stat label="Balance neto" value={`${fmt(metrics.economy.netBalance)} €`} />
                        </View>
                    </>
                );
            default:
                return (
                    <>
                        <Text style={styles.sectionTitle}>Desglose semanal</Text>
                        <View style={styles.statsRow}>
                            <Stat label="Sesiones" value={String(metrics.training.sessionsCount)} color="#FB7185" />
                            <Stat label="Minutos" value={String(metrics.training.totalMinutes)} />
                            <Stat label="Volumen (kg)" value={fmt(metrics.training.totalTonnage)} />
                        </View>
                    </>
                );
        }
    };

    return (
        <Modal visible transparent animationType="slide" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={styles.sheet}>
                    <View style={styles.header}>
                        <Text style={styles.title}>{goal.title}</Text>
                        <TouchableOpacity onPress={onClose} hitSlop={12}>
                            <Text style={styles.close}>✕</Text>
                        </TouchableOpacity>
                    </View>
                    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                        <View style={styles.hero}>
                            <ProgressRing size={110} strokeWidth={10} progress={goal.progress} color={goal.color} completed={goal.completed} />
                            <View style={{ flex: 1, marginLeft: 18 }}>
                                <Text style={styles.heroValue}>{fmt(goal.current)} <Text style={styles.heroTarget}>/ {fmt(goal.target)} {goal.unit}</Text></Text>
                                <Text style={styles.heroPct}>{pct}% de tu meta</Text>
                                <Text style={[styles.heroLeft, { color: goal.completed ? '#34D399' : goal.color }]}>
                                    {goal.completed ? '¡Objetivo completado!' : info.remaining(left)}
                                </Text>
                            </View>
                        </View>

                        {renderBreakdown()}

                        <TouchableOpacity
                            style={styles.linkBtn}
                            onPress={() => { onClose(); onNavigate && onNavigate(info.screen); }}
                            activeOpacity={0.8}
                        >
                            <Text style={styles.linkBtnText}>{info.link} →</Text>
                        </TouchableOpacity>

                        <Text style={styles.sectionTitle}>Editar meta ({goal.unit === 'ses.' ? 'sesiones' : goal.unit}{goal.id === 'goal-calories' ? '/día' : ''})</Text>
                        <View style={styles.editRow}>
                            <TextInput
                                style={styles.input}
                                keyboardType="decimal-pad"
                                value={value}
                                onChangeText={setValue}
                                placeholderTextColor="#52525B"
                            />
                            <TouchableOpacity style={styles.saveBtn} onPress={save} disabled={saving} activeOpacity={0.8}>
                                {saving ? <ActivityIndicator color="#000" /> : <Text style={styles.saveBtnText}>Guardar</Text>}
                            </TouchableOpacity>
                        </View>
                        {!!msg && <Text style={styles.hint}>{msg}</Text>}

                        {goal.id === 'goal-calories' && (
                            <>
                                <Text style={styles.sectionTitle}>Objetivo físico principal</Text>
                                <PrimaryGoalPicker profile={profile} />
                            </>
                        )}
                        <View style={{ height: 24 }} />
                    </ScrollView>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
    sheet: {
        backgroundColor: '#111114', borderTopLeftRadius: 24, borderTopRightRadius: 24,
        padding: 20, maxHeight: '90%', width: '100%', maxWidth: 640, alignSelf: 'center',
        borderWidth: 1, borderColor: '#27272E',
    },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
    title: { color: '#FAFAFA', fontSize: 20, fontWeight: '700' },
    close: { color: '#A1A1AA', fontSize: 20 },
    hero: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
    heroValue: { color: '#FAFAFA', fontSize: 24, fontWeight: '800' },
    heroTarget: { color: '#A1A1AA', fontSize: 14, fontWeight: '500' },
    heroPct: { color: '#A1A1AA', fontSize: 13, marginTop: 2 },
    heroLeft: { fontSize: 15, fontWeight: '700', marginTop: 8 },
    sectionTitle: { color: '#E4E4E7', fontSize: 14, fontWeight: '700', marginTop: 20, marginBottom: 10 },
    macroRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#18181C', borderRadius: 14, padding: 12, marginBottom: 8 },
    macroTitle: { color: '#FAFAFA', fontSize: 14, fontWeight: '700' },
    macroValues: { color: '#A1A1AA', fontSize: 12, marginTop: 2 },
    macroLeft: { fontSize: 12, fontWeight: '600', marginTop: 3 },
    statsRow: { flexDirection: 'row', gap: 8 },
    stat: { flex: 1, backgroundColor: '#18181C', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
    statValue: { color: '#FAFAFA', fontSize: 17, fontWeight: '800' },
    statLabel: { color: '#71717A', fontSize: 11, marginTop: 4 },
    hint: { color: '#71717A', fontSize: 11.5, lineHeight: 16, marginTop: 6 },
    linkBtn: { backgroundColor: '#18181C', borderRadius: 12, paddingVertical: 12, alignItems: 'center', borderWidth: 1, borderColor: '#27272E', marginTop: 16 },
    linkBtnText: { color: '#E4E4E7', fontSize: 13.5, fontWeight: '600' },
    editRow: { flexDirection: 'row', gap: 10 },
    input: { flex: 1, backgroundColor: '#18181C', color: '#FAFAFA', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15, borderWidth: 1, borderColor: '#27272E' },
    saveBtn: { backgroundColor: '#FAFAFA', borderRadius: 12, paddingHorizontal: 20, justifyContent: 'center', alignItems: 'center', minWidth: 96 },
    saveBtnText: { color: '#000', fontSize: 14, fontWeight: '700' },
});
