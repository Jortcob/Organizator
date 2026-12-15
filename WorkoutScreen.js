import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    TextInput,
    Alert,
    ActivityIndicator,
    Modal,
} from 'react-native';
import {
    getStoreState,
    subscribeStore,
    addWorkoutRecord,
    deleteWorkoutRecord,
    addUserExercise,
    deleteUserExercise,
    addWorkoutRoutine,
    deleteWorkoutRoutine,
} from './dataStore';
import { confirmDestructiveAction } from './confirmAction';
import { THEME } from './theme';

const DEFAULT_EXERCISES = [
    { id: 'ex-1', nombre: 'Press de banca plano', grupo_muscular: 'Pecho', descanso_segundos: 120 },
    { id: 'ex-2', nombre: 'Sentadilla con barra', grupo_muscular: 'Pierna', descanso_segundos: 180 },
    { id: 'ex-3', nombre: 'Peso muerto', grupo_muscular: 'Espalda y pierna', descanso_segundos: 180 },
    { id: 'ex-4', nombre: 'Press militar con barra', grupo_muscular: 'Hombro', descanso_segundos: 120 },
    { id: 'ex-5', nombre: 'Remo con barra', grupo_muscular: 'Espalda', descanso_segundos: 90 },
    { id: 'ex-6', nombre: 'Dominadas', grupo_muscular: 'Espalda', descanso_segundos: 120 },
    { id: 'ex-7', nombre: 'Fondos en paralelas', grupo_muscular: 'Pecho y tríceps', descanso_segundos: 90 },
    { id: 'ex-8', nombre: 'Prensa inclinada', grupo_muscular: 'Pierna', descanso_segundos: 120 },
];

