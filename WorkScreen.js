import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Alert,
    ActivityIndicator,
    Modal,
} from 'react-native';
import { TextInput } from './DecimalTextInput';
import {
    getStoreState,
    subscribeStore,
    addWorkSession,
    deleteWorkSession,
    updateProfileAndGoals,
    hasWorkSessionEnded,
    getCompletedScheduledWork,
    saveWorkdayException,
} from './dataStore';
import DateTimePickerField from './DateTimePickerField';
import WeeklyScheduleEditor, { getWeeklySchedule, isWeeklyScheduleValid, WEEKDAYS } from './WeeklyScheduleEditor';
import { confirmDestructiveAction } from './confirmAction';
import { THEME } from './theme';

function parseHHMMToMinutes(hhmm) {
    if (!hhmm || !String(hhmm).includes(':')) return null;
    const parts = String(hhmm).trim().split(':');
    const h = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10);
    if (isNaN(h) || isNaN(m) || h < 0 || h > 23 || m < 0 || m > 59) return null;
    return h * 60 + m;
}

function calcSpanMinutes(startStr, endStr) {
    const s = parseHHMMToMinutes(startStr);
    const e = parseHHMMToMinutes(endStr);
    if (s === null || e === null) return 0;
    if (e >= s) return e - s;
    return 1440 - s + e;
}

function getLocalDateString(date = new Date()) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

const WORKDAY_EXCEPTION_TYPES = ['Festivo', 'Vacaciones', 'Ausencia', 'Otro'];

const LIVE_TIMER_KEY = 'organizator_live_work_timer';

// Segundos trabajados y de descanso a partir de marcas de tiempo: el reloj sigue corriendo aunque se salga de la pantalla o de la app.
const computeLiveSeconds = (t, now = Date.now()) => {
    const currentBreak = t.breakStartMs ? now - t.breakStartMs : 0;
    const breakMs = (t.breakMs || 0) + currentBreak;
    return {
        worked: Math.max(0, Math.floor((now - t.startMs - breakMs) / 1000)),
        pause: Math.max(0, Math.floor(breakMs / 1000)),
    };
};

