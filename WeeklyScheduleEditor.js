import React from 'react';
import { Text, TouchableOpacity, View } from 'react-native';
import DateTimePickerField from './DateTimePickerField';

export const WEEKDAYS = [
    ['lunes', 'Lunes'],
    ['martes', 'Martes'],
    ['miercoles', 'Miércoles'],
    ['jueves', 'Jueves'],
    ['viernes', 'Viernes'],
    ['sabado', 'Sábado'],
    ['domingo', 'Domingo'],
];

export function getWeeklySchedule(profile = {}) {
    const saved = profile.horario_semanal;
    if (saved && typeof saved === 'object' && Object.values(saved).some((ranges) => Array.isArray(ranges) && ranges.length)) return saved;
    if (!profile.horario_laboral_inicio || !profile.horario_laboral_fin) return {};

    const rawDays = String(profile.dias_laborables || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const compactDays = rawDays.replace(/[\s.]/g, '');
    let activeDays = [];
    if (['l-v', 'lunes-viernes', 'lunesaviernes'].includes(compactDays)) activeDays = WEEKDAYS.slice(0, 5).map(([day]) => day);
    else if (['l-s', 'lunes-sabado', 'lunesasabado'].includes(compactDays)) activeDays = WEEKDAYS.slice(0, 6).map(([day]) => day);
    else if (['l-d', 'lunes-domingo'].includes(compactDays)) activeDays = WEEKDAYS.map(([day]) => day);
    else {
        activeDays = rawDays.split(/[,;/]+/).map((value) => {
            const name = value.trim().replace(/\.$/, '');
            return WEEKDAYS.find(([key, label]) => key === name || label.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') === name)?.[0];
        }).filter(Boolean);
    }
    const ranges = [{ inicio: profile.horario_laboral_inicio, fin: profile.horario_laboral_fin }];
    if (profile.jornada_partida && profile.horario_turno2_inicio && profile.horario_turno2_fin) {
        ranges.push({ inicio: profile.horario_turno2_inicio, fin: profile.horario_turno2_fin });
    }
    return Object.fromEntries(activeDays.map((day) => [day, ranges]));
}

export function isWeeklyScheduleValid(schedule = {}) {
    const activeDays = Object.entries(schedule).filter(([, ranges]) => Array.isArray(ranges) && ranges.length > 0);
    return activeDays.length > 0 && activeDays.every(([, ranges]) => {
        const sorted = ranges.map((range) => ({
            start: range.inicio,
            end: range.fin,
            startMinutes: toMinutes(range.inicio),
            endMinutes: toMinutes(range.fin),
        })).sort((a, b) => a.startMinutes - b.startMinutes);
        return sorted.every((range, index) =>
            range.start && range.end && range.startMinutes < range.endMinutes &&
            (index === 0 || sorted[index - 1].endMinutes <= range.startMinutes)
        );
    });
}

function toMinutes(value) {
    const match = String(value || '').match(/^(\d{2}):(\d{2})$/);
    return match ? Number(match[1]) * 60 + Number(match[2]) : -1;
}

export default function WeeklyScheduleEditor({ value = {}, onChange, inputStyle }) {
    const schedule = value && typeof value === 'object' ? value : {};
    const updateDay = (day, ranges) => onChange({ ...schedule, [day]: ranges });

    return (
        <View>
            <Text style={{ color: '#A1A1AA', fontSize: 12.5, lineHeight: 18, marginBottom: 12 }}>
                Añade uno o varios tramos por día. Por ejemplo, el martes 08:00–15:00 y 16:00–18:00.
            </Text>
            {WEEKDAYS.map(([day, label]) => {
                const ranges = Array.isArray(schedule[day]) ? schedule[day] : [];
                return (
                    <View key={day} style={{ backgroundColor: '#18181C', borderRadius: 12, padding: 12, marginBottom: 9, borderWidth: 1, borderColor: '#27272E' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: ranges.length ? 9 : 0 }}>
                            <Text style={{ color: '#FAFAFA', fontSize: 14, fontWeight: '700' }}>{label}</Text>
                            <TouchableOpacity
                                onPress={() => updateDay(day, [...ranges, { inicio: '', fin: '' }])}
                                style={{ backgroundColor: '#27272E', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 7 }}
                            >
                                <Text style={{ color: '#38BDF8', fontWeight: '700', fontSize: 12 }}>+ Añadir tramo</Text>
                            </TouchableOpacity>
                        </View>
                        {ranges.map((range, index) => (
                            <View key={`${day}-${index}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7 }}>
                                <View style={{ flex: 1 }}>
                                    <DateTimePickerField mode="time" value={range.inicio} onChange={(inicio) => updateDay(day, ranges.map((item, i) => i === index ? { ...item, inicio } : item))} style={inputStyle} placeholder="Desde" accessibilityLabel={`${label}, hora de inicio`} />
                                </View>
                                <Text style={{ color: '#A1A1AA' }}>a</Text>
                                <View style={{ flex: 1 }}>
                                    <DateTimePickerField mode="time" value={range.fin} onChange={(fin) => updateDay(day, ranges.map((item, i) => i === index ? { ...item, fin } : item))} style={inputStyle} placeholder="Hasta" accessibilityLabel={`${label}, hora de fin`} />
                                </View>
                                <TouchableOpacity onPress={() => updateDay(day, ranges.filter((_, i) => i !== index))} accessibilityLabel={`Eliminar tramo del ${label}`}>
                                    <Text style={{ color: '#FB7185', fontSize: 20, paddingHorizontal: 4 }}>×</Text>
                                </TouchableOpacity>
                            </View>
                        ))}
                        {!ranges.length && <Text style={{ color: '#71717A', fontSize: 12 }}>Sin horario laboral</Text>}
                    </View>
                );
            })}
        </View>
    );
}
