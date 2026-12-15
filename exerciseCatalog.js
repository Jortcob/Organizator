// Catálogo de ejercicios, descanso recomendado y estimación de gasto calórico.
// `media_url` admite una URL de imagen/GIF ligera; si falta se muestra un placeholder por grupo muscular.

export const GROUP_PLACEHOLDERS = {
    pecho: { icon: '🏋️', color: '#FB7185' },
    espalda: { icon: '🧗', color: '#38BDF8' },
    pierna: { icon: '🦵', color: '#34D399' },
    hombro: { icon: '🤷', color: '#F59E0B' },
    brazo: { icon: '💪', color: '#A78BFA' },
    core: { icon: '🧘', color: '#F472B6' },
    cardio: { icon: '🏃', color: '#F97316' },
};

export const getGroupPlaceholder = (grupo = '') => {
    const g = String(grupo).toLowerCase();
    const key = Object.keys(GROUP_PLACEHOLDERS).find((k) => g.includes(k))
        || (g.includes('tríceps') || g.includes('triceps') || g.includes('bíceps') || g.includes('biceps') ? 'brazo' : null)
        || (g.includes('abdom') ? 'core' : null);
    return GROUP_PLACEHOLDERS[key] || { icon: '🏋️', color: '#A1A1AA' };
};

export const DEFAULT_EXERCISES = [
    { id: 'ex-1', nombre: 'Press de banca plano', grupo_muscular: 'Pecho', tipo: 'compuesto', musculos: 'Pectoral, tríceps, deltoides anterior', tecnica: 'Escápulas retraídas, baja la barra al pecho controlada y empuja sin despegar glúteos.', media_url: null },
    { id: 'ex-2', nombre: 'Sentadilla con barra', grupo_muscular: 'Pierna', tipo: 'compuesto', musculos: 'Cuádriceps, glúteo, core', tecnica: 'Pecho alto, rodillas siguiendo la punta del pie, baja hasta paralelo o más.', media_url: null },
    { id: 'ex-3', nombre: 'Peso muerto', grupo_muscular: 'Espalda y pierna', tipo: 'compuesto', musculos: 'Femoral, glúteo, espalda baja, dorsales', tecnica: 'Barra pegada a las piernas, espalda neutra y empuja el suelo con los pies.', media_url: null },
    { id: 'ex-4', nombre: 'Press militar con barra', grupo_muscular: 'Hombro', tipo: 'compuesto', musculos: 'Deltoides, tríceps, core', tecnica: 'Glúteos y abdomen apretados, barra en línea recta sobre la cabeza.', media_url: null },
    { id: 'ex-5', nombre: 'Remo con barra', grupo_muscular: 'Espalda', tipo: 'compuesto', musculos: 'Dorsal, romboides, bíceps', tecnica: 'Torso inclinado ~45°, tira hacia el ombligo llevando los codos atrás.', media_url: null },
    { id: 'ex-6', nombre: 'Dominadas', grupo_muscular: 'Espalda', tipo: 'compuesto', musculos: 'Dorsal ancho, bíceps, core', tecnica: 'Agarre algo más ancho que hombros, sube el pecho a la barra sin balanceo.', media_url: null },
    { id: 'ex-7', nombre: 'Fondos en paralelas', grupo_muscular: 'Pecho y tríceps', tipo: 'compuesto', musculos: 'Pectoral inferior, tríceps', tecnica: 'Inclina ligeramente el torso, baja hasta 90° de codo y empuja completo.', media_url: null },
    { id: 'ex-8', nombre: 'Prensa inclinada', grupo_muscular: 'Pierna', tipo: 'compuesto', musculos: 'Cuádriceps, glúteo', tecnica: 'Espalda pegada al respaldo, no bloquees las rodillas arriba.', media_url: null },
    { id: 'ex-9', nombre: 'Curl de bíceps con mancuernas', grupo_muscular: 'Brazo', tipo: 'aislamiento', musculos: 'Bíceps braquial', tecnica: 'Codos fijos a los costados, sube sin balancear y baja lento.', media_url: null },
    { id: 'ex-10', nombre: 'Elevaciones laterales', grupo_muscular: 'Hombro', tipo: 'aislamiento', musculos: 'Deltoides lateral', tecnica: 'Ligera flexión de codo, sube hasta la altura del hombro sin encogerlos.', media_url: null },
    { id: 'ex-11', nombre: 'Extensión de tríceps en polea', grupo_muscular: 'Brazo', tipo: 'aislamiento', musculos: 'Tríceps', tecnica: 'Codos pegados al cuerpo, extiende por completo y controla la subida.', media_url: null },
    { id: 'ex-12', nombre: 'Cinta / carrera continua', grupo_muscular: 'Cardio', tipo: 'cardio', musculos: 'Sistema cardiovascular, piernas', tecnica: 'Ritmo constante que permita hablar entrecortado.', media_url: null },
];

