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
    Image,
    Platform,
} from 'react-native';
import { TextInput } from './DecimalTextInput';
import * as ImagePicker from 'expo-image-picker';
import BlueConfetti from './BlueConfetti';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const getMotivation = ({ great, prs, completion }) => {
    if (prs > 0) return { title: '¡Récord personal! 🏆', text: 'Hoy has superado tu mejor marca. Así se construye el progreso: constancia y ganas de ir a más.' };
    if (great) return { title: '¡Entrenamiento brutal! 🔥', text: 'Has completado la sesión con una intensidad enorme. Descansa, come bien y a por la siguiente.' };
    if (completion >= 0.6) return { title: '¡Buen trabajo! 💪', text: 'Sesión sólida. Cada entrenamiento suma, y lo importante es que has venido.' };
    return { title: '¡Pasito a pasito! 🙌', text: 'Lo difícil es empezar y ya lo has hecho. La próxima sesión irá aún mejor.' };
};
import {
    getStoreState,
    subscribeStore,
    addWorkoutRecord,
    deleteWorkoutRecord,
    addUserExercise,
    deleteUserExercise,
    addWorkoutRoutine,
    deleteWorkoutRoutine,
    updateProfileAndGoals,
    attachWorkoutPhoto,
    getProgressPhotoUrls,
} from './dataStore';
import {
    DEFAULT_EXERCISES,
    getRestSeconds,
    recommendRestSeconds,
    estimateWorkoutCalories,
    estimate1RM,
    getGroupPlaceholder,
    inferExerciseType,
} from './exerciseCatalog';
import { confirmDestructiveAction } from './confirmAction';
import { THEME } from './theme';