export default function WorkScreen({ onNavigate }) {
    const todayDefault = getLocalDateString();

    const [isTimerRunning, setIsTimerRunning] = useState(false);
    const [isOnBreak, setIsOnBreak] = useState(false);
    const [secondsElapsed, setSecondsElapsed] = useState(0);
    const [breakSeconds, setBreakSeconds] = useState(0);
    const [sessionStartTime, setSessionStartTime] = useState(null);
    const [hourlyRate, setHourlyRate] = useState('45');
    const [liveNote, setLiveNote] = useState('');

    const [sessions, setSessions] = useState([]);
    const [workProfile, setWorkProfile] = useState({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Modal completo de jornada
    const [manualModalVisible, setManualModalVisible] = useState(false);
    const [fixedScheduleModalVisible, setFixedScheduleModalVisible] = useState(false);
    const [weeklySchedule, setWeeklySchedule] = useState({});
    const [workdayExceptions, setWorkdayExceptions] = useState([]);
    const [exceptionDate, setExceptionDate] = useState(getLocalDateString());
    const [exceptionType, setExceptionType] = useState('Festivo');
    const [editingExceptionDate, setEditingExceptionDate] = useState(null);
    const [scheduleSaving, setScheduleSaving] = useState(false);
    const [manualDate, setManualDate] = useState(todayDefault);
    const [isSplitShift, setIsSplitShift] = useState(false);
    const [t1Start, setT1Start] = useState('');
    const [t1End, setT1End] = useState('');
    const [t2Start, setT2Start] = useState('');
    const [t2End, setT2End] = useState('');
    const [breakMinutesInput, setBreakMinutesInput] = useState('15');
    const [manualRate, setManualRate] = useState('45');
    const [extraHoursInput, setExtraHoursInput] = useState('0');
    const [extraRateInput, setExtraRateInput] = useState('60');
    const [manualNote, setManualNote] = useState('');

    const timerRef = useRef(null);
    const liveRef = useRef(null); // { startMs, breakMs, breakStartMs, rate, note }

    const persistLive = (value) => {
        liveRef.current = value;
        if (value) AsyncStorage.setItem(LIVE_TIMER_KEY, JSON.stringify(value)).catch(() => {});
        else AsyncStorage.removeItem(LIVE_TIMER_KEY).catch(() => {});
    };

    const syncLive = () => {
        const t = liveRef.current;
        if (!t) return;
        const { worked, pause } = computeLiveSeconds(t);
        setSecondsElapsed(worked);
        setBreakSeconds(pause);
    };

    // Restaura una jornada que seguía activa al volver a la pantalla o abrir la app.
    useEffect(() => {
        AsyncStorage.getItem(LIVE_TIMER_KEY).then((raw) => {
            if (!raw) return;
            try {
                const t = JSON.parse(raw);
                if (!t?.startMs) return;
                liveRef.current = t;
                setSessionStartTime(new Date(t.startMs));
                setHourlyRate(String(t.rate ?? '45'));
                setLiveNote(t.note || '');
                setIsOnBreak(!!t.breakStartMs);
                setIsTimerRunning(true);
                syncLive();
            } catch (e) { /* estado corrupto: se ignora */ }
        });
    }, []);

    const applyWeeklyScheduleToDate = (dateStr, schedule = weeklySchedule) => {
        const selectedDate = new Date(`${dateStr}T12:00:00`);
        const dayKey = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][selectedDate.getDay()];
        const isDayOff = (workProfile.dias_no_laborables || []).some((item) => (typeof item === 'string' ? item : item?.fecha) === dateStr);
        const ranges = !isDayOff && Array.isArray(schedule?.[dayKey]) ? schedule[dayKey] : [];
        setT1Start(ranges[0]?.inicio || '');
        setT1End(ranges[0]?.fin || '');
        setIsSplitShift(ranges.length > 1);
        setT2Start(ranges[1]?.inicio || '');
        setT2End(ranges[1]?.fin || '');
    };

    const selectManualDate = (dateStr) => {
        setManualDate(dateStr);
        applyWeeklyScheduleToDate(dateStr);
    };

    const cancelWeeklyScheduleEdit = async () => {
        const state = await getStoreState();
        setWeeklySchedule(getWeeklySchedule(state?.profile || {}));
        setWorkdayExceptions((state?.profile?.dias_no_laborables || []).map((item) => typeof item === 'string' ? { fecha: item, tipo: 'Festivo' } : item));
        setFixedScheduleModalVisible(false);
    };

    const useWeekdayScheduleExample = () => {
        const schedule = {
            lunes: [{ inicio: '08:00', fin: '15:00' }],
            martes: [{ inicio: '08:00', fin: '15:00' }, { inicio: '16:00', fin: '18:00' }],
            miercoles: [{ inicio: '08:00', fin: '15:00' }],
            jueves: [{ inicio: '08:00', fin: '15:00' }, { inicio: '16:00', fin: '19:00' }],
            viernes: [{ inicio: '08:00', fin: '15:00' }],
        };
        setWeeklySchedule(schedule);
    };

    const handleSaveExceptionDraft = () => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(exceptionDate)) {
            Alert.alert('Fecha no válida', 'Selecciona la fecha del festivo, vacaciones o ausencia.');
            return;
        }
        const nextException = { fecha: exceptionDate, tipo: exceptionType };
        setWorkdayExceptions((current) => [
            ...current.filter((item) => item?.fecha !== exceptionDate && item?.fecha !== editingExceptionDate),
            nextException,
        ].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))));
        setEditingExceptionDate(null);
        setExceptionDate(todayDefault);
        setExceptionType('Festivo');
    };

    const editExceptionDraft = (exception) => {
        const date = typeof exception === 'string' ? exception : exception.fecha;
        setEditingExceptionDate(date);
        setExceptionDate(date);
        setExceptionType(typeof exception === 'string' ? 'Festivo' : exception.tipo || 'Otro');
    };

    const markScheduledDayAsAbsent = (date) => {
        confirmDestructiveAction(
            'Quitar jornada automática',
            `Se eliminará el ingreso de ${date} y dejará de aparecer como actividad realizada. Puedes volver a incluirla quitando esta ausencia en el horario fijo.`,
            () => saveWorkdayException({ fecha: date, tipo: 'Ausencia' }),
        );
    };

    const openFixedSchedule = () => {
        setWeeklySchedule(getWeeklySchedule(workProfile));
        setWorkdayExceptions((workProfile.dias_no_laborables || []).map((item) => typeof item === 'string' ? { fecha: item, tipo: 'Festivo' } : item));
        setEditingExceptionDate(null);
        setExceptionDate(getLocalDateString());
        setExceptionType('Festivo');
        setFixedScheduleModalVisible(true);
    };

    const saveWeeklySchedule = async () => {
        if (!isWeeklyScheduleValid(weeklySchedule)) {
            Alert.alert('Revisa el horario', 'Completa al menos un día y asegúrate de que cada hora de fin sea posterior a la de inicio.');
            return;
        }
        const regularRate = Number(String(manualRate).replace(',', '.'));
        const overtimeRate = Number(String(extraRateInput).replace(',', '.')) || regularRate;
        if (!Number.isFinite(regularRate) || regularRate <= 0) {
            Alert.alert('Tarifa requerida', 'Introduce un precio normal por hora mayor que cero.');
            return;
        }
        const activeRanges = Object.values(weeklySchedule).flat();
        const firstRange = activeRanges[0] || {};
        const splitRanges = Object.values(weeklySchedule).find((ranges) => ranges.length > 1) || [];
        try {
            setScheduleSaving(true);
            await updateProfileAndGoals({
                horario_semanal: weeklySchedule,
                dias_no_laborables: workdayExceptions,
                horario_laboral_inicio: firstRange.inicio || '',
                horario_laboral_fin: firstRange.fin || '',
                horario_laboral_confirmado: true,
                jornada_partida: Object.values(weeklySchedule).some((ranges) => ranges.length > 1),
                horario_turno2_inicio: splitRanges[1]?.inicio || '',
                horario_turno2_fin: splitRanges[1]?.fin || '',
                dias_laborables: WEEKDAYS.filter(([day]) => (weeklySchedule[day] || []).length).map(([, label]) => label).join(', '),
                precio_hora: regularRate,
                precio_hora_extra: overtimeRate,
            });
            setManualRate(String(regularRate));
            setExtraRateInput(String(overtimeRate));
            setHourlyRate(String(regularRate));
            setFixedScheduleModalVisible(false);
            Alert.alert('Horario guardado', 'Las horas, tarifas y días sin jornada se aplicarán a los registros automáticos.');
        } catch (error) {
            Alert.alert('No se pudo guardar', error.message);
        } finally {
            setScheduleSaving(false);
        }
    };

    useEffect(() => {
        let mounted = true;
        getStoreState().then((s) => {
            if (mounted) {
                setSessions(s.workSessions || []);
                setWorkProfile(s.profile || {});
                const p = s.profile || {};
                setWorkdayExceptions((p.dias_no_laborables || []).map((item) => typeof item === 'string' ? { fecha: item, tipo: 'Festivo' } : item));
                const loadedSchedule = getWeeklySchedule(p);
                setWeeklySchedule(loadedSchedule);
                if (Number(p.precio_hora) > 0) {
                    setHourlyRate(String(p.precio_hora));
                    setManualRate(String(p.precio_hora));
                }
                if (Number(p.precio_hora_extra) > 0) {
                    setExtraRateInput(String(p.precio_hora_extra));
                }
                const weekDayKey = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][new Date().getDay()];
                const todaySchedule = loadedSchedule[weekDayKey] || [];
                if (todaySchedule[0]?.inicio) setT1Start(todaySchedule[0].inicio);
                else if (p.horario_laboral_inicio) setT1Start(p.horario_laboral_inicio);
                if (todaySchedule[0]?.fin) setT1End(todaySchedule[0].fin);
                else if (p.horario_laboral_fin && !p.jornada_partida) setT1End(p.horario_laboral_fin);
                if (todaySchedule[1]) {
                    setIsSplitShift(true);
                    setT2Start(todaySchedule[1].inicio || '');
                    setT2End(todaySchedule[1].fin || '');
                } else if (typeof p.jornada_partida === 'boolean') setIsSplitShift(p.jornada_partida);
                setLoading(false);
            }
        });
        const unsub = subscribeStore((s) => {
            if (mounted) {
                setSessions([...(s.workSessions || [])]);
                setWorkProfile(s.profile || {});
            }
        });
        return () => {
            mounted = false;
            unsub();
        };
    }, []);

    useEffect(() => {
        if (isTimerRunning) {
            timerRef.current = setInterval(syncLive, 1000);
        } else if (timerRef.current) {
            clearInterval(timerRef.current);
        }
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [isTimerRunning, isOnBreak]);

    const formatTime = (totalSeconds) => {
        const hrs = Math.floor(totalSeconds / 3600);
        const mins = Math.floor((totalSeconds % 3600) / 60);
        const secs = totalSeconds % 60;
        return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    };

    const liveEarnings = useMemo(() => {
        const numRate = parseFloat(hourlyRate) || 0;
        return ((secondsElapsed / 3600) * numRate).toFixed(2);
    }, [secondsElapsed, hourlyRate]);

    // Cálculo en vivo del formulario manual
    const manualPreview = useMemo(() => {
        const m1 = calcSpanMinutes(t1Start, t1End);
        const m2 = isSplitShift ? calcSpanMinutes(t2Start, t2End) : 0;
        const breakM = Math.max(0, parseInt(breakMinutesInput, 10) || 0);
        const netMinutes = Math.max(0, m1 + m2 - breakM);
        const netHours = netMinutes / 60;

        const rate = Math.max(0, parseFloat(manualRate) || 0);
        const extraHrs = Math.max(0, parseFloat(extraHoursInput) || 0);
        const extraRate = Math.max(0, parseFloat(extraRateInput) || rate);

        const ordinaryHrs = Math.max(0, netHours - Math.min(netHours, extraHrs));
        const totalPay = ordinaryHrs * rate + extraHrs * extraRate;

        return {
            netHours: Number(netHours.toFixed(2)),
            ordinaryHours: Number(ordinaryHrs.toFixed(2)),
            extraHours: Number(extraHrs.toFixed(2)),
            breakMinutes: breakM,
            totalPay: Number(totalPay.toFixed(2)),
            valid: m1 > 0 && (!isSplitShift || m2 > 0),
        };
    }, [t1Start, t1End, t2Start, t2End, isSplitShift, breakMinutesInput, manualRate, extraHoursInput, extraRateInput]);

    const handleStartTimer = () => {
        const rate = parseFloat(hourlyRate);
        if (isNaN(rate) || rate <= 0) {
            Alert.alert('Tarifa requerida', 'Introduce una tarifa por hora válida antes de empezar.');
            return;
        }
        const now = new Date();
        persistLive({ startMs: now.getTime(), breakMs: 0, breakStartMs: null, rate, note: liveNote });
        setSessionStartTime(now);
        setIsOnBreak(false);
        setBreakSeconds(0);
        setSecondsElapsed(0);
        setIsTimerRunning(true);
    };

    const handleToggleBreak = () => {
        const t = liveRef.current;
        if (!t) return;
        const now = Date.now();
        persistLive(t.breakStartMs
            ? { ...t, breakMs: (t.breakMs || 0) + (now - t.breakStartMs), breakStartMs: null }
            : { ...t, breakStartMs: now });
        setIsOnBreak((prev) => !prev);
        syncLive();
    };

    const resetLiveTimer = () => {
        persistLive(null);
        setIsTimerRunning(false);
        setIsOnBreak(false);
        setSecondsElapsed(0);
        setBreakSeconds(0);
        setSessionStartTime(null);
        setLiveNote('');
    };

    const saveLiveSession = async (startTime, endTime, rate, totalGenerated, workedSeconds = secondsElapsed) => {
        try {
            setSaving(true);
            const workedHrs = Number((workedSeconds / 3600).toFixed(2));
            const breakMins = Math.round(breakSeconds / 60);
            const tStartStr = `${String(startTime.getHours()).padStart(2, '0')}:${String(startTime.getMinutes()).padStart(2, '0')}`;
            const tEndStr = `${String(endTime.getHours()).padStart(2, '0')}:${String(endTime.getMinutes()).padStart(2, '0')}`;
            const localDate = `${startTime.getFullYear()}-${String(startTime.getMonth() + 1).padStart(2, '0')}-${String(startTime.getDate()).padStart(2, '0')}`;

            await updateProfileAndGoals({ precio_hora: rate });
            await addWorkSession({
                fecha: localDate,
                hora_inicio: startTime.toISOString(),
                hora_fin: endTime.toISOString(),
                jornada_partida: false,
                turno1_inicio: tStartStr,
                turno1_fin: tEndStr,
                turno2_inicio: '',
                turno2_fin: '',
                descanso_minutos: breakMins,
                horas_ordinarias: workedHrs,
                horas_extra: 0,
                precio_hora: rate,
                precio_hora_extra: rate,
                ingreso_generado: totalGenerated,
                nota: liveNote.trim(),
            });

            Alert.alert(
                'Jornada guardada',
                `Has generado +${totalGenerated.toLocaleString('es-ES')} € (${workedHrs}h trabajadas, ${breakMins} min de descanso).`
            );
            resetLiveTimer();
        } catch (error) {
            Alert.alert('Error al guardar', error.message);
        } finally {
            setSaving(false);
        }
    };

    const handleStopTimer = async () => {
        if (!sessionStartTime) return;
        const endTime = new Date();
        let worked = secondsElapsed;
        if (liveRef.current) {
            const live = computeLiveSeconds(liveRef.current, endTime.getTime());
            worked = live.worked;
            setSecondsElapsed(live.worked);
            setBreakSeconds(live.pause);
        }
        const durationHours = worked / 3600;
        const rate = parseFloat(hourlyRate) || 0;
        const totalGenerated = Number((durationHours * rate).toFixed(2));

        if (worked < 60) {
            Alert.alert(
                'Sesión muy corta',
                'La sesión activa duró menos de un minuto. ¿Quieres descartarla o guardarla?',
                [
                    { text: 'Descartar', style: 'destructive', onPress: resetLiveTimer },
                    { text: 'Guardar', onPress: () => saveLiveSession(sessionStartTime, endTime, rate, totalGenerated, worked) },
                ]
            );
            return;
        }

        await saveLiveSession(sessionStartTime, endTime, rate, totalGenerated, worked);
    };

    const handleSaveManualSession = async () => {
        if (!manualPreview.valid) {
            Alert.alert('Horarios inválidos', 'Revisa el formato HH:MM en inicio y fin de cada turno (ej. 09:00 y 14:00).');
            return;
        }
        const rate = parseFloat(manualRate);
        if (isNaN(rate) || rate <= 0) {
            Alert.alert('Tarifa requerida', 'Introduce una tarifa normal válida.');
            return;
        }

        try {
            setSaving(true);
            const dateStr = manualDate.trim() || todayDefault;
            const endTimeStr = isSplitShift ? t2End.trim() : t1End.trim();
            const overtimeRate = parseFloat(extraRateInput) || rate;
            await updateProfileAndGoals({ precio_hora: rate, precio_hora_extra: overtimeRate });
            await addWorkSession({
                fecha: dateStr,
                hora_inicio: `${dateStr}T${t1Start.trim()}:00`,
                hora_fin: `${dateStr}T${endTimeStr}:00`,
                jornada_partida: isSplitShift,
                turno1_inicio: t1Start.trim(),
                turno1_fin: t1End.trim(),
                turno2_inicio: isSplitShift ? t2Start.trim() : '',
                turno2_fin: isSplitShift ? t2End.trim() : '',
                descanso_minutos: manualPreview.breakMinutes,
                horas_ordinarias: manualPreview.ordinaryHours,
                horas_extra: manualPreview.extraHours,
                precio_hora: rate,
                precio_hora_extra: overtimeRate,
                ingreso_generado: manualPreview.totalPay,
                nota: manualNote.trim(),
            });

            setManualModalVisible(false);
            setHourlyRate(String(rate));
            setManualNote('');
            setExtraHoursInput('0');
            Alert.alert(
                'Jornada registrada',
                `+${manualPreview.totalPay.toLocaleString('es-ES')} € (${manualPreview.ordinaryHours}h ord. + ${manualPreview.extraHours}h extra).`
            );
        } catch (error) {
            Alert.alert('Error al guardar', error.message);
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = (id) => {
        const session = sessions.find((s) => s.id === id);
        const date = session ? String(session.fecha || session.hora_inicio || '').slice(0, 10) : '';
        // Si ese día tiene horario fijo, al borrar el registro reaparecería como jornada automática.
        const wouldReappear = !!date && getCompletedScheduledWork(
            { profile: workProfile, workSessions: sessions.filter((s) => s.id !== id) }, date, date,
        ).length > 0;
        confirmDestructiveAction(
            'Eliminar registro',
            wouldReappear
                ? `¿Quieres borrar esta jornada? Como ${date} tiene horario fijo, también se marcará como día sin jornada para que no reaparezca.`
                : '¿Quieres borrar esta jornada?',
            async () => {
                await deleteWorkSession(id);
                if (wouldReappear) await saveWorkdayException({ fecha: date, tipo: 'Ausencia' });
            },
        );
    };

    const todayStr = getLocalDateString();
    const yesterdayDate = new Date();
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterdayStr = getLocalDateString(yesterdayDate);

    const historyStart = new Date();
    historyStart.setDate(historyStart.getDate() - 30);
    const historyStartStr = getLocalDateString(historyStart);
    const scheduledRows = getCompletedScheduledWork({ profile: workProfile, workSessions: sessions }, historyStartStr, todayStr)
        .map((day) => {
            const dayKey = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][new Date(`${day.fecha}T12:00:00`).getDay()];
            const ranges = workProfile.horario_semanal?.[dayKey] || [];
            return {
                id: `scheduled-${day.fecha}`,
                fecha: day.fecha,
                turno1_inicio: ranges[0]?.inicio || '',
                turno1_fin: ranges[0]?.fin || '',
                jornada_partida: ranges.length > 1,
                turno2_inicio: ranges[1]?.inicio || '',
                turno2_fin: ranges[1]?.fin || '',
                horas_ordinarias: day.horas,
                horas_extra: 0,
                precio_hora: Number(workProfile.precio_hora) || 0,
                ingreso_generado: day.ingreso,
                horarioAutomatico: true,
            };
        });
    const visibleSessions = [...sessions, ...scheduledRows]
        .sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')))
        .slice(0, 5);
    const todaySessions = sessions.filter((s) => (s.fecha || '').startsWith(todayStr));
    const completedTodaySessions = todaySessions.filter((session) => hasWorkSessionEnded(session));
    const todayScheduled = scheduledRows.filter((session) => session.fecha === todayStr);
    const todayHours = completedTodaySessions.reduce((acc, s) => {
        if (s.horas_ordinarias !== undefined || s.horas_extra !== undefined) {
            return acc + (Number(s.horas_ordinarias) || 0) + (Number(s.horas_extra) || 0);
        }
        const diff = new Date(s.hora_fin) - new Date(s.hora_inicio);
        return acc + Math.max(0, diff / 3600000);
    }, 0) + todayScheduled.reduce((sum, session) => sum + session.horas_ordinarias, 0);
    const todayBreaks = completedTodaySessions.reduce((acc, s) => acc + (Number(s.descanso_minutos) || 0), 0);
    const todayIncome = completedTodaySessions.reduce((acc, s) => acc + (Number(s.ingreso_generado) || 0), 0)
        + todayScheduled.reduce((sum, session) => sum + session.ingreso_generado, 0);

    return (
        <View style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.innerWrap}>
                    {/* Barra superior */}
                    <View style={styles.topNav}>
                        {onNavigate && (
                            <TouchableOpacity
                                style={styles.backBtn}
                                onPress={() => onNavigate('dashboard')}
                            >
                                <Text style={styles.backBtnText}>← Inicio</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity
                            style={styles.manualBtn}
                            onPress={() => {
                                selectManualDate(todayStr);
                                setManualRate(hourlyRate || '45');
                                setManualModalVisible(true);
                            }}
                        >
                            <Text style={styles.manualBtnText}>+ Registrar turno / partida</Text>
                        </TouchableOpacity>
                    </View>

                    <Text style={styles.title}>Jornada</Text>
                    <Text style={styles.subtitle}>
                        Fichaje en vivo con pausas, o registro completo de jornada partida, descansos y horas extra.
                    </Text>
                    <TouchableOpacity style={styles.fixedScheduleButton} onPress={openFixedSchedule}>
                        <Text style={styles.fixedScheduleButtonText}>⚙️ Configurar horario fijo semanal</Text>
                    </TouchableOpacity>

                    {/* Resumen de hoy */}
                    <View style={styles.kpiCard}>
                        <View style={styles.kpiItem}>
                            <Text style={styles.kpiLabel}>Horas hoy</Text>
                            <Text style={[styles.kpiValue, { color: '#38BDF8' }]}>
                                {todayHours.toFixed(1)} h
                            </Text>
                        </View>
                        <View style={styles.kpiDivider} />
                        <View style={styles.kpiItem}>
                            <Text style={styles.kpiLabel}>Descansos</Text>
                            <Text style={styles.kpiValue}>{todayBreaks} min</Text>
                        </View>
                        <View style={styles.kpiDivider} />
                        <View style={styles.kpiItem}>
                            <Text style={styles.kpiLabel}>Generado hoy</Text>
                            <Text style={[styles.kpiValue, { color: '#34D399' }]}>
                                +{todayIncome.toFixed(0)} €
                            </Text>
                        </View>
                    </View>

                    {/* Temporizador con Pausa/Descanso */}
                    <View style={styles.timerCard}>
                        <Text style={[styles.timerStatus, isOnBreak && { color: '#F59E0B' }]}>
                            {!isTimerRunning
                                ? 'Listo para empezar'
                                : isOnBreak
                                    ? `En descanso (${formatTime(breakSeconds)})`
                                    : 'Jornada activa'}
                        </Text>
                        <Text style={[styles.timerDisplay, isOnBreak && { color: '#A1A1AA' }]}>
                            {formatTime(secondsElapsed)}
                        </Text>
                        <Text style={styles.liveEarnings}>+{liveEarnings} € acumulados</Text>
                        {breakSeconds > 0 && (
                            <Text style={styles.breakInfoText}>
                                Descanso acumulado: {Math.floor(breakSeconds / 60)} min {breakSeconds % 60}s
                            </Text>
                        )}

                        {!isTimerRunning && (
                            <View style={styles.rateSection}>
                                <Text style={styles.rateLabel}>Tarifa ordinaria por hora</Text>
                                <View style={styles.rateRow}>
                                    {['35', '45', '60', '80'].map((preset) => (
                                        <TouchableOpacity
                                            key={preset}
                                            style={[
                                                styles.ratePill,
                                                hourlyRate === preset && styles.ratePillActive,
                                            ]}
                                            onPress={() => setHourlyRate(preset)}
                                        >
                                            <Text
                                                style={[
                                                    styles.ratePillText,
                                                    hourlyRate === preset && styles.ratePillTextActive,
                                                ]}
                                            >
                                                {preset} €
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                    <TextInput
                                        style={styles.customRateInput}
                                        keyboardType="decimal-pad"
                                        value={hourlyRate}
                                        onChangeText={setHourlyRate}
                                        placeholder="Otra"
                                        placeholderTextColor="#52525B"
                                    />
                                </View>
                            </View>
                        )}

                        <TextInput
                            style={styles.liveNoteInput}
                            placeholder="Nota o proyecto de la jornada (opcional)"
                            placeholderTextColor="#52525B"
                            value={liveNote}
                            onChangeText={(v) => { setLiveNote(v); if (liveRef.current) persistLive({ ...liveRef.current, note: v }); }}
                        />

                        {!isTimerRunning ? (
                            <TouchableOpacity
                                style={styles.startBtn}
                                activeOpacity={0.8}
                                onPress={handleStartTimer}
                            >
                                <Text style={styles.startBtnText}>Iniciar jornada</Text>
                            </TouchableOpacity>
                        ) : (
                            <View style={styles.timerBtnsRow}>
                                <TouchableOpacity
                                    style={[styles.breakBtn, isOnBreak && styles.breakBtnResume]}
                                    activeOpacity={0.8}
                                    onPress={handleToggleBreak}
                                >
                                    <Text style={styles.breakBtnText}>
                                        {isOnBreak ? 'Reanudar' : 'Pausa / Descanso'}
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.stopBtn, { flex: 1, marginTop: 0 }]}
                                    activeOpacity={0.8}
                                    onPress={handleStopTimer}
                                    disabled={saving}
                                >
                                    {saving ? (
                                        <ActivityIndicator color="#000000" />
                                    ) : (
                                        <Text style={styles.stopBtnText}>Finalizar</Text>
                                    )}
                                </TouchableOpacity>
                            </View>
                        )}
                    </View>

                    {/* Historial detallado */}
                    <Text style={styles.sectionTitle}>Últimas jornadas</Text>
                    {loading ? (
                        <ActivityIndicator color="#38BDF8" />
                    ) : visibleSessions.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyText}>No hay jornadas registradas todavía.</Text>
                        </View>
                    ) : (
                        visibleSessions.map((item) => {
                            const completed = hasWorkSessionEnded(item);
                            const netHrs = (item.horas_ordinarias !== undefined || item.horas_extra !== undefined)
                                ? (Number(item.horas_ordinarias) || 0) + (Number(item.horas_extra) || 0)
                                : Math.max(0, (new Date(item.hora_fin) - new Date(item.hora_inicio)) / 3600000);

                            const horarioStr = item.turno1_inicio && item.turno1_fin
                                ? (item.jornada_partida && item.turno2_inicio && item.turno2_fin
                                    ? `${item.turno1_inicio}–${item.turno1_fin} / ${item.turno2_inicio}–${item.turno2_fin}`
                                    : `${item.turno1_inicio}–${item.turno1_fin}`)
                                : '';

                            return (
                                <View key={item.id} style={styles.sessionCard}>
                                    <View style={{ flex: 1, paddingRight: 10 }}>
                                        <View style={styles.sessionTopRow}>
                                            <Text style={styles.sessionDate}>
                                                {item.fecha} · {netHrs.toFixed(1)} h
                                            </Text>
                                            {item.jornada_partida && (
                                                <View style={styles.splitBadge}>
                                                    <Text style={styles.splitBadgeText}>Partida</Text>
                                                </View>
                                            )}
                                            {Number(item.horas_extra) > 0 && (
                                                <View style={styles.extraBadge}>
                                                    <Text style={styles.extraBadgeText}>
                                                        +{item.horas_extra}h extra
                                                    </Text>
                                                </View>
                                            )}
                                        </View>
                                        <Text style={styles.sessionSub}>
                                            {item.horarioAutomatico ? 'Horario habitual · ' : ''}{horarioStr ? `${horarioStr} · ` : ''}
                                            {item.descanso_minutos ? `Desc. ${item.descanso_minutos}m · ` : ''}
                                            {item.precio_hora} €/h
                                            {Number(item.horas_extra) > 0 && item.precio_hora_extra
                                                ? ` (extra ${item.precio_hora_extra} €/h)`
                                                : ''}
                                        </Text>
                                        {item.nota ? (
                                            <Text style={styles.sessionNote} numberOfLines={2}>
                                                {item.nota}
                                            </Text>
                                        ) : null}
                                    </View>
                                    <View style={styles.sessionRight}>
                                        <Text style={[styles.sessionIncome, !completed && styles.pendingIncome]}>
                                            {completed ? `+${Number(item.ingreso_generado || 0).toFixed(2)} €` : `Pendiente · ${Number(item.ingreso_generado || 0).toFixed(2)} €`}
                                        </Text>
                                        <TouchableOpacity
                                            style={styles.deleteBtn}
                                            onPress={() => item.horarioAutomatico ? markScheduledDayAsAbsent(item.fecha) : handleDelete(item.id)}
                                            accessibilityLabel={item.horarioAutomatico ? 'Marcar ausencia y quitar ingreso automático' : 'Eliminar jornada'}
                                        >
                                            <Text style={styles.deleteText}>✕</Text>
                                        </TouchableOpacity>
                                    </View>
                                </View>
                            );
                        })
                    )}
                </View>
            </ScrollView>

            {/* Modal completo de Jornada Continua / Partida + Descansos + Horas Extra */}
            <Modal
                visible={manualModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => setManualModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <ScrollView showsVerticalScrollIndicator={false}>
                            <Text style={styles.modalTitle}>Registrar jornada completa</Text>
                            <Text style={styles.modalSub}>
                                Incluye horario continuo o partido, descanso y tarifa de hora extra.
                            </Text>

                            {/* Fecha */}
                            <View style={styles.dateRow}>
                                <TouchableOpacity
                                    style={[styles.smallChip, manualDate === todayStr && styles.smallChipActive]}
                                    onPress={() => selectManualDate(todayStr)}
                                >
                                    <Text style={[styles.smallChipText, manualDate === todayStr && styles.smallChipTextActive]}>
                                        Hoy
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.smallChip, manualDate === yesterdayStr && styles.smallChipActive]}
                                    onPress={() => selectManualDate(yesterdayStr)}
                                >
                                    <Text style={[styles.smallChipText, manualDate === yesterdayStr && styles.smallChipTextActive]}>
                                        Ayer
                                    </Text>
                                </TouchableOpacity>
                                <DateTimePickerField style={styles.dateInput} mode="date" value={manualDate} onChange={selectManualDate} />
                            </View>

                            {/* Tipo de jornada */}
                            <Text style={styles.inputLabel}>Tipo de jornada</Text>
                            <View style={styles.toggleRow}>
                                <TouchableOpacity
                                    style={[styles.toggleBtn, !isSplitShift && styles.toggleBtnActive]}
                                    onPress={() => setIsSplitShift(false)}
                                >
                                    <Text style={[styles.toggleText, !isSplitShift && styles.toggleTextActive]}>
                                        Continua
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.toggleBtn, isSplitShift && styles.toggleBtnActive]}
                                    onPress={() => setIsSplitShift(true)}
                                >
                                    <Text style={[styles.toggleText, isSplitShift && styles.toggleTextActive]}>
                                        Jornada partida
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {/* Turno 1 */}
                            <Text style={styles.inputLabel}>
                                {isSplitShift ? 'Turno mañana (Inicio — Fin)' : 'Horario (Inicio — Fin)'}
                            </Text>
                            <View style={styles.twoCol}>
                                <DateTimePickerField style={[styles.modalInput, { flex: 1 }]} mode="time" value={t1Start} onChange={setT1Start} placeholder="Inicio" />
                                <DateTimePickerField style={[styles.modalInput, { flex: 1 }]} mode="time" value={t1End} onChange={setT1End} placeholder="Fin" />
                            </View>

                            {/* Turno 2 si partida */}
                            {isSplitShift && (
                                <>
                                    <Text style={styles.inputLabel}>Turno tarde (Inicio — Fin)</Text>
                                    <View style={styles.twoCol}>
                                        <DateTimePickerField style={[styles.modalInput, { flex: 1 }]} mode="time" value={t2Start} onChange={setT2Start} placeholder="Inicio" />
                                        <DateTimePickerField style={[styles.modalInput, { flex: 1 }]} mode="time" value={t2End} onChange={setT2End} placeholder="Fin" />
                                    </View>
                                </>
                            )}

                            {/* Descanso y tarifa que se aplicará a los ingresos */}
                            <View style={styles.twoCol}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>Descanso (min)</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        keyboardType="decimal-pad"
                                        value={breakMinutesInput}
                                        onChangeText={setBreakMinutesInput}
                                        placeholder="15"
                                        placeholderTextColor="#52525B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>Precio por hora (se suma a ingresos)</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        keyboardType="decimal-pad"
                                        value={manualRate}
                                        onChangeText={setManualRate}
                                        placeholder="45"
                                        placeholderTextColor="#52525B"
                                    />
                                </View>
                            </View>

                            {/* Horas extra y tarifa extra */}
                            <View style={styles.twoCol}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>Horas extra</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        keyboardType="decimal-pad"
                                        value={extraHoursInput}
                                        onChangeText={setExtraHoursInput}
                                        placeholder="0"
                                        placeholderTextColor="#52525B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>Precio hora extra (€)</Text>
                                    <TextInput
                                        style={styles.modalInput}
                                        keyboardType="decimal-pad"
                                        value={extraRateInput}
                                        onChangeText={setExtraRateInput}
                                        placeholder="60"
                                        placeholderTextColor="#52525B"
                                    />
                                </View>
                            </View>

                            <Text style={styles.inputLabel}>Nota / tarea (opcional)</Text>
                            <TextInput
                                style={styles.modalInput}
                                value={manualNote}
                                onChangeText={setManualNote}
                                placeholder="Ej: Cierre de sprint o guardia"
                                placeholderTextColor="#52525B"
                            />

                            {/* Previsualización */}
                            <View style={styles.previewBox}>
                                <Text style={styles.previewTitle}>Resumen calculado</Text>
                                <Text style={styles.previewLine}>
                                    {manualPreview.ordinaryHours}h ord. + {manualPreview.extraHours}h extra · Descanso {manualPreview.breakMinutes}m
                                </Text>
                                <Text style={styles.previewTotal}>+{manualPreview.totalPay.toFixed(2)} €</Text>
                            </View>

                            <View style={styles.modalActions}>
                                <TouchableOpacity
                                    style={styles.modalCancelBtn}
                                    onPress={() => setManualModalVisible(false)}
                                >
                                    <Text style={styles.modalCancelText}>Cancelar</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.modalConfirmBtn}
                                    onPress={handleSaveManualSession}
                                    disabled={saving}
                                >
                                    <Text style={styles.modalConfirmText}>Guardar jornada</Text>
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            <Modal
                visible={fixedScheduleModalVisible}
                transparent
                animationType="slide"
                onRequestClose={() => setFixedScheduleModalVisible(false)}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                            <Text style={styles.modalTitle}>Horario fijo semanal</Text>
                            <Text style={styles.modalSub}>Guárdalo una vez. Al registrar una jornada, se cargarán las horas y tarifas habituales según la fecha.</Text>
                            <TouchableOpacity style={styles.scheduleExampleButton} onPress={useWeekdayScheduleExample}>
                                <Text style={styles.scheduleExampleText}>Usar ejemplo: L–V 08–15, M 16–18, J 16–19</Text>
                            </TouchableOpacity>
                            <WeeklyScheduleEditor value={weeklySchedule} onChange={setWeeklySchedule} inputStyle={styles.modalInput} />
                            <Text style={styles.scheduleRatesTitle}>Días sin jornada</Text>
                            <Text style={styles.exceptionHelp}>Marca festivos, vacaciones o ausencias. Esas fechas no generarán ingresos automáticos ni aparecerán como actividad realizada.</Text>
                            <Text style={styles.inputLabel}>Fecha</Text>
                            <DateTimePickerField
                                mode="date"
                                value={exceptionDate}
                                onChange={setExceptionDate}
                                allowFuture
                                style={styles.modalInput}
                                accessibilityLabel="Fecha del día sin jornada"
                            />
                            <View style={styles.exceptionTypeRow}>
                                {WORKDAY_EXCEPTION_TYPES.map((type) => (
                                    <TouchableOpacity
                                        key={type}
                                        style={[styles.exceptionTypePill, exceptionType === type && styles.exceptionTypePillActive]}
                                        onPress={() => setExceptionType(type)}
                                    >
                                        <Text style={[styles.exceptionTypeText, exceptionType === type && styles.exceptionTypeTextActive]}>{type}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                            <TouchableOpacity style={styles.addExceptionButton} onPress={handleSaveExceptionDraft}>
                                <Text style={styles.addExceptionText}>{editingExceptionDate ? 'Actualizar día sin jornada' : '+ Añadir día sin jornada'}</Text>
                            </TouchableOpacity>
                            {workdayExceptions.length > 0 && workdayExceptions.map((exception) => (
                                <View key={exception.fecha} style={styles.exceptionRow}>
                                    <View style={{ flex: 1 }}>
                                        <Text style={styles.exceptionDate}>{exception.fecha}</Text>
                                        <Text style={styles.exceptionReason}>{exception.tipo || 'Festivo'}{exception.nota ? ` · ${exception.nota}` : ''}</Text>
                                    </View>
                                    <TouchableOpacity style={styles.exceptionAction} onPress={() => editExceptionDraft(exception)}>
                                        <Text style={styles.exceptionActionText}>Editar</Text>
                                    </TouchableOpacity>
                                    <TouchableOpacity
                                        style={styles.exceptionAction}
                                        onPress={() => {
                                            setWorkdayExceptions((current) => current.filter((item) => item.fecha !== exception.fecha));
                                            if (editingExceptionDate === exception.fecha) setEditingExceptionDate(null);
                                        }}
                                    >
                                        <Text style={[styles.exceptionActionText, { color: '#FB7185' }]}>Quitar</Text>
                                    </TouchableOpacity>
                                </View>
                            ))}
                            <Text style={styles.scheduleRatesTitle}>Tarifas habituales</Text>
                            <View style={styles.twoCol}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>Precio normal (€/h)</Text>
                                    <TextInput style={styles.modalInput} keyboardType="decimal-pad" value={manualRate} onChangeText={setManualRate} placeholder="Ej. 15" placeholderTextColor="#52525B" />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.inputLabel}>Precio extra (€/h)</Text>
                                    <TextInput style={styles.modalInput} keyboardType="decimal-pad" value={extraRateInput} onChangeText={setExtraRateInput} placeholder="Igual que normal" placeholderTextColor="#52525B" />
                                </View>
                            </View>
                            <View style={styles.modalActions}>
                                <TouchableOpacity style={styles.modalCancelBtn} onPress={cancelWeeklyScheduleEdit}>
                                    <Text style={styles.modalCancelText}>Cancelar</Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={styles.modalConfirmBtn}
                                    onPress={saveWeeklySchedule}
                                    disabled={scheduleSaving || !isWeeklyScheduleValid(weeklySchedule)}
                                >
                                    {scheduleSaving ? <ActivityIndicator color="#000" /> : <Text style={styles.modalConfirmText}>Guardar horario y días</Text>}
                                </TouchableOpacity>
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.work.bg },
    scrollContent: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 40 },
    innerWrap: { width: '100%', maxWidth: 520, alignSelf: 'center' },
    topNav: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    backBtn: { paddingVertical: 6, paddingRight: 12 },
    backBtnText: { color: '#A1A1AA', fontSize: 14, fontWeight: '600' },
    manualBtn: {
        backgroundColor: THEME.work.card,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: THEME.work.border,
    },
    manualBtnText: { color: '#38BDF8', fontSize: 12, fontWeight: '600' },
    title: { color: THEME.work.accent, fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
    subtitle: { color: '#A1A1AA', fontSize: 13, marginTop: 4, marginBottom: 18, lineHeight: 18 },
    fixedScheduleButton: { backgroundColor: THEME.work.card, borderWidth: 1, borderColor: '#27272E', borderRadius: 12, padding: 12, marginTop: -8, marginBottom: 18 },
    fixedScheduleButtonText: { color: '#38BDF8', fontSize: 13, fontWeight: '700', textAlign: 'center' },
    scheduleExampleButton: { backgroundColor: 'rgba(56, 189, 248, 0.12)', borderWidth: 1, borderColor: 'rgba(56, 189, 248, 0.35)', borderRadius: 10, padding: 10, marginBottom: 12 },
    scheduleExampleText: { color: '#7DD3FC', fontSize: 12, fontWeight: '700', textAlign: 'center' },
    exceptionHelp: { color: '#A1A1AA', fontSize: 12, lineHeight: 17, marginTop: -4, marginBottom: 10 },
    exceptionTypeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 9, marginBottom: 9 },
    exceptionTypePill: { borderWidth: 1, borderColor: '#303038', borderRadius: 9, paddingHorizontal: 9, paddingVertical: 7, backgroundColor: '#18181C' },
    exceptionTypePillActive: { backgroundColor: '#38BDF8', borderColor: '#38BDF8' },
    exceptionTypeText: { color: '#A1A1AA', fontSize: 11, fontWeight: '600' },
    exceptionTypeTextActive: { color: '#000000', fontWeight: '700' },
    addExceptionButton: { alignItems: 'center', backgroundColor: 'rgba(56, 189, 248, 0.12)', borderRadius: 10, padding: 10, marginBottom: 8 },
    addExceptionText: { color: '#7DD3FC', fontSize: 12, fontWeight: '700' },
    exceptionRow: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: '#18181C', borderRadius: 10, padding: 10, marginBottom: 6 },
    exceptionDate: { color: '#FAFAFA', fontSize: 12, fontWeight: '700' },
    exceptionReason: { color: '#71717A', fontSize: 11, marginTop: 2 },
    exceptionAction: { paddingHorizontal: 7, paddingVertical: 6 },
    exceptionActionText: { color: '#38BDF8', fontSize: 11, fontWeight: '700' },
    scheduleRatesTitle: { color: '#FAFAFA', fontSize: 14, fontWeight: '700', marginTop: 10, marginBottom: 10 },
    kpiCard: {
        flexDirection: 'row',
        backgroundColor: THEME.work.card,
        borderRadius: 18,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: THEME.work.border,
        marginBottom: 18,
    },
    kpiItem: { flex: 1, alignItems: 'center' },
    kpiDivider: { width: 1, backgroundColor: '#232329' },
    kpiLabel: { color: '#71717A', fontSize: 11, marginBottom: 3 },
    kpiValue: { color: '#FAFAFA', fontSize: 16, fontWeight: '700' },
    timerCard: {
        backgroundColor: THEME.work.card,
        borderRadius: 22,
        padding: 20,
        borderWidth: 1,
        borderColor: THEME.work.border,
        alignItems: 'center',
        marginBottom: 24,
    },
    timerStatus: { color: '#A1A1AA', fontSize: 13, fontWeight: '600', marginBottom: 8 },
    timerDisplay: { color: '#FAFAFA', fontSize: 44, fontWeight: '700', letterSpacing: 1 },
    liveEarnings: { color: '#34D399', fontSize: 15, fontWeight: '600', marginTop: 6 },
    breakInfoText: { color: '#F59E0B', fontSize: 12, marginTop: 4 },
    rateSection: { width: '100%', marginTop: 18, marginBottom: 4 },
    rateLabel: { color: '#71717A', fontSize: 12, textAlign: 'center', marginBottom: 8 },
    rateRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
    ratePill: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        borderRadius: 10,
        backgroundColor: '#18181C',
        borderWidth: 1,
        borderColor: '#27272E',
    },
    ratePillActive: { backgroundColor: '#38BDF8', borderColor: '#38BDF8' },
    ratePillText: { color: '#A1A1AA', fontSize: 13, fontWeight: '600' },
    ratePillTextActive: { color: '#000000', fontWeight: '700' },
    customRateInput: {
        backgroundColor: '#18181C',
        color: '#FAFAFA',
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 7,
        width: 56,
        textAlign: 'center',
        fontSize: 13,
        fontWeight: '600',
        borderWidth: 1,
        borderColor: '#27272E',
    },
    liveNoteInput: {
        width: '100%',
        backgroundColor: '#18181C',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: '#FAFAFA',
        fontSize: 13,
        borderWidth: 1,
        borderColor: THEME.work.border,
        marginTop: 14,
    },
    startBtn: {
        width: '100%',
        backgroundColor: '#38BDF8',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        marginTop: 14,
    },
    startBtnText: { color: '#000000', fontSize: 15, fontWeight: '700' },
    timerBtnsRow: {
        flexDirection: 'row',
        width: '100%',
        gap: 10,
        marginTop: 14,
    },
    breakBtn: {
        flex: 1,
        backgroundColor: '#18181C',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#F59E0B',
    },
    breakBtnResume: {
        backgroundColor: 'rgba(245, 158, 11, 0.16)',
    },
    breakBtnText: { color: '#F59E0B', fontSize: 14, fontWeight: '700' },
    stopBtn: {
        backgroundColor: '#FB7185',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
    },
    stopBtnText: { color: '#000000', fontSize: 15, fontWeight: '700' },
    sectionTitle: { color: '#FAFAFA', fontSize: 16, fontWeight: '700', marginBottom: 12 },
    sessionCard: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: THEME.work.card,
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: THEME.work.border,
        marginBottom: 10,
    },
    sessionTopRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
    sessionDate: { color: '#F4F4F5', fontSize: 14, fontWeight: '600' },
    splitBadge: {
        backgroundColor: 'rgba(56, 189, 248, 0.14)',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    splitBadgeText: { color: '#38BDF8', fontSize: 10, fontWeight: '700' },
    extraBadge: {
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        paddingHorizontal: 6,
        paddingVertical: 2,
        borderRadius: 6,
    },
    extraBadgeText: { color: '#F59E0B', fontSize: 10, fontWeight: '700' },
    sessionSub: { color: '#71717A', fontSize: 12, marginTop: 3 },
    sessionNote: { color: '#A1A1AA', fontSize: 12, marginTop: 3 },
    sessionRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    sessionIncome: { color: '#34D399', fontSize: 15, fontWeight: '700' },
    pendingIncome: { color: '#F59E0B' },
    deleteBtn: { padding: 4 },
    deleteText: { color: '#52525B', fontSize: 14, fontWeight: '700' },
    emptyCard: {
        backgroundColor: THEME.work.card,
        borderRadius: 16,
        padding: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: THEME.work.border,
    },
    emptyText: { color: '#71717A', fontSize: 13 },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.82)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalCard: {
        backgroundColor: THEME.work.card,
        borderRadius: 20,
        padding: 20,
        width: '100%',
        maxWidth: 420,
        maxHeight: '88%',
        borderWidth: 1,
        borderColor: '#27272E',
    },
    modalTitle: { color: '#FAFAFA', fontSize: 18, fontWeight: '700', marginBottom: 4 },
    modalSub: { color: '#A1A1AA', fontSize: 13, marginBottom: 14 },
    dateRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
    smallChip: {
        paddingHorizontal: 10,
        paddingVertical: 8,
        borderRadius: 10,
        backgroundColor: '#18181C',
        borderWidth: 1,
        borderColor: '#27272E',
    },
    smallChipActive: { backgroundColor: '#38BDF8', borderColor: '#38BDF8' },
    smallChipText: { color: '#A1A1AA', fontSize: 12, fontWeight: '600' },
    smallChipTextActive: { color: '#000000', fontWeight: '700' },
    dateInput: {
        flex: 1,
        backgroundColor: '#18181C',
        borderRadius: 10,
        paddingHorizontal: 10,
        paddingVertical: 7,
        color: '#FAFAFA',
        fontSize: 13,
        borderWidth: 1,
        borderColor: '#27272E',
    },
    toggleRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
    toggleBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        backgroundColor: '#18181C',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#27272E',
    },
    toggleBtnActive: { backgroundColor: '#38BDF8', borderColor: '#38BDF8' },
    toggleText: { color: '#A1A1AA', fontSize: 13, fontWeight: '600' },
    toggleTextActive: { color: '#000000', fontWeight: '700' },
    twoCol: { flexDirection: 'row', gap: 10 },
    inputLabel: { color: '#A1A1AA', fontSize: 12, marginBottom: 6 },
    modalInput: {
        backgroundColor: '#18181C',
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: '#FAFAFA',
        fontSize: 14,
        borderWidth: 1,
        borderColor: '#27272E',
        marginBottom: 12,
    },
    previewBox: {
        backgroundColor: '#18181C',
        borderRadius: 14,
        padding: 12,
        borderWidth: 1,
        borderColor: '#27272E',
        marginBottom: 14,
        alignItems: 'center',
    },
    previewTitle: { color: '#71717A', fontSize: 11, fontWeight: '600' },
    previewLine: { color: '#A1A1AA', fontSize: 12, marginTop: 2 },
    previewTotal: { color: '#34D399', fontSize: 19, fontWeight: '700', marginTop: 4 },
    modalActions: { flexDirection: 'row', gap: 10 },
    modalCancelBtn: {
        flex: 1,
        backgroundColor: '#18181C',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
    },
    modalCancelText: { color: '#A1A1AA', fontSize: 14, fontWeight: '600' },
    modalConfirmBtn: {
        flex: 1,
        backgroundColor: '#38BDF8',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
    },
    modalConfirmText: { color: '#000000', fontSize: 14, fontWeight: '700' },
});