const ISOLATION_WORDS = ['curl', 'extensión', 'extension', 'elevación', 'elevacion', 'aperturas', 'apertura', 'patada', 'pájaro', 'pajaro', 'gemelo', 'abductor', 'aductor', 'face pull', 'crunch', 'plancha'];
const CARDIO_WORDS = ['cinta', 'carrera', 'correr', 'bici', 'elíptica', 'eliptica', 'remo ergómetro', 'comba', 'cardio', 'natación', 'natacion'];

export const inferExerciseType = (exercise = {}) => {
    if (exercise.tipo) return exercise.tipo;
    const text = `${exercise.nombre || ''} ${exercise.grupo_muscular || ''}`.toLowerCase();
    if (CARDIO_WORDS.some((w) => text.includes(w))) return 'cardio';
    if (ISOLATION_WORDS.some((w) => text.includes(w))) return 'aislamiento';
    return 'compuesto';
};

const HEAVY_WORDS = ['sentadilla', 'peso muerto', 'press de banca', 'press militar', 'prensa'];

/** Descanso sugerido (s) según tipo de ejercicio y objetivo del perfil. */
export const recommendRestSeconds = (exercise = {}, profile = {}) => {
    const tipo = inferExerciseType(exercise);
    if (tipo === 'cardio') return 45;
    const goalText = `${profile.rutina_tipo || ''} ${profile.objetivo_nutricional || ''}`.toLowerCase();
    const strength = goalText.includes('fuerza');
    const endurance = goalText.includes('resist') || goalText.includes('definici');
    if (tipo === 'aislamiento') return endurance ? 45 : 60;
    const heavy = HEAVY_WORDS.some((w) => String(exercise.nombre || '').toLowerCase().includes(w));
    if (strength) return heavy ? 180 : 150;
    if (endurance) return heavy ? 90 : 75;
    return heavy ? 120 : 90; // hipertrofia
};

export const getRestSeconds = (exercise, profile = {}) => {
    const saved = Number(profile.descansos_ejercicio?.[String(exercise.nombre || '').toLowerCase()]);
    return saved > 0 ? saved : recommendRestSeconds(exercise, profile);
};

// MET (Compendio de Actividad Física): fuerza ligera 3.5, vigorosa 6.0, cardio moderado-alto 7.0.
const MET_BY_TYPE = { compuesto: 6.0, aislamiento: 3.5, cardio: 7.0 };

/**
 * Calorías = MET ponderado × peso (kg) × horas. Ponderado por series de cada tipo y ajustado
 * por intensidad (volumen levantado por minuto relativo al peso corporal).
 */
export const estimateWorkoutCalories = ({ exercises = [], weightKg, durationMinutes, tonnage = 0 }) => {
    const weight = Number(weightKg) > 0 ? Number(weightKg) : 70;
    const minutes = Math.max(1, Number(durationMinutes) || 1);
    let sets = 0;
    let metSum = 0;
    exercises.forEach((ex) => {
        const done = (ex.sets || ex.series || []).filter((s) => s.completado !== false).length;
        sets += done;
        metSum += done * MET_BY_TYPE[inferExerciseType(ex)];
    });
    if (!sets) return { kcal: 0, met: 0, usedDefaultWeight: !(Number(weightKg) > 0) };
    const baseMet = metSum / sets;
    const load = tonnage / (weight * minutes); // pesos corporales levantados por minuto
    const factor = load >= 1.5 ? 1.1 : load < 0.4 ? 0.85 : 1;
    const met = Math.round(baseMet * factor * 10) / 10;
    return { kcal: Math.round(met * weight * (minutes / 60)), met, usedDefaultWeight: !(Number(weightKg) > 0) };
};

export const estimate1RM = (peso, reps) => (Number(peso) || 0) * (1 + (Number(reps) || 0) / 30);