export default function WorkoutScreen({ onNavigate }) {
    const [saving, setSaving] = useState(false);

    const [workoutActive, setWorkoutActive] = useState(false);
    const [workoutStartTime, setWorkoutStartTime] = useState(null);
    const [elapsedSeconds, setElapsedSeconds] = useState(0);

    const [restSeconds, setRestSeconds] = useState(0);
    const [restActive, setRestActive] = useState(false);

    const [activeExercises, setActiveExercises] = useState([]);

    const [addExerciseModalVisible, setAddExerciseModalVisible] = useState(false);
    const [workoutHistory, setWorkoutHistory] = useState([]);
    const [selectedSession, setSelectedSession] = useState(null);
    const [userExercises, setUserExercises] = useState([]);
    const [routines, setRoutines] = useState([]);
    const [newExerciseName, setNewExerciseName] = useState('');
    const [newExerciseGroup, setNewExerciseGroup] = useState('');
    const [routineModalVisible, setRoutineModalVisible] = useState(false);
    const [routineName, setRoutineName] = useState('');
    const [routineDays, setRoutineDays] = useState([]);
    const [routineExercises, setRoutineExercises] = useState([]);
    const [routineSelectionMode, setRoutineSelectionMode] = useState(false);

    const workoutTimerRef = useRef(null);
    const restTimerRef = useRef(null);

    useEffect(() => {
        let mounted = true;
        getStoreState().then((s) => {
            if (mounted) {
                setWorkoutHistory(s.workouts || []);
                setUserExercises(s.exercises || []);
                setRoutines(s.routines || []);
            }
        });
        const unsub = subscribeStore((s) => {
            if (mounted) {
                setWorkoutHistory([...(s.workouts || [])]);
                setUserExercises([...(s.exercises || [])]);
                setRoutines([...(s.routines || [])]);
            }
        });
        return () => {
            mounted = false;
            unsub();
        };
    }, []);

    useEffect(() => {
        if (workoutActive) {
            workoutTimerRef.current = setInterval(() => {
                setElapsedSeconds((prev) => prev + 1);
            }, 1000);
        } else if (workoutTimerRef.current) {
            clearInterval(workoutTimerRef.current);
        }
        return () => {
            if (workoutTimerRef.current) clearInterval(workoutTimerRef.current);
        };
    }, [workoutActive]);

    useEffect(() => {
        if (restActive && restSeconds > 0) {
            restTimerRef.current = setInterval(() => {
                setRestSeconds((prev) => {
                    if (prev <= 1) {
                        clearInterval(restTimerRef.current);
                        setRestActive(false);
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
        } else if (restTimerRef.current) {
            clearInterval(restTimerRef.current);
        }
        return () => {
            if (restTimerRef.current) clearInterval(restTimerRef.current);
        };
    }, [restActive, restSeconds]);

    const stats = useMemo(() => {
        let totalTonnage = 0;
        let completedSets = 0;
        let totalSets = 0;

        activeExercises.forEach((ex) => {
            ex.sets.forEach((s) => {
                totalSets++;
                if (s.completado) {
                    completedSets++;
                    const w = parseFloat(s.peso) || 0;
                    const r = parseInt(s.reps, 10) || 0;
                    totalTonnage += w * r;
                }
            });
        });

        const durationMinutes = Math.max(1, Math.floor(elapsedSeconds / 60));
        const calculatedKcal = null;

        return {
            totalTonnage: Math.round(totalTonnage),
            completedSets,
            totalSets,
            durationMinutes,
            calculatedKcal,
        };
    }, [activeExercises, elapsedSeconds, workoutActive]);

    const handleStartWorkout = () => {
        if (activeExercises.length === 0) {
            Alert.alert('Añade ejercicios', 'Selecciona ejercicios de tu sesión antes de iniciarla.');
            return;
        }
        setWorkoutStartTime(new Date());
        setWorkoutActive(true);
        setElapsedSeconds(0);
    };

    const handleToggleSet = (exerciseIndex, setIndex) => {
        setActiveExercises((prev) => {
            const next = [...prev];
            const currentExercise = { ...next[exerciseIndex] };
            const currentSets = [...currentExercise.sets];
            const targetSet = { ...currentSets[setIndex] };

            if (!targetSet.completado && (!Number(targetSet.reps) || Number(targetSet.reps) < 1 || String(targetSet.peso).trim() === '' || !Number.isFinite(Number(targetSet.peso)) || Number(targetSet.peso) < 0)) {
                Alert.alert('Completa los datos de la serie', 'Introduce las repeticiones y el peso usados antes de marcarla como terminada.');
                return prev;
            }

            const willComplete = !targetSet.completado;
            targetSet.completado = willComplete;
            currentSets[setIndex] = targetSet;
            currentExercise.sets = currentSets;
            next[exerciseIndex] = currentExercise;

            if (willComplete) {
                setRestSeconds(currentExercise.descanso_segundos || 90);
                setRestActive(true);
            }

            return next;
        });
    };

    const handleUpdateSet = (exerciseIndex, setIndex, field, value) => {
        setActiveExercises((prev) => {
            const next = [...prev];
            const currentExercise = { ...next[exerciseIndex] };
            const currentSets = [...currentExercise.sets];
            currentSets[setIndex] = { ...currentSets[setIndex], [field]: value };
            currentExercise.sets = currentSets;
            next[exerciseIndex] = currentExercise;
            return next;
        });
    };

    const handleAddSet = (exerciseIndex) => {
        setActiveExercises((prev) => {
            const next = [...prev];
            const currentExercise = { ...next[exerciseIndex] };
            const currentSets = [...currentExercise.sets];
            const lastSet = currentSets[currentSets.length - 1] || { reps: '', peso: '' };

            currentSets.push({
                id: `s-${Date.now()}`,
                serie_numero: currentSets.length + 1,
                reps: lastSet.reps,
                peso: lastSet.peso,
                completado: false,
            });

            currentExercise.sets = currentSets;
            next[exerciseIndex] = currentExercise;
            return next;
        });
    };

    const handleSelectExercise = (ex) => {
        if (routineSelectionMode) {
            setRoutineExercises((prev) => prev.some((item) => item.exerciseId === ex.id || item.nombre.toLowerCase() === ex.nombre.toLowerCase())
                ? prev
                : [...prev, {
                    exerciseId: ex.id,
                    nombre: ex.nombre,
                    grupo_muscular: ex.grupo_muscular || '',
                    descanso_segundos: ex.descanso_segundos || 90,
                    sets: [{ reps: null, peso: null }],
                }]);
            setAddExerciseModalVisible(false);
            setRoutineSelectionMode(false);
            setRoutineModalVisible(true);
            return;
        }
        setActiveExercises((prev) => [
            ...prev,
            {
                exerciseId: ex.id,
                nombre: ex.nombre,
                grupo_muscular: ex.grupo_muscular,
                descanso_segundos: ex.descanso_segundos || 120,
                sets: [{ id: `s-${Date.now()}-1`, serie_numero: 1, reps: '', peso: '', completado: false }],
            },
        ]);
        setAddExerciseModalVisible(false);
    };

    const handleCreateExercise = async () => {
        try {
            const created = await addUserExercise({ nombre: newExerciseName, grupo_muscular: newExerciseGroup });
            handleSelectExercise(created);
            setNewExerciseName('');
            setNewExerciseGroup('');
        } catch (error) {
            Alert.alert('No se pudo guardar', error.message);
        }
    };

    const handleSaveRoutine = async () => {
        try {
            const created = await addWorkoutRoutine({
                nombre: routineName,
                dias: routineDays,
                ejercicios: routineExercises.map((exercise) => ({
                    exerciseId: exercise.exerciseId,
                    nombre: exercise.nombre,
                    grupo_muscular: exercise.grupo_muscular,
                    descanso_segundos: exercise.descanso_segundos,
                    sets: (exercise.sets || []).map((set) => ({ reps: Number(set.reps) || null, peso: Number(set.peso) || null })),
                })),
            });
            setRoutineName('');
            setRoutineDays([]);
            setRoutineExercises([]);
            setRoutineModalVisible(false);
            Alert.alert('Rutina guardada', `${created.nombre} está guardada en tu cuenta.`);
        } catch (error) {
            Alert.alert('No se pudo guardar la rutina', error.message);
        }
    };

    const openRoutineBuilder = (fromCurrentSession = false) => {
        setRoutineName('');
        setRoutineDays([]);
        setRoutineSelectionMode(false);
        setRoutineExercises(fromCurrentSession ? activeExercises.map((exercise) => ({
            exerciseId: exercise.exerciseId,
            nombre: exercise.nombre,
            grupo_muscular: exercise.grupo_muscular || '',
            descanso_segundos: exercise.descanso_segundos || 90,
            sets: exercise.sets.map((set) => ({ reps: set.reps, peso: set.peso })),
        })) : []);
        setRoutineModalVisible(true);
    };

    const openRoutineExercisePicker = () => {
        setRoutineModalVisible(false);
        setRoutineSelectionMode(true);
        setAddExerciseModalVisible(true);
    };

    const handleLoadRoutine = (routine) => {
        setActiveExercises((routine.ejercicios || []).map((exercise, index) => ({
            exerciseId: exercise.exerciseId || `routine-${routine.id}-${index}`,
            nombre: exercise.nombre,
            grupo_muscular: exercise.grupo_muscular || '',
            descanso_segundos: exercise.descanso_segundos || 90,
            sets: (exercise.sets?.length ? exercise.sets : [{ reps: '', peso: '' }]).map((set, setIndex) => ({
                id: `routine-set-${Date.now()}-${index}-${setIndex}`,
                serie_numero: setIndex + 1,
                reps: set.reps ?? '',
                peso: set.peso ?? '',
                completado: false,
            })),
        })));
    };

    const handleDeleteRoutine = (routine) => {
        confirmDestructiveAction('Eliminar rutina', `¿Quieres eliminar la rutina «${routine.nombre}»?`, () => deleteWorkoutRoutine(routine.id));
    };

    const handleDeleteExercise = (exercise) => {
        confirmDestructiveAction('Eliminar ejercicio', `¿Quieres eliminar «${exercise.nombre}» de tus ejercicios? Las sesiones y rutinas guardadas conservan su propio historial.`, () => deleteUserExercise(exercise.id));
    };

    const handleDeleteWorkout = (workout) => {
        confirmDestructiveAction('Eliminar entrenamiento', '¿Quieres borrar este entrenamiento y sus series guardadas?', async () => {
            await deleteWorkoutRecord(workout.id);
            setSelectedSession(null);
        });
    };

    const handleFinishWorkout = async () => {
        if (stats.completedSets === 0) {
            Alert.alert('Sin series marcadas', 'Marca al menos una serie completada antes de guardar.');
            return;
        }

        try {
            setSaving(true);
            const now = new Date();
            const dateStr = now.toISOString().split('T')[0];
            const startTimeStr = workoutStartTime
                ? `${String(workoutStartTime.getHours()).padStart(2, '0')}:${String(workoutStartTime.getMinutes()).padStart(2, '0')}`
                : `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

            const seriesPayload = [];
            const exercisesDetail = [];
            activeExercises.forEach((ex) => {
                const doneSets = ex.sets.filter((s) => s.completado);
                if (doneSets.length > 0) {
                    exercisesDetail.push({
                        nombre: ex.nombre,
                        grupo_muscular: ex.grupo_muscular,
                        series: doneSets.map((s) => ({
                            serie: s.serie_numero,
                            peso: parseFloat(s.peso) || 0,
                            reps: parseInt(s.reps, 10) || 0,
                        })),
                    });
                }
                doneSets.forEach((s) => {
                    seriesPayload.push({
                        ejercicio_id: ex.exerciseId.startsWith('ex-') ? null : ex.exerciseId,
                        serie_numero: s.serie_numero,
                        repeticiones_reales: parseInt(s.reps, 10) || 0,
                        peso_real: parseFloat(s.peso) || 0,
                        completado: true,
                    });
                });
            });

            await addWorkoutRecord(
                {
                    fecha: dateStr,
                    hora_inicio: startTimeStr,
                    duracion_minutos: stats.durationMinutes,
                    gasto_calorico: null,
                    tipo_entrenamiento: 'Fuerza',
                    tonelaje: stats.totalTonnage,
                    series_totales: stats.completedSets,
                },
                seriesPayload,
                exercisesDetail
            );

            Alert.alert(
                'Entrenamiento guardado',
                `Moviste ${stats.totalTonnage.toLocaleString('es-ES')} kg. La app no estima las calorías quemadas.`
            );

            setWorkoutActive(false);
            setElapsedSeconds(0);
            setRestActive(false);
            setRestSeconds(0);
        } catch (error) {
            Alert.alert('Error al guardar', error.message);
        } finally {
            setSaving(false);
        }
    };

    const formatTimer = (secs) => {
        const m = Math.floor(secs / 60);
        const s = secs % 60;
        return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    };

    return (
        <View style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.innerWrap}>
                    {/* Cabecera */}
                    <View style={styles.topNav}>
                        {onNavigate && (
                            <TouchableOpacity
                                style={styles.backBtn}
                                onPress={() => onNavigate('dashboard')}
                            >
                                <Text style={styles.backBtnText}>← Inicio</Text>
                            </TouchableOpacity>
                        )}
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                            <TouchableOpacity style={styles.addExBtn} onPress={() => openRoutineBuilder(false)}>
                                <Text style={styles.addExBtnText}>+ Rutina</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={styles.addExBtn} onPress={() => { setRoutineSelectionMode(false); setAddExerciseModalVisible(true); }}>
                                <Text style={styles.addExBtnText}>+ Ejercicio</Text>
                            </TouchableOpacity>
                        </View>
                    </View>

                    <Text style={styles.title}>Entrenamiento</Text>
                    <Text style={styles.subtitle}>
                        Registra los pesos y repeticiones que realmente hiciste. Las calorías quemadas no se estiman.
                    </Text>

                    {/* KPI */}
                    <View style={styles.kpiCard}>
                        <View style={styles.kpiItem}>
                            <Text style={styles.kpiLabel}>Volumen</Text>
                            <Text style={[styles.kpiValue, { color: '#FB7185' }]}>
                                {stats.totalTonnage} kg
                            </Text>
                        </View>
                        <View style={styles.kpiDivider} />
                        <View style={styles.kpiItem}>
                            <Text style={styles.kpiLabel}>Calorías</Text>
                            <Text style={[styles.kpiValue, { color: '#F59E0B' }]}>
                                —
                            </Text>
                        </View>
                        <View style={styles.kpiDivider} />
                        <View style={styles.kpiItem}>
                            <Text style={styles.kpiLabel}>Tiempo</Text>
                            <Text style={styles.kpiValue}>
                                {workoutActive ? formatTimer(elapsedSeconds) : '00:00'}
                            </Text>
                        </View>
                    </View>

                    {/* Descanso */}
                    {restActive && (
                        <View style={styles.restBanner}>
                            <View>
                                <Text style={styles.restLabel}>Descanso</Text>
                                <Text style={styles.restTime}>{formatTimer(restSeconds)}</Text>
                            </View>
                            <TouchableOpacity
                                style={styles.skipRestBtn}
                                onPress={() => {
                                    setRestActive(false);
                                    setRestSeconds(0);
                                }}
                            >
                                <Text style={styles.skipRestText}>Omitir</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {/* Botón Start/Finish */}
                    {!workoutActive ? (
                        <TouchableOpacity
                            style={styles.startBtn}
                            activeOpacity={0.8}
                            onPress={handleStartWorkout}
                        >
                            <Text style={styles.startBtnText}>Empezar entrenamiento</Text>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity
                            style={styles.finishBtn}
                            activeOpacity={0.8}
                            onPress={handleFinishWorkout}
                            disabled={saving}
                        >
                            {saving ? (
                                <ActivityIndicator color="#000000" />
                            ) : (
                                <Text style={styles.finishBtnText}>Finalizar y guardar sesión</Text>
                            )}
                        </TouchableOpacity>
                    )}

                    {/* Ejercicios */}
                    {activeExercises.map((ex, exIdx) => (
                        <View key={ex.exerciseId + exIdx} style={styles.exerciseCard}>
                            <View style={styles.exerciseHeader}>
                                <View>
                                    <Text style={styles.exerciseMuscle}>{ex.grupo_muscular || 'Grupo no indicado'}</Text>
                                    <Text style={styles.exerciseName}>{ex.nombre}</Text>
                                </View>
                                <Text style={styles.exerciseRest}>{ex.descanso_segundos}s desc.</Text>
                            </View>

                            <View style={styles.tableHeader}>
                                <Text style={[styles.colHeader, { width: 34 }]}>Set</Text>
                                <Text style={[styles.colHeader, { flex: 1, textAlign: 'center' }]}>Peso (kg)</Text>
                                <Text style={[styles.colHeader, { flex: 1, textAlign: 'center' }]}>Reps</Text>
                                <Text style={[styles.colHeader, { width: 42, textAlign: 'right' }]}>Ok</Text>
                            </View>

                            {ex.sets.map((set, setIdx) => (
                                <View
                                    key={set.id}
                                    style={[styles.setRow, set.completado && styles.setRowDone]}
                                >
                                    <Text style={styles.setNum}>{set.serie_numero}</Text>
                                    <View style={styles.setInputWrap}>
                                        <TextInput
                                            style={[styles.setInput, set.completado && styles.setInputDone]}
                                            keyboardType="numeric"
                                            value={String(set.peso)}
                                            onChangeText={(v) => handleUpdateSet(exIdx, setIdx, 'peso', v)}
                                            editable={!set.completado}
                                        />
                                    </View>
                                    <View style={styles.setInputWrap}>
                                        <TextInput
                                            style={[styles.setInput, set.completado && styles.setInputDone]}
                                            keyboardType="numeric"
                                            value={String(set.reps)}
                                            onChangeText={(v) => handleUpdateSet(exIdx, setIdx, 'reps', v)}
                                            editable={!set.completado}
                                        />
                                    </View>
                                    <TouchableOpacity
                                        style={[styles.checkBtn, set.completado && styles.checkBtnDone]}
                                        onPress={() => handleToggleSet(exIdx, setIdx)}
                                    >
                                        <Text style={styles.checkIcon}>{set.completado ? '✓' : ''}</Text>
                                    </TouchableOpacity>
                                </View>
                            ))}

                            <TouchableOpacity
                                style={styles.addSetBtn}
                                onPress={() => handleAddSet(exIdx)}
                            >
                                <Text style={styles.addSetText}>+ Añadir serie</Text>
                            </TouchableOpacity>
                        </View>
                    ))}

                    <View style={styles.sectionHeaderRow}>
                        <Text style={styles.sectionTitle}>Mis rutinas</Text>
                        <TouchableOpacity style={styles.addSetBtn} onPress={() => openRoutineBuilder(false)}>
                            <Text style={styles.addSetText}>+ Crear rutina</Text>
                        </TouchableOpacity>
                        {activeExercises.length > 0 && <TouchableOpacity style={[styles.addSetBtn, { marginLeft: 8 }]} onPress={() => openRoutineBuilder(true)}>
                            <Text style={styles.addSetText}>Guardar sesión</Text>
                        </TouchableOpacity>
                        }
                    </View>
                    {routines.length === 0 ? (
                        <View style={styles.emptyCard}><Text style={styles.emptyText}>Aún no tienes rutinas guardadas.</Text></View>
                    ) : routines.map((routine) => (
                        <View key={routine.id} style={styles.historyCard}>
                            <TouchableOpacity style={{ flex: 1 }} onPress={() => handleLoadRoutine(routine)}>
                                <Text style={styles.historyType}>{routine.nombre}</Text>
                                <Text style={styles.historyMeta}>{(routine.dias || []).join(', ') || 'Sin días asignados'} · {(routine.ejercicios || []).length} ejercicios</Text>
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => handleDeleteRoutine(routine)} style={styles.deleteOwnItemBtn} accessibilityLabel={`Eliminar rutina ${routine.nombre}`}>
                                <Text style={styles.deleteOwnItemText}>×</Text>
                            </TouchableOpacity>
                            <Text style={styles.historyVol}>Cargar ›</Text>
                        </View>
                    ))}

                    {/* Historial */}
                    <Text style={styles.sectionTitle}>Sesiones anteriores</Text>
                    <Text style={styles.sectionHint}>Toca cualquier sesión para revisar ejercicios, pesos y repeticiones.</Text>
                    {workoutHistory.length === 0 ? (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyText}>Sin entrenamientos guardados todavía.</Text>
                        </View>
                    ) : (
                        workoutHistory.map((w) => (
                            <View key={w.id} style={styles.historyCard}>
                                <TouchableOpacity style={{ flex: 1, paddingRight: 10 }} activeOpacity={0.75} onPress={() => setSelectedSession(w)}>
                                    <Text style={styles.historyType}>{w.tipo_entrenamiento || 'Fuerza'}</Text>
                                    <Text style={styles.historyMeta}>
                                        {w.fecha} · {w.hora_inicio ? `${w.hora_inicio} · ` : ''}{w.duracion_minutos} min
                                        {Array.isArray(w.ejercicios_detalle) && w.ejercicios_detalle.length > 0 ? ` · ${w.ejercicios_detalle.length} ej.` : ''}
                                    </Text>
                                </TouchableOpacity>
                                <View style={{ alignItems: 'flex-end', gap: 5 }}>
                                    <Text style={styles.historyKcal}>{w.gasto_calorico == null ? 'Calorías sin medir' : `+${w.gasto_calorico} kcal`}</Text>
                                    <Text style={styles.historyVol}>{w.tonelaje ? `${w.tonelaje} kg` : ''}</Text>
                                    <TouchableOpacity onPress={() => handleDeleteWorkout(w)} style={styles.deleteOwnItemBtn} accessibilityLabel="Eliminar entrenamiento">
                                        <Text style={styles.deleteOwnItemText}>×</Text>
                                    </TouchableOpacity>
                                </View>
                            </View>
                        ))
                    )}
                </View>
            </ScrollView>

            {/* Modal */}
            <Modal
                visible={addExerciseModalVisible}
                transparent
                animationType="fade"
                onRequestClose={() => {
                    setAddExerciseModalVisible(false);
                    setRoutineSelectionMode(false);
                    if (routineSelectionMode) setRoutineModalVisible(true);
                }}
            >
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>{routineSelectionMode ? 'Añadir a la rutina' : 'Añadir ejercicio al entrenamiento'}</Text>
                        <ScrollView style={{ maxHeight: 320 }}>
                            {[...DEFAULT_EXERCISES, ...userExercises].map((item) => (
                                <View key={item.id} style={styles.exSelectRow}>
                                    <TouchableOpacity style={{ flex: 1 }} onPress={() => handleSelectExercise(item)}>
                                        <Text style={styles.exSelectName}>{item.nombre}</Text>
                                        <Text style={styles.exSelectGroup}>{item.grupo_muscular || 'Grupo no indicado'}</Text>
                                    </TouchableOpacity>
                                    <Text style={styles.exSelectRest}>{item.descanso_segundos}s</Text>
                                    {userExercises.some((exercise) => exercise.id === item.id) && (
                                        <TouchableOpacity onPress={() => handleDeleteExercise(item)} style={styles.deleteOwnItemBtn} accessibilityLabel={`Eliminar ejercicio ${item.nombre}`}>
                                            <Text style={styles.deleteOwnItemText}>×</Text>
                                        </TouchableOpacity>
                                    )}
                                </View>
                            ))}
                        </ScrollView>
                        <Text style={styles.exerciseLabel}>Crear ejercicio propio</Text>
                        <TextInput style={styles.exerciseInput} value={newExerciseName} onChangeText={setNewExerciseName} placeholder="Nombre" placeholderTextColor="#71717A" />
                        <TextInput style={styles.exerciseInput} value={newExerciseGroup} onChangeText={setNewExerciseGroup} placeholder="Grupo muscular (opcional)" placeholderTextColor="#71717A" />
                        <TouchableOpacity style={styles.addSetBtn} onPress={handleCreateExercise}>
                            <Text style={styles.addSetText}>{routineSelectionMode ? 'Guardar y añadir a rutina' : 'Guardar y añadir ejercicio'}</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.modalCloseBtn}
                            onPress={() => {
                                setAddExerciseModalVisible(false);
                                if (routineSelectionMode) setRoutineModalVisible(true);
                                setRoutineSelectionMode(false);
                            }}
                        >
                            <Text style={styles.modalCloseText}>Cerrar</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            <Modal visible={routineModalVisible} transparent animationType="fade" onRequestClose={() => setRoutineModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalCard, { maxHeight: '86%' }]}>
                        <Text style={styles.modalTitle}>Crear rutina</Text>
                        <Text style={styles.sectionHint}>Elige ejercicios guardados o crea uno nuevo. No hace falta iniciar un entrenamiento.</Text>
                        <TextInput style={styles.exerciseInput} value={routineName} onChangeText={setRoutineName} placeholder="Nombre de la rutina" placeholderTextColor="#71717A" />
                        <Text style={styles.exerciseLabel}>Días (opcional)</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 10 }}>
                            {['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'].map((day) => {
                                const active = routineDays.includes(day);
                                return <TouchableOpacity key={day} onPress={() => setRoutineDays((prev) => active ? prev.filter((item) => item !== day) : [...prev, day])} style={[styles.dayChip, active && styles.dayChipActive]}><Text style={[styles.dayChipText, active && styles.dayChipTextActive]}>{day.slice(0, 3)}</Text></TouchableOpacity>;
                            })}
                        </View>
                        <TouchableOpacity style={styles.addSetBtn} onPress={openRoutineExercisePicker}>
                            <Text style={styles.addSetText}>+ Elegir ejercicios</Text>
                        </TouchableOpacity>
                        <ScrollView style={{ maxHeight: 230, marginTop: 8 }}>
                            {routineExercises.map((exercise, index) => (
                                <View key={`${exercise.exerciseId}-${index}`} style={styles.exSelectRow}>
                                    <View style={{ flex: 1 }}><Text style={styles.exSelectName}>{exercise.nombre}</Text><Text style={styles.exSelectGroup}>{exercise.grupo_muscular || 'Grupo no indicado'}</Text></View>
                                    <TouchableOpacity onPress={() => setRoutineExercises((prev) => prev.filter((_, i) => i !== index))}><Text style={{ color: '#FB7185', fontSize: 20 }}>×</Text></TouchableOpacity>
                                </View>
                            ))}
                            {!routineExercises.length && <Text style={styles.emptyText}>Aún no has elegido ejercicios.</Text>}
                        </ScrollView>
                        <TouchableOpacity style={styles.startBtn} onPress={handleSaveRoutine}>
                            <Text style={styles.startBtnText}>Guardar rutina</Text>
                        </TouchableOpacity>
                        <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setRoutineModalVisible(false)}>
                            <Text style={styles.modalCloseText}>Cancelar</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>

            {/* Modal Detalle de Sesión Anterior */}
            <Modal
                visible={!!selectedSession}
                transparent
                animationType="fade"
                onRequestClose={() => setSelectedSession(null)}
            >
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalCard, { maxWidth: 440, maxHeight: '82%' }]}>
                        {selectedSession && (
                            <>
                                <Text style={styles.detailOverline}>
                                    {selectedSession.fecha}{selectedSession.hora_inicio ? ` · ${selectedSession.hora_inicio}` : ''}
                                </Text>
                                <Text style={styles.modalTitle}>
                                    {selectedSession.tipo_entrenamiento || 'Sesión de Fuerza'}
                                </Text>

                                <View style={styles.detailStatsRow}>
                                    <View style={styles.detailStatBox}>
                                        <Text style={styles.detailStatLabel}>Duración</Text>
                                        <Text style={styles.detailStatVal}>{selectedSession.duracion_minutos} min</Text>
                                    </View>
                                    <View style={styles.detailStatBox}>
                                        <Text style={styles.detailStatLabel}>Tonelaje</Text>
                                        <Text style={styles.detailStatVal}>{selectedSession.tonelaje || 0} kg</Text>
                                    </View>
                                    <View style={styles.detailStatBox}>
                                        <Text style={styles.detailStatLabel}>Calorías</Text>
                                        <Text style={[styles.detailStatVal, { color: '#A1A1AA' }]}>{selectedSession.gasto_calorico == null ? 'Sin medir' : `+${selectedSession.gasto_calorico} kcal`}</Text>
                                    </View>
                                </View>

                                <ScrollView style={{ maxHeight: 340, marginTop: 8 }}>
                                    {Array.isArray(selectedSession.ejercicios_detalle) && selectedSession.ejercicios_detalle.length > 0 ? (
                                        selectedSession.ejercicios_detalle.map((ex, idx) => (
                                            <View key={idx} style={styles.detailExCard}>
                                                <View style={styles.detailExHeader}>
                                                    <Text style={styles.detailExName}>{ex.nombre}</Text>
                                                    <Text style={styles.detailExGroup}>{ex.grupo_muscular || 'Grupo no indicado'}</Text>
                                                </View>
                                                {(ex.series || []).map((s, sIdx) => (
                                                    <View key={sIdx} style={styles.detailSetRow}>
                                                        <Text style={styles.detailSetNum}>Serie {s.serie || sIdx + 1}</Text>
                                                        <Text style={styles.detailSetVal}>
                                                            {s.peso} kg × {s.reps} reps
                                                        </Text>
                                                        <Text style={styles.detailSetVol}>
                                                            {Math.round((Number(s.peso) || 0) * (Number(s.reps) || 0))} kg
                                                        </Text>
                                                    </View>
                                                ))}
                                            </View>
                                        ))
                                    ) : (
                                        <View style={styles.emptyCard}>
                                            <Text style={styles.emptyText}>
                                                {selectedSession.series_totales
                                                    ? `Sesión registrada con ${selectedSession.series_totales} series totales.`
                                                    : 'No se guardó el desglose por ejercicio en esta sesión.'}
                                            </Text>
                                        </View>
                                    )}
                                </ScrollView>

                                <TouchableOpacity
                                    style={styles.modalCloseBtn}
                                    onPress={() => setSelectedSession(null)}
                                >
                                    <Text style={styles.modalCloseText}>Cerrar detalle</Text>
                                </TouchableOpacity>
                            </>
                        )}
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: THEME.workout.bg },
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
    addExBtn: {
        backgroundColor: THEME.workout.card,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: THEME.workout.border,
    },
    addExBtnText: { color: '#FB7185', fontSize: 12, fontWeight: '600' },
    title: { color: THEME.workout.accent, fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
    subtitle: { color: '#A1A1AA', fontSize: 13, marginTop: 4, marginBottom: 18, lineHeight: 18 },
    kpiCard: {
        flexDirection: 'row',
        backgroundColor: THEME.workout.card,
        borderRadius: 18,
        paddingVertical: 14,
        borderWidth: 1,
        borderColor: THEME.workout.border,
        marginBottom: 16,
    },
    kpiItem: { flex: 1, alignItems: 'center' },
    kpiDivider: { width: 1, backgroundColor: '#232329' },
    kpiLabel: { color: '#71717A', fontSize: 11, marginBottom: 3 },
    kpiValue: { color: '#FAFAFA', fontSize: 16, fontWeight: '700' },
    restBanner: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#18181C',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: '#27272E',
        marginBottom: 16,
    },
    restLabel: { color: '#A1A1AA', fontSize: 11, fontWeight: '600' },
    restTime: { color: '#FAFAFA', fontSize: 24, fontWeight: '700', marginTop: 2 },
    skipRestBtn: {
        backgroundColor: '#27272E',
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
    },
    skipRestText: { color: '#FAFAFA', fontSize: 12, fontWeight: '600' },
    startBtn: {
        backgroundColor: '#FB7185',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        marginBottom: 20,
    },
    startBtnText: { color: '#000000', fontSize: 15, fontWeight: '700' },
    finishBtn: {
        backgroundColor: '#34D399',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        marginBottom: 20,
    },
    finishBtnText: { color: '#000000', fontSize: 15, fontWeight: '700' },
    exerciseCard: {
        backgroundColor: THEME.workout.card,
        borderRadius: 18,
        padding: 16,
        borderWidth: 1,
        borderColor: THEME.workout.border,
        marginBottom: 14,
    },
    exerciseHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    exerciseMuscle: { color: '#FB7185', fontSize: 11, fontWeight: '600' },
    exerciseName: { color: '#FAFAFA', fontSize: 16, fontWeight: '700', marginTop: 2 },
    exerciseRest: { color: '#71717A', fontSize: 12 },
    tableHeader: { flexDirection: 'row', paddingHorizontal: 4, marginBottom: 8 },
    colHeader: { color: '#71717A', fontSize: 11, fontWeight: '600' },
    setRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#18181C',
        borderRadius: 10,
        paddingVertical: 6,
        paddingHorizontal: 8,
        marginBottom: 6,
    },
    setRowDone: { backgroundColor: 'rgba(52, 211, 153, 0.1)' },
    setNum: { width: 28, color: '#71717A', fontSize: 13, fontWeight: '700', textAlign: 'center' },
    setInputWrap: { flex: 1, paddingHorizontal: 4 },
    setInput: {
        backgroundColor: THEME.workout.card,
        color: '#FAFAFA',
        borderRadius: 8,
        textAlign: 'center',
        paddingVertical: 6,
        fontSize: 14,
        fontWeight: '600',
        borderWidth: 1,
        borderColor: '#27272E',
    },
    setInputDone: { color: '#34D399' },
    checkBtn: {
        width: 34,
        height: 34,
        borderRadius: 8,
        backgroundColor: THEME.workout.card,
        justifyContent: 'center',
        alignItems: 'center',
        marginLeft: 6,
        borderWidth: 1,
        borderColor: '#27272E',
    },
    checkBtnDone: { backgroundColor: '#34D399', borderColor: '#34D399' },
    checkIcon: { color: '#000000', fontSize: 15, fontWeight: '800' },
    addSetBtn: {
        marginTop: 6,
        alignItems: 'center',
        paddingVertical: 8,
        backgroundColor: '#18181C',
        borderRadius: 10,
    },
    addSetText: { color: '#A1A1AA', fontSize: 12, fontWeight: '600' },
    dayChip: { backgroundColor: '#18181C', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9, borderWidth: 1, borderColor: '#27272E' },
    dayChipActive: { backgroundColor: '#FB7185', borderColor: '#FB7185' },
    dayChipText: { color: '#A1A1AA', fontSize: 11, fontWeight: '600' },
    dayChipTextActive: { color: '#000000' },
    sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
    sectionTitle: { color: '#FAFAFA', fontSize: 16, fontWeight: '700', marginTop: 8, marginBottom: 4 },
    exerciseLabel: { color: '#FAFAFA', fontSize: 13, fontWeight: '600', marginTop: 12, marginBottom: 6 },
    exerciseInput: { backgroundColor: THEME.workout.card, borderWidth: 1, borderColor: '#27272E', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 11, color: '#FAFAFA', fontSize: 14, marginBottom: 8 },
    sectionHint: { color: '#71717A', fontSize: 12, marginBottom: 12 },
    historyCard: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: THEME.workout.card,
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: THEME.workout.border,
        marginBottom: 10,
    },
    historyType: { color: '#FAFAFA', fontSize: 14, fontWeight: '600' },
    historyMeta: { color: '#71717A', fontSize: 12, marginTop: 2 },
    historyKcal: { color: '#F59E0B', fontSize: 14, fontWeight: '700' },
    historyVol: { color: '#A1A1AA', fontSize: 11, marginTop: 2 },
    deleteOwnItemBtn: { minWidth: 28, height: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(251,113,133,0.12)', borderRadius: 8, marginLeft: 8 },
    deleteOwnItemText: { color: '#FB7185', fontSize: 21, fontWeight: '700', lineHeight: 24 },
    emptyCard: {
        backgroundColor: THEME.workout.card,
        borderRadius: 16,
        padding: 20,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: THEME.workout.border,
    },
    emptyText: { color: '#71717A', fontSize: 13 },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.8)',
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    modalCard: {
        backgroundColor: THEME.workout.card,
        borderRadius: 20,
        padding: 20,
        width: '100%',
        maxWidth: 380,
        borderWidth: 1,
        borderColor: '#27272E',
    },
    modalTitle: { color: '#FAFAFA', fontSize: 18, fontWeight: '700', marginBottom: 12 },
    exSelectRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: '#232329',
    },
    exSelectName: { color: '#FAFAFA', fontSize: 14, fontWeight: '600' },
    exSelectGroup: { color: '#71717A', fontSize: 12, marginTop: 2 },
    exSelectRest: { color: '#FB7185', fontSize: 12, fontWeight: '600' },
    modalCloseBtn: {
        marginTop: 14,
        backgroundColor: '#18181C',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
    },
    modalCloseText: { color: '#A1A1AA', fontSize: 14, fontWeight: '600' },
    detailOverline: { color: '#FB7185', fontSize: 12, fontWeight: '600', marginBottom: 4 },
    detailStatsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
    detailStatBox: {
        flex: 1,
        backgroundColor: '#18181C',
        borderRadius: 12,
        padding: 10,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: THEME.workout.border,
    },
    detailStatLabel: { color: '#71717A', fontSize: 11 },
    detailStatVal: { color: '#FAFAFA', fontSize: 14, fontWeight: '700', marginTop: 2 },
    detailExCard: {
        backgroundColor: '#18181C',
        borderRadius: 14,
        padding: 12,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: THEME.workout.border,
    },
    detailExHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    detailExName: { color: '#FAFAFA', fontSize: 14, fontWeight: '700', flex: 1 },
    detailExGroup: { color: '#FB7185', fontSize: 11, fontWeight: '600' },
    detailSetRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 5,
        borderTopWidth: 1,
        borderTopColor: '#232329',
    },
    detailSetNum: { color: '#71717A', fontSize: 12, width: 65 },
    detailSetVal: { color: '#FAFAFA', fontSize: 13, fontWeight: '600', flex: 1 },
    detailSetVol: { color: '#A1A1AA', fontSize: 12 },
});
