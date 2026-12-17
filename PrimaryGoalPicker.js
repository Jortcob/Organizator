import React, { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { changePrimaryGoal, calculateNutritionTargets } from './dataStore';

export const PRIMARY_GOALS = [
    { id: 'definicion', label: '🔥 Perder grasa' },
    { id: 'mantenimiento', label: '⚖️ Mantener' },
    { id: 'volumen', label: '💪 Ganar músculo' },
];

/**
 * Selector del objetivo físico principal. Al cambiarlo recalcula kcal y macros
 * (si hay datos suficientes) y guarda en Supabase/estado local.
 */
export default function PrimaryGoalPicker({ profile, onChanged }) {
    const [saving, setSaving] = useState(null);
    const [message, setMessage] = useState('');
    const current = profile?.objetivo_nutricional || '';

    const select = async (id) => {
        if (id === current || saving) return;
        setSaving(id);
        setMessage('');
        try {
            const { profile: p, recalculated } = await changePrimaryGoal(id);
            setMessage(recalculated
                ? `Objetivo actualizado. Nuevas metas: ${p.objetivo_calorico_diario} kcal · P ${p.objetivo_proteina_g} g · C ${p.objetivo_carbohidratos_g} g · G ${p.objetivo_grasas_g} g.`
                : 'Objetivo actualizado. Completa peso, altura, fecha de nacimiento, sexo y actividad en tu perfil para recalcular las calorías automáticamente.');
            onChanged && onChanged(p);
        } catch (e) {
            setMessage(e.message || 'No se pudo guardar el objetivo.');
        } finally {
            setSaving(null);
        }
    };

    return (
        <View>
            <View style={styles.row}>
                {PRIMARY_GOALS.map((g) => {
                    const active = current === g.id;
                    return (
                        <TouchableOpacity
                            key={g.id}
                            style={[styles.pill, active && styles.pillActive]}
                            onPress={() => select(g.id)}
                            activeOpacity={0.8}
                        >
                            {saving === g.id ? (
                                <ActivityIndicator size="small" color={active ? '#000' : '#A1A1AA'} />
                            ) : (
                                <Text style={[styles.pillText, active && styles.pillTextActive]}>{g.label}</Text>
                            )}
                        </TouchableOpacity>
                    );
                })}
            </View>
            {!!message && <Text style={styles.msg}>{message}</Text>}
        </View>
    );
}

const styles = StyleSheet.create({
    row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    pill: {
        flex: 1, minWidth: 96, backgroundColor: '#18181C', borderRadius: 10, paddingVertical: 11,
        alignItems: 'center', borderWidth: 1, borderColor: '#27272E',
    },
    pillActive: { backgroundColor: '#34D399', borderColor: '#34D399' },
    pillText: { color: '#A1A1AA', fontSize: 12.5, fontWeight: '600' },
    pillTextActive: { color: '#000000', fontWeight: '700' },
    msg: { color: '#71717A', fontSize: 11.5, lineHeight: 16, marginTop: 8 },
});