export default function WorkoutScreen({ onNavigate }) {
    const [saving, setSaving] = useState(false);
    const [profile, setProfile] = useState({});
    const [summary, setSummary] = useState(null);
    const [photoBusy, setPhotoBusy] = useState(false);
    const [galleryVisible, setGalleryVisible] = useState(false);
    const [photoUrls, setPhotoUrls] = useState({});
    const [infoOpen, setInfoOpen] = useState({});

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
                setProfile(s.profile || {});
            }
        });
        const unsub = subscribeStore((s) => {
            if (mounted) {
                setWorkoutHistory([...(s.workouts || [])]);
                setUserExercises([...(s.exercises || [])]);
                setRoutines([...(s.routines || [])]);
            setProfile({ ...(s.profile || {}) });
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
        const calculatedKcal = completedSets > 0
            ? estimateWorkoutCalories({ exercises: activeExercises, weightKg: profile.peso_actual, durationMinutes, tonnage: totalTonnage }).kcal
            : null;

        return {
            totalTonnage: Math.round(totalTonnage),
            completedSets,
            totalSets,
            durationMinutes,
            calculatedKcal,
        };
    }, [activeExercises, elapsedSeconds, workoutActive, profile.peso_actual]);

    const getPreviousSets = (nombre) => {
        for (const w of workoutHistory) {
            const ex = (w.ejercicios_detalle || []).find((e) => e.nombre === nombre);
            if (ex?.series?.length) return ex.series;
        }
        return [];
    };

    const getBest1RM = (nombre) => workoutHistory.reduce((best, w) => {
        const ex = (w.ejercicios_detalle || []).find((e) => e.nombre === nombre);
        return Math.max(best, ...(ex?.series || []).map((x) => estimate1RM(x.peso, x.reps)), 0);
    }, 0);

    const buildActiveExercise = (ex, sets) => ({
        exerciseId: ex.exerciseId || ex.id,
        nombre: ex.nombre,
        grupo_muscular: ex.grupo_muscular || '',
        tipo: inferExerciseType(ex),
        musculos: ex.musculos || DEFAULT_EXERCISES.find((d) => d.nombre === ex.nombre)?.musculos || '',
        tecnica: ex.tecnica || DEFAULT_EXERCISES.find((d) => d.nombre === ex.nombre)?.tecnica || '',
        media_url: ex.media_url || DEFAULT_EXERCISES.find((d) => d.nombre === ex.nombre)?.media_url || null,
        descanso_segundos: getRestSeconds(ex, profile),
        sets,
    });

    const handleChangeRest = (exerciseIndex, delta) => {
        const ex = activeExercises[exerciseIndex];
        const value = Math.min(600, Math.max(15, (ex.descanso_segundos || 90) + delta));
        setActiveExercises((prev) => prev.map((item, i) => (i === exerciseIndex ? { ...item, descanso_segundos: value } : item)));
        updateProfileAndGoals({
            descansos_ejercicio: { ...(profile.descansos_ejercicio || {}), [String(ex.nombre).toLowerCase()]: value },
        }).catch(() => {});
    };

    const startRest = (seconds) => {
        setRestSeconds(seconds);
        setRestActive(true);
    };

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
            if (willComplete) {
                const e1 = estimate1RM(targetSet.peso, targetSet.reps);
                const sessionBest = currentSets.reduce((m, x, i) => (i !== setIndex && x.completado ? Math.max(m, estimate1RM(x.peso, x.reps)) : m), 0);
                const histBest = getBest1RM(currentExercise.nombre);
                targetSet.pr = histBest > 0 && e1 > histBest && e1 > sessionBest;
            } else {
                targetSet.pr = false;
            }
            currentSets[setIndex] = targetSet;
            currentExercise.sets = currentSets;
            next[exerciseIndex] = currentExercise;

            if (willComplete) {
                startRest(currentExercise.descanso_segundos || 90);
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
                rpe: '',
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
                    descanso_segundos: getRestSeconds(ex, profile),
                    sets: [{ reps: null, peso: null }],
                }]);
            setAddExerciseModalVisible(false);
            setRoutineSelectionMode(false);
            setRoutineModalVisible(true);
            return;
        }
        setActiveExercises((prev) => [
            ...prev,
            buildActiveExercise(ex, [{ id: `s-${Date.now()}-1`, serie_numero: 1, reps: '', peso: '', rpe: '', completado: false }]),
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
        setActiveExercises((routine.ejercicios || []).map((exercise, index) => buildActiveExercise(
            { ...exercise, exerciseId: exercise.exerciseId || `routine-${routine.id}-${index}` },
            (exercise.sets?.length ? exercise.sets : [{ reps: '', peso: '' }]).map((set, setIndex) => ({
                id: `routine-set-${Date.now()}-${index}-${setIndex}`,
                serie_numero: setIndex + 1,
                reps: set.reps ?? '',
                peso: set.peso ?? '',
                rpe: '',
                completado: false,
            }))
        )));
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
                        tipo: ex.tipo,
                        descanso_segundos: ex.descanso_segundos,
                        series: doneSets.map((s) => ({
                            serie: s.serie_numero,
                            peso: parseFloat(s.peso) || 0,
                            reps: parseInt(s.reps, 10) || 0,
                            ...(s.rpe !== '' && s.rpe != null && Number.isFinite(Number(s.rpe)) ? { rpe: Number(s.rpe) } : {}),
                            ...(s.pr ? { pr: true } : {}),
                        })),
                    });
                }
                doneSets.forEach((s) => {
                    seriesPayload.push({
                        ejercicio_id: UUID_RE.test(String(ex.exerciseId)) ? ex.exerciseId : null,
                        serie_numero: s.serie_numero,
                        repeticiones_reales: parseInt(s.reps, 10) || 0,
                        peso_real: parseFloat(s.peso) || 0,
                        completado: true,
                    });
                });
            });

            const saved = await addWorkoutRecord(
                {
                    fecha: dateStr,
                    hora_inicio: startTimeStr,
                    duracion_minutos: stats.durationMinutes,
                    gasto_calorico: stats.calculatedKcal,
                    tipo_entrenamiento: 'Fuerza',
                    tonelaje: stats.totalTonnage,
                    series_totales: stats.completedSets,
                },
                seriesPayload,
                exercisesDetail
            );

            const prs = exercisesDetail.flatMap((e) => e.series.filter((x) => x.pr).map(() => e.nombre));
            const completion = stats.totalSets ? stats.completedSets / stats.totalSets : 0;
            const great = prs.length > 0 || (completion >= 0.9 && stats.completedSets >= 8) || (stats.calculatedKcal || 0) >= 300 || stats.durationMinutes >= 60;
            setSummary({ workout: saved, prs, completion, great, photoUri: null });
            setActiveExercises([]);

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

    const pickPhoto = async (source) => {
        if (!summary?.workout?.id) return;
        try {
            setPhotoBusy(true);
            const perm = source === 'camera'
                ? await ImagePicker.requestCameraPermissionsAsync()
                : await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (!perm.granted) {
                Alert.alert('Permiso necesario', source === 'camera' ? 'Permite el acceso a la cámara para hacer la foto.' : 'Permite el acceso a la galería para elegir la foto.');
                return;
            }
            const options = { mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.7, allowsEditing: false };
            const result = source === 'camera'
                ? await ImagePicker.launchCameraAsync(options)
                : await ImagePicker.launchImageLibraryAsync(options);
            if (result.canceled || !result.assets?.[0]?.uri) return;
            const path = await attachWorkoutPhoto(summary.workout.id, result.assets[0].uri);
            setSummary((prev) => ({ ...prev, photoUri: result.assets[0].uri, workout: { ...prev.workout, foto_path: path } }));
        } catch (error) {
            Alert.alert('No se pudo guardar la foto', error.message);
        } finally {
            setPhotoBusy(false);
        }
    };

    const openGallery = async () => {
        setGalleryVisible(true);
        const paths = workoutHistory.filter((w) => w.foto_path).map((w) => w.foto_path);
        try {
            setPhotoUrls(await getProgressPhotoUrls(paths));
        } catch (error) {
            Alert.alert('Galería', error.message);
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
                        Registra tus series, compara con tu marca anterior y estima las calorías de cada sesión.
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
                                {stats.calculatedKcal == null ? '—' : stats.calculatedKcal}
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
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.exerciseMuscle}>{ex.grupo_muscular || 'Grupo no indicado'}</Text>
                                    <Text style={styles.exerciseName}>{ex.nombre}</Text>
                                </View>
                                <TouchableOpacity style={styles.infoBtn} onPress={() => setInfoOpen((p) => ({ ...p, [exIdx]: !p[exIdx] }))} accessibilityLabel="Ver técnica">
                                    <Text style={styles.infoBtnText}>{infoOpen[exIdx] ? '▲' : 'ⓘ'}</Text>
                                </TouchableOpacity>
                            </View>

                            {infoOpen[exIdx] && (() => {
                                const ph = getGroupPlaceholder(ex.grupo_muscular);
                                return (
                                    <View style={styles.infoBox}>
                                        {ex.media_url
                                            ? <Image source={{ uri: ex.media_url }} style={styles.infoMedia} resizeMode="cover" />
                                            : <View style={[styles.infoMedia, styles.infoPlaceholder, { borderColor: ph.color }]}><Text style={{ fontSize: 40 }}>{ph.icon}</Text></View>}
                                        <Text style={styles.infoLine}><Text style={styles.infoKey}>Músculos: </Text>{ex.musculos || ex.grupo_muscular || 'No indicado'}</Text>
                                        <Text style={styles.infoLine}><Text style={styles.infoKey}>Técnica: </Text>{ex.tecnica || 'Sin descripción todavía.'}</Text>
                                    </View>
                                );
                            })()}

                            <View style={styles.restEditRow}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.restEditLabel}>Descanso: {ex.descanso_segundos}s</Text>
                                    <Text style={styles.restEditHint}>Recomendado: {recommendRestSeconds(ex, profile)}s</Text>
                                </View>
                                <TouchableOpacity style={styles.restStepBtn} onPress={() => handleChangeRest(exIdx, -15)}><Text style={styles.restStepText}>−15s</Text></TouchableOpacity>
                                <TouchableOpacity style={styles.restStepBtn} onPress={() => handleChangeRest(exIdx, 15)}><Text style={styles.restStepText}>+15s</Text></TouchableOpacity>
                            </View>

                            <View style={styles.tableHeader}>
                                <Text style={[styles.colHeader, { width: 28, textAlign: 'center' }]}>Serie</Text>
                                <Text style={[styles.colHeader, { flex: 1.1, textAlign: 'center' }]}>Anterior</Text>
                                <Text style={[styles.colHeader, { flex: 1, textAlign: 'center' }]}>Peso kg</Text>
                                <Text style={[styles.colHeader, { flex: 1, textAlign: 'center' }]}>Reps</Text>
                                <Text style={[styles.colHeader, { width: 44, textAlign: 'center' }]}>RPE</Text>
                                <Text style={[styles.colHeader, { width: 40, textAlign: 'right' }]}>✓</Text>
                            </View>

                            {ex.sets.map((set, setIdx) => (
                                <View
                                    key={set.id}
                                    style={[styles.setRow, set.completado && styles.setRowDone]}
                                >
                                    <Text style={styles.setNum}>{set.serie_numero}</Text>
                                    {(() => {
                                        const prevSets = getPreviousSets(ex.nombre);
                                        const prev = prevSets[setIdx] || prevSets[prevSets.length - 1];
                                        return <Text style={styles.prevText} numberOfLines={1}>{prev ? `${prev.peso}kg×${prev.reps}` : '—'}</Text>;
                                    })()}
                                    <View style={styles.setInputWrap}>
                                        <TextInput
                                            style={[styles.setInput, set.completado && styles.setInputDone]}
                                            keyboardType="decimal-pad"
                                            value={String(set.peso)}
                                            onChangeText={(v) => handleUpdateSet(exIdx, setIdx, 'peso', v)}
                                            editable={!set.completado}
                                        />
                                    </View>
                                    <View style={styles.setInputWrap}>
                                        <TextInput
                                            style={[styles.setInput, set.completado && styles.setInputDone]}
                                            keyboardType="decimal-pad"
                                            value={String(set.reps)}
                                            onChangeText={(v) => handleUpdateSet(exIdx, setIdx, 'reps', v)}
                                            editable={!set.completado}
                                        />
                                    </View>
                                    <View style={{ width: 44, paddingHorizontal: 2 }}>
                                        <TextInput
                                            style={[styles.setInput, set.completado && styles.setInputDone, { paddingHorizontal: 0 }]}
                                            keyboardType="decimal-pad"
                                            placeholder="-"
                                            placeholderTextColor="#52525B"
                                            maxLength={4}
                                            value={String(set.rpe ?? '')}
                                            onChangeText={(v) => handleUpdateSet(exIdx, setIdx, 'rpe', v)}
                                            editable={!set.completado}
                                        />
                                    </View>
                                    <TouchableOpacity
                                        style={[styles.checkBtn, set.completado && styles.checkBtnDone]}
                                        onPress={() => handleToggleSet(exIdx, setIdx)}
                                    >
                                        <Text style={styles.checkIcon}>{set.completado ? '✓' : ''}</Text>
                                    </TouchableOpacity>
                                    {set.pr && <Text style={styles.prBadge}>🏆</Text>}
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

                    <Text style={styles.sectionTitle}>Mis rutinas</Text>
                    <View style={styles.routineActions}>
                        <TouchableOpacity style={styles.actionBtn} activeOpacity={0.8} onPress={() => openRoutineBuilder(false)}>
                            <Text style={styles.actionBtnText}>+ Crear rutina</Text>
                        </TouchableOpacity>
                        {activeExercises.length > 0 && (
                            <TouchableOpacity style={styles.actionBtn} activeOpacity={0.8} onPress={() => openRoutineBuilder(true)}>
                                <Text style={styles.actionBtnText}>Guardar sesión</Text>
                            </TouchableOpacity>
                        )}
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
                    <View style={styles.galleryHeader}>
                        <Text style={[styles.sectionTitle, { flex: 1 }]}>Sesiones anteriores</Text>
                        <TouchableOpacity style={styles.galleryBtn} onPress={openGallery}>
                            <Text style={styles.galleryBtnText}>📸 Progreso</Text>
                        </TouchableOpacity>
                    </View>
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
                                    <Text style={styles.historyVol}>{w.foto_path ? '📸 ' : ''}{w.tonelaje ? `${w.tonelaje} kg` : ''}</Text>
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
                                    <Text style={styles.exSelectRest}>{getRestSeconds(item, profile)}s</Text>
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

            <Modal visible={!!summary} animationType="slide" onRequestClose={() => setSummary(null)}>
                <View style={[styles.container, { flex: 1 }]}>
                    {summary && (() => {
                        const m = getMotivation({ great: summary.great, prs: summary.prs.length, completion: summary.completion });
                        return (
                            <>
                                <ScrollView contentContainerStyle={styles.summaryContent} showsVerticalScrollIndicator={false}>
                                    <View style={styles.innerWrap}>
                                        <Text style={styles.detailOverline}>SESIÓN COMPLETADA</Text>
                                        <Text style={styles.title}>Resumen del entrenamiento</Text>

                                        <Text style={styles.exerciseLabel}>📸 Foto de la sesión (opcional)</Text>
                                        {summary.photoUri && <Image source={{ uri: summary.photoUri }} style={styles.summaryPhoto} resizeMode="cover" />}
                                        {photoBusy ? <ActivityIndicator color="#38BDF8" style={{ marginVertical: 12 }} /> : (
                                            <View style={{ flexDirection: 'row', gap: 8 }}>
                                                {Platform.OS !== 'web' && <TouchableOpacity style={[styles.actionBtn, { flex: 1 }]} onPress={() => pickPhoto('camera')}><Text style={styles.actionBtnText}>📷 Hacer foto</Text></TouchableOpacity>}
                                                <TouchableOpacity style={[styles.actionBtn, { flex: 1 }]} onPress={() => pickPhoto('library')}><Text style={styles.actionBtnText}>🖼 Galería</Text></TouchableOpacity>
                                            </View>
                                        )}

                                        <Text style={styles.exerciseLabel}>Datos del entrenamiento</Text>
                                        <View style={styles.detailStatsRow}>
                                            <View style={styles.detailStatBox}><Text style={styles.detailStatLabel}>Duración</Text><Text style={styles.detailStatVal}>{summary.workout.duracion_minutos} min</Text></View>
                                            <View style={styles.detailStatBox}><Text style={styles.detailStatLabel}>Volumen</Text><Text style={styles.detailStatVal}>{summary.workout.tonelaje} kg</Text></View>
                                        </View>
                                        <View style={styles.detailStatsRow}>
                                            <View style={styles.detailStatBox}><Text style={styles.detailStatLabel}>Series</Text><Text style={styles.detailStatVal}>{summary.workout.series_totales}</Text></View>
                                            <View style={styles.detailStatBox}><Text style={styles.detailStatLabel}>Gasto est.</Text><Text style={[styles.detailStatVal, { color: '#F59E0B' }]}>{summary.workout.gasto_calorico} kcal</Text></View>
                                        </View>
                                        {summary.prs.length > 0 && (
                                            <Text style={styles.prSummary}>🏆 {summary.prs.length} récord{summary.prs.length > 1 ? 's' : ''} personal{summary.prs.length > 1 ? 'es' : ''}: {[...new Set(summary.prs)].join(', ')}</Text>
                                        )}
                                        <Text style={styles.sectionHint}>
                                            Estimación con MET, tu peso{profile.peso_actual ? ` (${profile.peso_actual} kg)` : ' (70 kg por defecto)'}, duración e intensidad. Se suma a tu balance diario.
                                        </Text>

                                        <View style={styles.motivationCard}>
                                            <Text style={styles.motivationTitle}>{m.title}</Text>
                                            <Text style={styles.motivationText}>{m.text}</Text>
                                        </View>

                                        <TouchableOpacity style={styles.finishBtn} onPress={() => setSummary(null)}>
                                            <Text style={styles.finishBtnText}>Terminar</Text>
                                        </TouchableOpacity>
                                    </View>
                                </ScrollView>
                                <BlueConfetti active={summary.great} />
                            </>
                        );
                    })()}
                </View>
            </Modal>

            <Modal visible={galleryVisible} transparent animationType="fade" onRequestClose={() => setGalleryVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalCard, { maxHeight: '86%' }]}>
                        <Text style={styles.modalTitle}>Galería de progreso</Text>
                        <ScrollView>
                            {workoutHistory.filter((w) => w.foto_path).length === 0 ? (
                                <Text style={styles.emptyText}>Aún no has guardado fotos de progreso.</Text>
                            ) : (
                                <View style={styles.galleryGrid}>
                                    {[...workoutHistory].filter((w) => w.foto_path).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).map((w) => (
                                        <View key={w.id} style={styles.galleryItem}>
                                            {photoUrls[w.foto_path]
                                                ? <Image source={{ uri: photoUrls[w.foto_path] }} style={styles.galleryImg} resizeMode="cover" />
                                                : <View style={[styles.galleryImg, styles.infoPlaceholder]}><ActivityIndicator color="#FB7185" /></View>}
                                            <Text style={styles.galleryDate}>{w.fecha}</Text>
                                        </View>
                                    ))}
                                </View>
                            )}
                        </ScrollView>
                        <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setGalleryVisible(false)}>
                            <Text style={styles.modalCloseText}>Cerrar</Text>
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
                                                            {s.pr ? '🏆 ' : ''}{s.peso} kg × {s.reps} reps{s.rpe != null ? ` · RPE ${s.rpe}` : ''}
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
        minHeight: 54,
        paddingVertical: 14,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 20,
    },
    startBtnText: { color: '#000000', fontSize: 15, fontWeight: '700' },
    finishBtn: {
        backgroundColor: '#34D399',
        borderRadius: 14,
        minHeight: 54,
        paddingVertical: 14,
        paddingHorizontal: 16,
        alignItems: 'center',
        justifyContent: 'center',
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
        justifyContent: 'center',
        minHeight: 44,
        paddingHorizontal: 14,
        paddingVertical: 10,
        backgroundColor: '#18181C',
        borderRadius: 10,
    },
    addSetText: { color: '#A1A1AA', fontSize: 12, fontWeight: '600' },
    dayChip: { backgroundColor: '#18181C', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9, borderWidth: 1, borderColor: '#27272E' },
    dayChipActive: { backgroundColor: '#FB7185', borderColor: '#FB7185' },
    dayChipText: { color: '#A1A1AA', fontSize: 11, fontWeight: '600' },
    dayChipTextActive: { color: '#000000' },
    summaryContent: { paddingHorizontal: 20, paddingTop: 50, paddingBottom: 50 },
    summaryPhoto: { width: '100%', aspectRatio: 3 / 4, borderRadius: 14, marginBottom: 10 },
    motivationCard: { backgroundColor: 'rgba(56,189,248,0.12)', borderColor: '#38BDF8', borderWidth: 1, borderRadius: 16, padding: 16, marginVertical: 16 },
    motivationTitle: { color: '#38BDF8', fontSize: 18, fontWeight: '800', marginBottom: 6 },
    motivationText: { color: '#E4E4E7', fontSize: 14, lineHeight: 20 },
    routineActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 12 },
    actionBtn: { flexGrow: 1, flexBasis: 140, minHeight: 48, paddingVertical: 12, paddingHorizontal: 16, borderRadius: 12, backgroundColor: '#27272E', borderWidth: 1, borderColor: '#3F3F46', alignItems: 'center', justifyContent: 'center' },
    actionBtnText: { color: '#FAFAFA', fontSize: 14, fontWeight: '700', textAlign: 'center' },
    infoBtn: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#18181C' },
    infoBtnText: { color: '#A1A1AA', fontSize: 16 },
    infoBox: { backgroundColor: '#18181C', borderRadius: 12, padding: 10, marginBottom: 12 },
    infoMedia: { width: '100%', height: 140, borderRadius: 10, marginBottom: 8 },
    infoPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F0F12', borderWidth: 1, borderColor: '#27272E' },
    infoLine: { color: '#A1A1AA', fontSize: 12, lineHeight: 17, marginTop: 2 },
    infoKey: { color: '#FAFAFA', fontWeight: '700' },
    restEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
    restEditLabel: { color: '#FAFAFA', fontSize: 13, fontWeight: '700' },
    restEditHint: { color: '#71717A', fontSize: 11 },
    restStepBtn: { minHeight: 38, minWidth: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#27272E' },
    restStepText: { color: '#FB7185', fontSize: 12, fontWeight: '700' },
    prevText: { flex: 1.1, color: '#71717A', fontSize: 11, textAlign: 'center' },
    prBadge: { position: 'absolute', right: -2, top: -6, fontSize: 12 },
    prSummary: { color: '#F59E0B', fontSize: 13, fontWeight: '700', marginBottom: 8 },
    galleryHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
    galleryBtn: { minHeight: 36, paddingHorizontal: 12, borderRadius: 10, backgroundColor: '#18181C', alignItems: 'center', justifyContent: 'center' },
    galleryBtnText: { color: '#FB7185', fontSize: 12, fontWeight: '700' },
    galleryGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    galleryItem: { width: '48%' },
    galleryImg: { width: '100%', aspectRatio: 3 / 4, borderRadius: 10 },
    galleryDate: { color: '#A1A1AA', fontSize: 11, marginTop: 3, textAlign: 'center' },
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
