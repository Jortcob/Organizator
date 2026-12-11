import React, { createElement, useState } from 'react';
import { Modal, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';

const pad = (value) => String(value).padStart(2, '0');

function parseValue(value, mode) {
    if (mode === 'time') {
        const [hours = '0', minutes = '0'] = String(value || '').split(':');
        const date = new Date();
        date.setHours(Number(hours) || 0, Number(minutes) || 0, 0, 0);
        return date;
    }
    const raw = String(value || '');
    const iso = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const spanish = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]), 12);
    if (spanish) return new Date(Number(spanish[3]), Number(spanish[2]) - 1, Number(spanish[1]), 12);
    return new Date();
}

function formatValue(date, mode) {
    return mode === 'time'
        ? `${pad(date.getHours())}:${pad(date.getMinutes())}`
        : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatDateForDisplay(value) {
    if (!value) return '';
    const date = parseValue(value, 'date');
    return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('es-ES');
}

export default function DateTimePickerField({ mode = 'date', value = '', onChange, style, placeholder, accessibilityLabel, allowFuture = false }) {
    const [visible, setVisible] = useState(false);
    const [pendingDate, setPendingDate] = useState(() => parseValue(value, mode));
    const openPicker = () => {
        if (Platform.OS === 'web') return;
        const initialDate = parseValue(value, mode);
        if (Platform.OS === 'android') {
            DateTimePickerAndroid.open({
                value: initialDate,
                mode,
                display: 'default',
                is24Hour: true,
                maximumDate: mode === 'date' && !allowFuture ? new Date() : undefined,
                minimumDate: mode === 'date' ? new Date(1900, 0, 1) : undefined,
                onChange: (event, date) => {
                    if (event.type === 'set' && date) onChange(formatValue(date, mode));
                },
            });
            return;
        }
        setPendingDate(initialDate);
        setVisible(true);
    };

    const displayValue = mode === 'time'
        ? (value || '')
        : formatDateForDisplay(value);

    if (Platform.OS === 'web') {
        // react-native-web TextInput intentionally maps its type from
        // keyboardType/inputMode and drops an arbitrary `type="date|time"`.
        // Render a real HTML input so mobile browsers show their native picker.
        const flattenedStyle = StyleSheet.flatten(style) || {};
        return createElement('input', {
            type: mode === 'date' ? 'date' : 'time',
            value: value || '',
            onChange: (event) => onChange(event.target.value),
            placeholder: placeholder || (mode === 'date' ? 'Selecciona una fecha' : 'Selecciona una hora'),
            'aria-label': accessibilityLabel,
            style: {
                ...flattenedStyle,
                boxSizing: 'border-box',
                colorScheme: 'dark',
                fontFamily: 'inherit',
                minWidth: 0,
            },
        });
    }

    return (
        <>
            <TouchableOpacity style={style} onPress={openPicker} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
                <Text style={{ color: displayValue ? '#FAFAFA' : '#71717A', fontSize: 14.5 }}>
                    {displayValue || placeholder || (mode === 'date' ? 'Selecciona una fecha' : 'Selecciona una hora')}
                </Text>
            </TouchableOpacity>
            {Platform.OS === 'ios' && (
                <Modal visible={visible} transparent animationType="slide" onRequestClose={() => setVisible(false)}>
                    <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.65)' }}>
                        <View style={{ backgroundColor: '#111114', paddingBottom: 28, paddingHorizontal: 14, borderTopLeftRadius: 18, borderTopRightRadius: 18 }}>
                            <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 12 }}>
                                <TouchableOpacity onPress={() => setVisible(false)}><Text style={{ color: '#A1A1AA', padding: 8 }}>Cancelar</Text></TouchableOpacity>
                                <TouchableOpacity onPress={() => { onChange(formatValue(pendingDate, mode)); setVisible(false); }}><Text style={{ color: '#38BDF8', fontWeight: '700', padding: 8 }}>Aceptar</Text></TouchableOpacity>
                            </View>
                            <DateTimePicker
                                value={pendingDate}
                                mode={mode}
                                display="spinner"
                                is24Hour
                                maximumDate={mode === 'date' && !allowFuture ? new Date() : undefined}
                                minimumDate={mode === 'date' ? new Date(1900, 0, 1) : undefined}
                                onChange={(_, date) => date && setPendingDate(date)}
                                themeVariant="dark"
                            />
                        </View>
                    </View>
                </Modal>
            )}
        </>
    );
}
