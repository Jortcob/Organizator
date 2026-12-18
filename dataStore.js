import { Platform } from 'react-native';
import { supabase } from './supabase';
import { getAuthRedirectUrl } from './authLinks';

const LEGACY_STORAGE_KEY = '@organizator_store_v1';
const SESSION_KEY = '@organizator_auth_session_v1';

const getEmailConfirmationRedirect = getAuthRedirectUrl;

const getUserStorageKey = (email) =>
    `@organizator_store_user_${String(email || 'default').trim().toLowerCase()}`;

const getTodayStr = () => new Date().toISOString().split('T')[0];

const localDateString = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function getCompletedScheduledWork(state, startStr, endStr, now = new Date()) {
    const profile = state?.profile || {};
    const schedule = profile.horario_semanal || {};
    const dayKeys = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
    const rate = Number(profile.precio_hora) || 0;
    if (!rate) return [];
    const daysOff = new Set((profile.dias_no_laborables || []).map((item) => typeof item === 'string' ? item : item?.fecha).filter(Boolean));
    const existingDates = new Set((state.workSessions || []).map((session) => getDateOnly(session.fecha || session.hora_inicio)));
    const today = localDateString(now);
    const first = new Date(`${startStr}T12:00:00`);
    const result = [];
    for (let cursor = first; localDateString(cursor) <= today && localDateString(cursor) <= endStr; cursor.setDate(cursor.getDate() + 1)) {
        const date = localDateString(cursor);
        if (existingDates.has(date) || daysOff.has(date)) continue;
        const ranges = Array.isArray(schedule[dayKeys[cursor.getDay()]]) ? schedule[dayKeys[cursor.getDay()]] : [];
        if (!ranges.length) continue;
        const endAt = ranges.reduce((latest, range) => {
            const match = String(range?.fin || '').match(/^(\d{2}):(\d{2})$/);
            if (!match) return latest;
            const end = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate(), Number(match[1]), Number(match[2]));
            if (range.inicio && range.fin < range.inicio) end.setDate(end.getDate() + 1);
            return Math.max(latest, end.getTime());
        }, 0);
        if (!endAt || endAt > now.getTime()) continue;
        const minutes = ranges.reduce((sum, range) => {
            const start = String(range?.inicio || '').match(/^(\d{2}):(\d{2})$/);
            const end = String(range?.fin || '').match(/^(\d{2}):(\d{2})$/);
            if (!start || !end) return sum;
            let duration = (Number(end[1]) * 60 + Number(end[2])) - (Number(start[1]) * 60 + Number(start[2]));
            if (duration < 0) duration += 1440;
            return sum + duration;
        }, 0);
        if (minutes > 0) result.push({ fecha: date, horas: minutes / 60, ingreso: Number((minutes / 60 * rate).toFixed(2)) });
    }
    return result;
}



export function calculateAge(fechaNacimiento) {
    if (!fechaNacimiento) return null;
    const str = String(fechaNacimiento).trim();
    let d = null;
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) {
        const [day, month, year] = str.split('/').map(Number);
        d = new Date(year, month - 1, day);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
        const [year, month, day] = str.split('-').map(Number);
        d = new Date(year, month - 1, day);
    } else {
        d = new Date(str);
    }
    if (!d || isNaN(d.getTime())) return null;
    const today = new Date();
    let age = today.getFullYear() - d.getFullYear();
    const m = today.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < d.getDate())) age -= 1;
    return age >= 12 && age <= 110 ? age : null;
}

export function calculateNutritionTargets(profile = {}) {
    const peso = Number(profile.peso_actual) || 0;
    const altura = Number(profile.altura_cm) || 0;
    const rawPesoObj = Number(profile.peso_objetivo) || 0;
    const pesoObj = rawPesoObj || peso;
    const age = calculateAge(profile.fecha_nacimiento);
    const sexo = String(profile.sexo || '').toLowerCase();
    const inferredGoal = profile.objetivo_nutricional || (rawPesoObj > 0 && rawPesoObj < peso - 1 ? 'definicion' : rawPesoObj > peso + 1 ? 'volumen' : null);
    if (!peso || !altura || !age || !['hombre', 'mujer', 'otro'].includes(sexo) || !inferredGoal) {
        return { tmb: null, maintenance: null, targetKcal: null, proteinG: null, carbsG: null, fatsG: null, inferredGoal };
    }

    let s = 5;
    if (sexo === 'mujer') s = -161;
    else if (sexo === 'otro') s = -78;

    const tmb = Math.round(10 * peso + 6.25 * altura - 5 * age + s);

    const activityFactors = {
        sedentario: 1.25,
        ligero: 1.4,
        moderado: 1.55,
        activo: 1.725,
        muy_activo: 1.9,
    };
    const factor = activityFactors[profile.nivel_actividad];
    if (!factor) return { tmb, maintenance: null, targetKcal: null, proteinG: null, carbsG: null, fatsG: null, inferredGoal };
    const maintenance = Math.round(tmb * factor);

    const obj = inferredGoal;

    let delta = 0;
    if (obj === 'definicion') delta = -400;
    else if (obj === 'volumen') delta = 300;

    const targetKcal = Math.max(1350, Math.round((maintenance + delta) / 10) * 10);
    const proteinFactor = obj === 'definicion' ? 2.1 : obj === 'volumen' ? 1.9 : 1.8;
    const proteinG = Math.round(peso * proteinFactor);
    const fatsG = Math.round(peso * 0.85);
    const remainingKcal = Math.max(200, targetKcal - proteinG * 4 - fatsG * 9);
    const carbsG = Math.round(remainingKcal / 4);

    return {
        tmb,
        maintenance,
        targetKcal,
        proteinG,
        carbsG,
        fatsG,
        inferredGoal: obj,
    };
}

export const createDefaultProfile = () => ({
    // 1/4 Generales y contexto IA
    nombre: '',
    apellidos: '',
    fecha_nacimiento: '',
    correo: '',
    telefono: '',
    provincia: '',
    ciudad: '',
    direccion: '',
    sexo: '',
    nivel_actividad: '',
    horas_sueno: 0,
    hora_despertar: '',
    hora_dormir: '',
    prioridad_principal: '',

    // 2/4 Economía y jornada laboral (opcionales)
    situacion_laboral: '',
    ingresos_fijos: 0,
    horario_laboral_inicio: '',
    horario_laboral_fin: '',
    horario_laboral_confirmado: false,
    horario_semanal: {},
    dias_no_laborables: [],
    jornada_partida: false,
    horario_turno2_inicio: '',
    horario_turno2_fin: '',
    dias_laborables: '',
    precio_hora: 0,
    precio_hora_extra: 0,
    saldo_disponible: 0,
    saldo_mes: '', // fecha (YYYY-MM-DD) desde la que cuenta el saldo_disponible base
    objetivo_ahorro_mensual: 0,
    gastos_fijos: 0,
    presupuesto_comida_semanal: 0,
    objetivo_horas_semanales: 0,
    cobro_jornada: 'nomina', // 'inmediato' | 'nomina'
    ciclo_balance: 'mes', // 'mes' | 'nomina'
    dia_nomina: 25,
    jornadas_liquidadas_hasta: '',

    // 3/4 Dieta y biometría
    comidas_al_dia: 0,
    peso_actual: 0,
    altura_cm: 0,
    peso_objetivo: 0,
    objetivo_nutricional: '',
    tipo_dieta: '',
    alergias_intolerancias: '',
    objetivo_agua_litros: 0,
    objetivo_calorico_diario: 0,
    objetivo_proteina_g: 0,
    objetivo_carbohidratos_g: 0,
    objetivo_grasas_g: 0,

    // 4/4 Entrenamiento y rendimiento
    deportes_practicados: [],
    nivel_experiencia: '',
    objetivo_entrenos_semanales: 0,
    duracion_sesion_minutos: 0,
    material_disponible: '',
    rutina_tipo: '',
    rutina_detalle: '',
    records_personales: '',
    pr_press_banca: '',
    pr_sentadilla: '',
    pr_peso_muerto: '',
    pr_cardio: '',
    lesiones_limitaciones: '',
    gimnasio_nombre: '',
    horario_preferido_gym: '',
    aviso_entreno_minutos: 30,

    // Meta
    onboarding_completed: false,
    onboarding_step: 1,
    onboarding_skipped: false,
});

const createCleanUserState = (profileOverrides = {}) => ({
    profile: {
        ...createDefaultProfile(),
        ...profileOverrides,
    },
    customFoods: [],
    appointments: [],
    exercises: [],
    routines: [],
    workSessions: [],
    transactions: [],
    meals: [],
    workouts: [],
});

// La primera sesión empieza sin registros ficticios.
const createDefaultState = () => createCleanUserState();

// Memoria activa en sesión (funciona en iOS/Android/Web al instante)
let memoryState = null;
let workCompletionTimer = null;
const listeners = new Set();
const celebrationListeners = new Set();

function notifyListeners() {
    listeners.forEach((fn) => {
        try {
            fn(memoryState);
        } catch (e) {
            // ignorar listener error
        }
    });
}

export function subscribeGoalCelebration(listener) {
    celebrationListeners.add(listener);
    return () => celebrationListeners.delete(listener);
}

const progressListeners = new Set();

export function subscribeGoalProgress(listener) {
    progressListeners.add(listener);
    return () => progressListeners.delete(listener);
}

export function triggerGoalProgress(payload) {
    progressListeners.forEach((fn) => {
        try {
            fn(payload);
        } catch (e) {
            // ignorar error
        }
    });
}

export function triggerGoalCelebration(payload) {
    celebrationListeners.forEach((fn) => {
        try {
            fn(payload);
        } catch (e) {
            // ignorar error
        }
    });
}

function checkGoalCompletionTransition(prevState, nextState) {
    try {
        const before = evaluateGoalsAndAdvice(prevState).goals;
        const after = evaluateGoalsAndAdvice(nextState).goals;

        const newlyCompleted = after.find((g) => {
            if (!g.completed) return false;
            const prev = before.find((b) => b.id === g.id);
            return !prev || !prev.completed;
        });

        // Aviso "casi lo logras": cruza el 85 % sin haber completado el objetivo
        const nearGoal = after.find((g) => {
            if (g.completed || g.progress < 85) return false;
            const prev = before.find((b) => b.id === g.id);
            return !prev || prev.progress < 85;
        });
        if (nearGoal && !newlyCompleted) {
            const left = Math.max(0, Number((nearGoal.target - nearGoal.current).toFixed(1)));
            triggerGoalProgress({
                goalId: nearGoal.id,
                title: `${nearGoal.title}: ${nearGoal.progress}%`,
                message: `Te faltan ${left} ${nearGoal.unit}. ¡Ya casi lo tienes, sigue así!`,
                color: nearGoal.color,
            });
        }

        if (newlyCompleted) {
            const messages = {
                'goal-calories': `Has alcanzado ${newlyCompleted.current} kcal hoy (${newlyCompleted.progress}% de tu meta diaria).`,
                'goal-work': `Meta semanal de ${newlyCompleted.target}h cumplida. Gran ritmo de enfoque.`,
                'goal-savings': `Balance neto mensual de ${newlyCompleted.current} € alcanzado. Objetivo cumplido.`,
                'goal-workouts': `¡${newlyCompleted.current} sesiones completadas esta semana! Disciplina constante.`,
            };
            triggerGoalCelebration({
                goalId: newlyCompleted.id,
                goalTitle: newlyCompleted.title,
                message: messages[newlyCompleted.id] || `Has completado el objetivo "${newlyCompleted.title}".`,
            });
        }
    } catch (e) {
        // Silencioso para no bloquear guardados
    }
}

const memFallbackStorage = new Map();
let activeAuthSession = null;
const authListeners = new Set();

function readStorageItem(key) {
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            return window.localStorage.getItem(key);
        }
    } catch (e) {
        // Ignorar
    }
    return memFallbackStorage.get(key) || null;
}

function writeStorageItem(key, val) {
    memFallbackStorage.set(key, val);
    try {
        if (typeof window !== 'undefined' && window.localStorage) {
            if (val === null || val === undefined) {
                window.localStorage.removeItem(key);
            } else {
                window.localStorage.setItem(key, val);
            }
        }
    } catch (e) {
        // Ignorar
    }
}

function notifyAuthListeners() {
    authListeners.forEach((fn) => {
        try {
            fn(activeAuthSession);
        } catch (e) {
            // ignorar
        }
    });
}

export function subscribeAuth(listener) {
    authListeners.add(listener);
    return () => authListeners.delete(listener);
}

export async function getAuthSession() {
    if (activeAuthSession) return activeAuthSession;

    try {
        const { data: { session } } = await supabase.auth.getSession();
        const user = session?.user;
        if (user?.email && session?.access_token) {
            activeAuthSession = {
                email: user.email.toLowerCase(),
                userId: user.id,
                mode: 'supabase',
                loggedAt: new Date().toISOString(),
            };
            writeStorageItem(SESSION_KEY, JSON.stringify(activeAuthSession));
            return activeAuthSession;
        }
    } catch {
        // Sin sesión persistida de Supabase.
    }

    writeStorageItem(SESSION_KEY, null);
    return null;
}

function getActiveStorageKey() {
    if (activeAuthSession?.email) {
        return getUserStorageKey(activeAuthSession.email);
    }
    return `${LEGACY_STORAGE_KEY}_guest`;
}

function readLocalStorage(storageKeyOverride = null) {
    try {
        const key = storageKeyOverride || getActiveStorageKey();
        const raw = readStorageItem(key);
        if (raw) {
            const parsed = JSON.parse(raw);
            const defProfile = createDefaultProfile();
            return {
                customFoods: [],
                appointments: [],
                workSessions: [],
                transactions: [],
                meals: [],
                workouts: [],
                ...parsed,
                profile: {
                    ...defProfile,
                    ...(parsed.profile || {}),
                    gimnasio_nombre: parsed.profile?.gimnasio_nombre || defProfile.gimnasio_nombre,
                },
            };
        }
    } catch (e) {
        // Sin localStorage disponible
    }
    return null;
}

function writeLocalStorage(state, storageKeyOverride = null) {
    try {
        const key = storageKeyOverride || getActiveStorageKey();
        writeStorageItem(key, JSON.stringify(state));
    } catch (e) {
        // Sin localStorage disponible
    }
}

export async function registerBasicAccount({ nombre, correo, password, perfil = {} }) {
    const cleanName = String(nombre || '').trim();
    const email = String(correo || '').trim().toLowerCase();
    if (!cleanName) {
        throw new Error('Introduce tu nombre.');
    }
    if (!email || !email.includes('@')) {
        throw new Error('Introduce un correo electrónico válido.');
    }
    if (!password || String(password).length < 6) {
        throw new Error('La contraseña debe tener al menos 6 caracteres.');
    }

    const initialProfile = {
        ...createDefaultProfile(),
        ...perfil,
        nombre: cleanName,
        correo: email,
        onboarding_completed: false,
        onboarding_step: 2,
        onboarding_skipped: false,
    };

    const emailRedirectTo = getEmailConfirmationRedirect();
    const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            data: { nombre: cleanName, organizator_profile: initialProfile },
            ...(emailRedirectTo ? { emailRedirectTo } : {}),
        },
    });
    if (error) throw new Error(error.message);
    if (!data?.user?.id) throw new Error('Supabase no devolvió una cuenta de usuario.');
    if (!data.session) throw new Error('Cuenta creada. Confirma tu correo y después inicia sesión para guardar tus datos.');
    const supabaseUserId = data.user.id;
    const { error: profileError } = await supabase.from('perfiles').upsert({
        id: supabaseUserId,
        nombre: cleanName,
        objetivo_calorico_diario: 0,
        aviso_entreno_minutos: 30,
        datos_perfil: initialProfile,
    });
    if (profileError) throw new Error(`No se pudo guardar el perfil en la base de datos: ${profileError.message}`);

    activeAuthSession = {
        email,
        userId: supabaseUserId,
        mode: 'supabase',
        loggedAt: new Date().toISOString(),
    };
    writeStorageItem(SESSION_KEY, JSON.stringify(activeAuthSession));

    const cleanState = createCleanUserState(initialProfile);
    memoryState = cleanState;
    writeLocalStorage(memoryState, getUserStorageKey(email));
    notifyListeners();
    notifyAuthListeners();

    return { session: activeAuthSession, profile: initialProfile };
}

export async function saveOnboardingProgress(profileUpdates = {}, { completed = false, skipped = false, nextStep = 1 } = {}) {
    await getStoreState();
    const merged = {
        ...(memoryState?.profile || createDefaultProfile()),
        ...profileUpdates,
    };

    // Recalcular objetivos si tiene peso y altura y no ha fijado manual
    if (Number(merged.peso_actual) > 0 && Number(merged.altura_cm) > 0) {
        const calc = calculateNutritionTargets(merged);
        if (!profileUpdates.objetivo_calorico_diario) {
            merged.objetivo_calorico_diario = calc.targetKcal;
        }
        merged.objetivo_proteina_g = calc.proteinG;
        merged.objetivo_carbohidratos_g = calc.carbsG;
        merged.objetivo_grasas_g = calc.fatsG;
    }

    merged.onboarding_step = nextStep;
    merged.onboarding_completed = completed || skipped ? true : !!merged.onboarding_completed;
    merged.onboarding_skipped = skipped;

    const updated = await updateProfileAndGoals(merged);
    notifyAuthListeners();
    return updated;
}

// Cambia el objetivo físico principal y recalcula calorías y macros recomendados.
export async function changePrimaryGoal(goal, { recalculate = true } = {}) {
    if (!['definicion', 'mantenimiento', 'volumen'].includes(goal)) {
        throw new Error('Objetivo físico no válido.');
    }
    await getStoreState();
    const updates = { objetivo_nutricional: goal };
    if (recalculate) {
        const calc = calculateNutritionTargets({ ...memoryState.profile, objetivo_nutricional: goal });
        if (calc.targetKcal) {
            updates.objetivo_calorico_diario = calc.targetKcal;
            updates.objetivo_proteina_g = calc.proteinG;
            updates.objetivo_carbohidratos_g = calc.carbsG;
            updates.objetivo_grasas_g = calc.fatsG;
        }
    }
    const profile = await updateProfileAndGoals(updates);
    return { profile, recalculated: !!updates.objetivo_calorico_diario };
}

export async function registerWithOnboarding(profileData, password) {
    const email = String(profileData?.correo || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
        throw new Error('Introduce un correo electrónico válido.');
    }
    if (!password || String(password).length < 6) {
        throw new Error('La contraseña debe tener al menos 6 caracteres.');
    }

    // Calcular objetivos nutricionales automáticamente si aplica
    const calc = calculateNutritionTargets(profileData);
    const fullProfile = {
        ...createDefaultProfile(),
        ...profileData,
        correo: email,
        objetivo_calorico_diario: Number(profileData.objetivo_calorico_diario) > 0
            ? Number(profileData.objetivo_calorico_diario)
            : Number(calc.targetKcal) || 0,
        objetivo_proteina_g: Number(profileData.objetivo_proteina_g) > 0
            ? Number(profileData.objetivo_proteina_g)
            : Number(calc.proteinG) || 0,
        objetivo_carbohidratos_g: Number(profileData.objetivo_carbohidratos_g) > 0
            ? Number(profileData.objetivo_carbohidratos_g)
            : Number(calc.carbsG) || 0,
        objetivo_grasas_g: Number(profileData.objetivo_grasas_g) > 0
            ? Number(profileData.objetivo_grasas_g)
            : Number(calc.fatsG) || 0,
        onboarding_completed: true,
    };

    const emailRedirectTo = getEmailConfirmationRedirect();
    const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
            data: { nombre: fullProfile.nombre, organizator_profile: fullProfile },
            ...(emailRedirectTo ? { emailRedirectTo } : {}),
        },
    });
    if (error) throw new Error(error.message);
    if (!data?.user?.id) throw new Error('Supabase no devolvió una cuenta de usuario.');
    if (!data.session) throw new Error('Cuenta creada. Confirma tu correo y después inicia sesión para guardar tus datos.');
    const supabaseUserId = data.user.id;
    const { error: profileError } = await supabase.from('perfiles').upsert({
        id: supabaseUserId,
        nombre: fullProfile.nombre,
        objetivo_calorico_diario: Number(fullProfile.objetivo_calorico_diario || 0),
        aviso_entreno_minutos: parseInt(fullProfile.aviso_entreno_minutos || 30, 10),
        datos_perfil: fullProfile,
    });
    if (profileError) throw new Error(`No se pudo guardar el perfil en la base de datos: ${profileError.message}`);

    activeAuthSession = {
        email,
        userId: supabaseUserId,
        mode: 'supabase',
        loggedAt: new Date().toISOString(),
    };
    writeStorageItem(SESSION_KEY, JSON.stringify(activeAuthSession));

    const cleanState = createCleanUserState(fullProfile);
    memoryState = cleanState;
    writeLocalStorage(memoryState, getUserStorageKey(email));
    notifyListeners();
    notifyAuthListeners();

    return { session: activeAuthSession, profile: fullProfile };
}

export async function loginWithCredentials(emailInput, password) {
    const email = String(emailInput || '').trim().toLowerCase();
    if (!email || !password) {
        throw new Error('Introduce tu correo y contraseña.');
    }

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
    const supaUser = data?.user;
    if (!supaUser) throw new Error('Supabase no devolvió la sesión del usuario.');

    const metaProfile = cleanProfile(supaUser?.user_metadata?.organizator_profile);
    const existingStore = readLocalStorage(getUserStorageKey(email));

    const mergedProfile = {
        ...createDefaultProfile(),
        ...cleanProfile(existingStore?.profile),
        ...metaProfile,
        correo: email,
        onboarding_completed: true,
    };

    activeAuthSession = {
        email,
        userId: supaUser.id,
        mode: 'supabase',
        loggedAt: new Date().toISOString(),
    };
    writeStorageItem(SESSION_KEY, JSON.stringify(activeAuthSession));

    memoryState = existingStore
        ? { ...existingStore, profile: mergedProfile }
        : createCleanUserState(mergedProfile);
    writeLocalStorage(memoryState, getUserStorageKey(email));
    // App's onAuthenticated handler performs the initial remote sync. Doing it
    // here as well made login wait for two full sets of table queries, which
    // was especially noticeable in mobile browsers on slower connections.
    return activeAuthSession;
}

function purgeLocalUserData(email) {
    if (email) writeStorageItem(getUserStorageKey(email), null);
    writeStorageItem(`${LEGACY_STORAGE_KEY}_guest`, null);
    writeStorageItem(LEGACY_STORAGE_KEY, null);
    writeStorageItem(SESSION_KEY, null);
}

export async function logoutUser() {
    if (workCompletionTimer) clearTimeout(workCompletionTimer);
    workCompletionTimer = null;
    const email = activeAuthSession?.email;
    activeAuthSession = null;
    memoryState = null;
    purgeLocalUserData(email);
    try {
        // 'local' borra el token persistido aunque no haya red o el usuario ya no exista.
        await supabase.auth.signOut({ scope: 'local' });
    } catch {
        // Ignorar error al cerrar sesión
    }
    notifyListeners();
    notifyAuthListeners();
}

/** Elimina la cuenta en el servidor (Edge Function) y limpia todo rastro local. */
export async function deleteAccount() {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) throw new Error('Tu sesión ha caducado. Inicia sesión de nuevo.');
    const { data, error } = await supabase.functions.invoke('delete-account', { method: 'POST' });
    if (error || !data?.ok) throw new Error('No se pudo eliminar la cuenta. Inténtalo de nuevo más tarde.');
    await logoutUser();
}

export function subscribeStore(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

export async function getStoreState(forceRemote = false) {
    if (!activeAuthSession) {
        await getAuthSession();
    }

    if (!memoryState) {
        const local = readLocalStorage();
        memoryState = local || createDefaultState();
        if (!local) writeLocalStorage(memoryState);
    }

    if (forceRemote) {
        await syncFromSupabase();
    }

    armWorkCompletionNotification();

    return memoryState;
}

// Quita las columnas de la fila `perfiles`. Si `datos_perfil` se quedara dentro
// del perfil, cada guardado lo anidaría otra vez y crecería sin límite.
function cleanProfile(profile) {
    const { datos_perfil, id, updated_at, ...rest } = profile || {};
    return rest;
}

let metadataMigration = null;

// Los metadatos del usuario viajan dentro del token en cada petición: un perfil
// grande ahí hace que Supabase responda 400 a todo. El registro los usa solo de
// forma temporal; aquí se pasan a la tabla `perfiles` y se vacían.
function migrateProfileFromMetadata() {
    if (!metadataMigration) {
        metadataMigration = runMetadataMigration().finally(() => {
            metadataMigration = null;
        });
    }
    return metadataMigration;
}

async function runMetadataMigration() {
    const { data: { user } } = await supabase.auth.getUser();
    const stored = user?.user_metadata?.organizator_profile;
    if (!stored) return user;

    const check = ({ error }) => {
        if (error) throw new Error(`No se pudo reparar el perfil de la cuenta: ${error.message}`);
    };
    const profile = cleanProfile(stored);

    // Con el token sobredimensionado no se puede escribir en la tabla, así que
    // primero se compacta. La copia se borra solo cuando la tabla ya la tiene.
    if (stored.datos_perfil) {
        check(await supabase.auth.updateUser({ data: { organizator_profile: profile } }));
        check(await supabase.auth.refreshSession());
    }
    check(await supabase.from('perfiles').upsert({
        id: user.id,
        nombre: profile.nombre || '',
        objetivo_calorico_diario: Number(profile.objetivo_calorico_diario || 0),
        aviso_entreno_minutos: parseInt(profile.aviso_entreno_minutos || 30, 10),
        datos_perfil: profile,
        updated_at: new Date().toISOString(),
    }));
    check(await supabase.auth.updateUser({ data: { organizator_profile: null } }));
    check(await supabase.auth.refreshSession());
    return user;
}

export async function syncFromSupabase() {
    const user = await migrateProfileFromMetadata();
    if (!user) return memoryState;

    const results = await Promise.all([
        supabase.from('perfiles').select('*').eq('id', user.id).maybeSingle(),
        supabase.from('jornadas_trabajo').select('*').eq('user_id', user.id).order('hora_inicio', { ascending: false }),
        supabase.from('transacciones_economicas').select('*').eq('user_id', user.id).order('fecha', { ascending: false }),
        supabase.from('entrenamientos').select('*').eq('user_id', user.id).order('fecha', { ascending: false }),
        supabase.from('registros_diarios').select('id, fecha, ingestas(*)').eq('user_id', user.id).order('fecha', { ascending: false }),
        supabase.from('citas').select('*').eq('user_id', user.id).order('fecha', { ascending: true }),
        supabase.from('alimentos').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
        supabase.from('ejercicios_usuario').select('*').eq('user_id', user.id).order('nombre', { ascending: true }),
        supabase.from('rutinas').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
    ]);
    const failed = results.find((result) => result.error);
    if (failed?.error) throw new Error(`No se pudieron cargar los datos de Supabase: ${failed.error.message}`);
    const [profileResult, workResult, txResult, workoutResult, mealResult, appointmentResult, foodResult, exerciseResult, routineResult] = results;
    let perfil = profileResult.data;
    // Accounts created while email confirmation was required may not have had
    // a session during sign-up, so their profile row could not be inserted.
    // migrateProfileFromMetadata normally creates it; this covers the rest.
    if (!perfil) {
        const recoveredProfile = {
            ...createDefaultProfile(),
            ...cleanProfile(memoryState?.profile),
            correo: user.email || memoryState?.profile?.correo || '',
        };
        const { data: insertedProfile, error: insertError } = await supabase
            .from('perfiles')
            .upsert({
                id: user.id,
                nombre: recoveredProfile.nombre || '',
                objetivo_calorico_diario: Number(recoveredProfile.objetivo_calorico_diario || 0),
                aviso_entreno_minutos: parseInt(recoveredProfile.aviso_entreno_minutos || 30, 10),
                datos_perfil: recoveredProfile,
            })
            .select('*')
            .single();
        if (insertError) throw new Error(`No se pudo guardar el perfil recuperado en Supabase: ${insertError.message}`);
        perfil = insertedProfile;
    }
    const next = { ...memoryState };
    next.profile = {
        ...createDefaultProfile(),
        ...cleanProfile(perfil?.datos_perfil),
        ...cleanProfile(perfil),
        correo: user.email || memoryState.profile.correo,
    };
    next.workSessions = (workResult.data || []).map((row) => ({ ...(row.datos || {}), ...row }));
    next.transactions = txResult.data || [];
    next.workouts = workoutResult.data || [];
    next.appointments = appointmentResult.data || [];
    next.customFoods = foodResult.data || [];
    next.exercises = exerciseResult.data || [];
    next.routines = routineResult.data || [];
    next.meals = (mealResult.data || []).flatMap((reg) => (reg.ingestas || []).map((ing) => ({ ...ing, fecha: reg.fecha })));
    memoryState = next;
    writeLocalStorage(memoryState);
    armWorkCompletionNotification();
    notifyListeners();
    return memoryState;
}

async function getCurrentUserId() {
    try {
        // The persisted auth session already contains the user id. Avoid an
        // extra network round trip before every write (notably on mobile).
        const { data: { session } } = await supabase.auth.getSession();
        return session?.user?.id || null;
    } catch {
        return null;
    }
}

async function requireCurrentUserId() {
    const userId = await getCurrentUserId();
    if (!userId) throw new Error('Inicia sesión con Supabase para guardar estos datos.');
    return userId;
}

export async function updateProfileAndGoals(updates) {
    await getStoreState();
    // Antes de guardar, para que unos metadatos antiguos no pisen este cambio.
    await migrateProfileFromMetadata();
    const prevWeight = Number(memoryState.profile?.peso_actual) || 0;
    // Si el usuario cambia el saldo a mano, ese valor corresponde al mes actual
    if (updates.saldo_disponible !== undefined && updates.saldo_mes === undefined
        && Number(updates.saldo_disponible) !== Number(memoryState.profile?.saldo_disponible || 0)) {
        updates = { ...updates, saldo_mes: getBalanceCycleRange({ ...memoryState.profile, ...updates }).startStr };
    }
    const newWeight = Number(updates.peso_actual);
    const updatedProfile = cleanProfile({
        ...memoryState.profile,
        ...updates,
        ...(prevWeight > 0 && newWeight > 0 && newWeight !== prevWeight ? { peso_anterior: prevWeight } : {}),
    });
    const userId = await getCurrentUserId();
    if (!userId) throw new Error('Inicia sesión con Supabase para guardar tu perfil en la base de datos.');
    const { error: profileError } = await supabase.from('perfiles').upsert({
        id: userId,
        nombre: updatedProfile.nombre || '',
        objetivo_calorico_diario: Number(updatedProfile.objetivo_calorico_diario || 0),
        aviso_entreno_minutos: parseInt(updatedProfile.aviso_entreno_minutos || 30, 10),
        datos_perfil: updatedProfile,
        updated_at: new Date().toISOString(),
    });
    if (profileError) throw new Error(`No se pudo guardar el perfil en la base de datos: ${profileError.message}`);
    memoryState = {
        ...memoryState,
        profile: updatedProfile,
    };
    writeLocalStorage(memoryState);

    armWorkCompletionNotification();
    notifyListeners();

    return memoryState.profile;
}

export async function saveWorkdayException(exception, previousDate = null) {
    const date = String(exception?.fecha || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Selecciona una fecha válida para el día sin jornada.');
    await getStoreState();
    const exceptions = (memoryState.profile?.dias_no_laborables || [])
        .filter((item) => {
            const itemDate = typeof item === 'string' ? item : item?.fecha;
            return itemDate !== date && itemDate !== previousDate;
        })
        .map((item) => typeof item === 'string' ? { fecha: item, tipo: 'Festivo' } : item);
    exceptions.push({ fecha: date, tipo: String(exception?.tipo || 'Ausencia'), nota: String(exception?.nota || '').trim() });
    exceptions.sort((a, b) => a.fecha.localeCompare(b.fecha));
    await updateProfileAndGoals({ dias_no_laborables: exceptions });
    return exceptions;
}

export async function addCustomFood(food) {
    await getStoreState();
    const nutritionFields = ['kcal_100g', 'proteina_100g', 'carbohidratos_100g', 'grasas_100g'];
    if (!String(food.nombre || '').trim() || nutritionFields.some((field) => food[field] == null || !Number.isFinite(Number(food[field])) || Number(food[field]) < 0)) {
        throw new Error('El alimento debe tener nombre y valores numéricos no negativos para calorías, proteína, carbohidratos y grasas por 100 g.');
    }
    const cleanFood = {
        id: `food-${Date.now()}`,
        nombre: String(food.nombre || '').trim(),
        categoria: String(food.categoria || 'Personalizado').trim(),
        kcal_100g: Number(food.kcal_100g),
        proteina_100g: Number(food.proteina_100g),
        carbohidratos_100g: Number(food.carbohidratos_100g),
        grasas_100g: Number(food.grasas_100g),
        custom: true,
    };

    const userId = await requireCurrentUserId();
    const { data, error } = await supabase.from('alimentos').insert([{
        user_id: userId,
        nombre: cleanFood.nombre,
        categoria: cleanFood.categoria,
        kcal_100g: cleanFood.kcal_100g,
        proteina_100g: cleanFood.proteina_100g,
        carbohidratos_100g: cleanFood.carbohidratos_100g,
        grasas_100g: cleanFood.grasas_100g,
    }]).select().single();
    if (error) throw new Error(`No se pudo guardar el alimento en la base de datos: ${error.message}`);
    if (data) Object.assign(cleanFood, data, { custom: true });

    memoryState = {
        ...memoryState,
        customFoods: [cleanFood, ...(memoryState.customFoods || [])],
    };
    writeLocalStorage(memoryState);
    notifyListeners();
    return cleanFood;
}

export async function deleteCustomFood(id) {
    await getStoreState();
    const { error } = await supabase.from('alimentos').delete().eq('id', id);
    if (error) throw new Error(`No se pudo eliminar el alimento: ${error.message}`);
    memoryState = { ...memoryState, customFoods: (memoryState.customFoods || []).filter((food) => food.id !== id) };
    writeLocalStorage(memoryState);
    notifyListeners();
}

export async function addUserExercise(exercise) {
    await getStoreState();
    const userId = await requireCurrentUserId();
    const row = {
        user_id: userId,
        nombre: String(exercise.nombre || '').trim(),
        grupo_muscular: String(exercise.grupo_muscular ?? '').trim(),
        descanso_segundos: Number(exercise.descanso_segundos) || 90,
    };
    if (!row.nombre) throw new Error('Escribe el nombre del ejercicio.');
    const { data, error } = await supabase.from('ejercicios_usuario').insert([row]).select().single();
    if (error) throw new Error(`No se pudo guardar el ejercicio: ${error.message}`);
    memoryState = { ...memoryState, exercises: [data, ...(memoryState.exercises || [])] };
    writeLocalStorage(memoryState);
    notifyListeners();
    return data;
}

export async function deleteUserExercise(id) {
    await getStoreState();
    const { error } = await supabase.from('ejercicios_usuario').delete().eq('id', id);
    if (error) throw new Error(`No se pudo eliminar el ejercicio: ${error.message}`);
    memoryState = { ...memoryState, exercises: (memoryState.exercises || []).filter((exercise) => exercise.id !== id) };
    writeLocalStorage(memoryState);
    notifyListeners();
}

export async function addWorkoutRoutine(routine) {
    await getStoreState();
    const userId = await requireCurrentUserId();
    const row = {
        user_id: userId,
        nombre: String(routine.nombre || '').trim(),
        dias: Array.isArray(routine.dias) ? routine.dias : [],
        ejercicios: Array.isArray(routine.ejercicios) ? routine.ejercicios : [],
        instrucciones: String(routine.instrucciones || '').trim(),
    };
    if (!row.nombre) throw new Error('Escribe el nombre de la rutina.');
    if (!row.ejercicios.length) throw new Error('Añade al menos un ejercicio antes de guardar la rutina.');
    const { data, error } = await supabase.from('rutinas').insert([row]).select().single();
    if (error) throw new Error(`No se pudo guardar la rutina: ${error.message}`);
    memoryState = { ...memoryState, routines: [data, ...(memoryState.routines || [])] };
    writeLocalStorage(memoryState);
    notifyListeners();
    return data;
}

export async function deleteWorkoutRoutine(id) {
    await getStoreState();
    const { error } = await supabase.from('rutinas').delete().eq('id', id);
    if (error) throw new Error(`No se pudo eliminar la rutina: ${error.message}`);
    memoryState = { ...memoryState, routines: (memoryState.routines || []).filter((routine) => routine.id !== id) };
    writeLocalStorage(memoryState);
    notifyListeners();
}

export async function addAppointment(appt) {
    await getStoreState();
    const newItem = {
        id: null,
        titulo: String(appt.titulo || '').trim(),
        fecha: appt.fecha || getTodayStr(),
        hora: appt.hora || '10:00',
        tipo: appt.tipo || 'Cita',
        estado: appt.estado || 'pendiente',
        nota: String(appt.nota || '').trim(),
    };

    const userId = await requireCurrentUserId();
    const { id: _localId, ...appointmentData } = newItem;
    const { data, error } = await supabase.from('citas').insert([{ user_id: userId, ...appointmentData }]).select().single();
    if (error) throw new Error(`No se pudo guardar la cita en la base de datos: ${error.message}`);
    Object.assign(newItem, data);

    memoryState = {
        ...memoryState,
        appointments: [newItem, ...(memoryState.appointments || [])],
    };
    writeLocalStorage(memoryState);
    notifyListeners();
    return newItem;
}

export async function updateAppointmentStatus(id, estado) {
    await getStoreState();
    const { error } = await supabase.from('citas').update({ estado }).eq('id', id);
    if (error) throw new Error(`No se pudo actualizar la cita: ${error.message}`);
    memoryState = {
        ...memoryState,
        appointments: (memoryState.appointments || []).map((a) =>
            a.id === id ? { ...a, estado } : a
        ),
    };
    writeLocalStorage(memoryState);
    notifyListeners();
}

export async function deleteAppointment(id) {
    await getStoreState();
    const { error } = await supabase.from('citas').delete().eq('id', id);
    if (error) throw new Error(`No se pudo eliminar la cita: ${error.message}`);
    memoryState = {
        ...memoryState,
        appointments: (memoryState.appointments || []).filter((a) => a.id !== id),
    };
    writeLocalStorage(memoryState);
    notifyListeners();
}

export async function addWorkSession(session) {
    const prevState = await getStoreState();
    const userId = await requireCurrentUserId();
    const { data, error } = await supabase.from('jornadas_trabajo').insert([{
        user_id: userId,
        fecha: session.fecha,
        hora_inicio: session.hora_inicio,
        hora_fin: session.hora_fin,
        precio_hora: session.precio_hora,
        ingreso_generado: session.ingreso_generado,
        datos: session,
    }]).select().single();
    if (error) throw new Error(`No se pudo guardar la jornada en la base de datos: ${error.message}`);
    const newItem = { ...(data.datos || {}), ...data };

    const nextState = {
        ...memoryState,
        workSessions: [newItem, ...memoryState.workSessions],
    };
    memoryState = nextState;
    writeLocalStorage(memoryState);
    armWorkCompletionNotification();
    notifyListeners();
    checkGoalCompletionTransition(prevState, nextState);
    return newItem;
}

export async function deleteWorkSession(id) {
    await getStoreState();
    const { data: removed, error } = await supabase.from('jornadas_trabajo').delete().eq('id', id).select('id');
    if (error) throw new Error(`No se pudo eliminar la jornada: ${error.message}`);
    if (!removed?.length) throw new Error('La base de datos no eliminó la jornada (sin permiso o ya no existe). Recarga la app e inténtalo de nuevo.');
    memoryState = {
        ...memoryState,
        workSessions: memoryState.workSessions.filter((w) => w.id !== id),
    };
    writeLocalStorage(memoryState);
    armWorkCompletionNotification();
    notifyListeners();
}

export async function addTransaction(tx) {
    const prevState = await getStoreState();
    const userId = await requireCurrentUserId();
    const { data, error } = await supabase.from('transacciones_economicas').insert([{ user_id: userId, ...tx }]).select().single();
    if (error) throw new Error(`No se pudo guardar el movimiento en la base de datos: ${error.message}`);
    const newItem = data;

    const nextState = {
        ...memoryState,
        transactions: [newItem, ...memoryState.transactions],
    };
    memoryState = nextState;
    writeLocalStorage(memoryState);
    notifyListeners();
    checkGoalCompletionTransition(prevState, nextState);
    return newItem;
}

export async function deleteTransaction(id) {
    await getStoreState();
    const tx = memoryState.transactions.find((t) => t.id === id);
    const { error } = await supabase.from('transacciones_economicas').delete().eq('id', id);
    if (error) throw new Error(`No se pudo eliminar el movimiento: ${error.message}`);
    // Ingreso de nómina: devuelve las jornadas liquidadas a 'Generado' restaurando la marca anterior
    const isSettlement = tx?.es_liquidacion && tx.liquidacion_hasta
        && memoryState.profile?.jornadas_liquidadas_hasta === tx.liquidacion_hasta;
    memoryState = {
        ...memoryState,
        transactions: memoryState.transactions.filter((t) => t.id !== id),
    };
    writeLocalStorage(memoryState);
    notifyListeners();
    if (isSettlement) await updateProfileAndGoals({ jornadas_liquidadas_hasta: tx.liquidacion_previa || '' });
}

// Saldo disponible real: saldo base (a fecha `saldo_mes`) + balance de todos los movimientos desde entonces
export function getSaldoReal(state) {
    const profile = state?.profile || {};
    const base = Number(profile.saldo_disponible) || 0;
    const startStr = profile.saldo_mes || getBalanceCycleRange(profile).startStr;
    const endStr = localDateString(new Date());
    const { economy } = computePeriodMetrics(state, { startStr, endStr, label: 'Saldo' });
    return Math.round((base + economy.netBalance) * 100) / 100;
}

// Ancla el saldo base al mes actual la primera vez
export async function rollSaldoDisponible() {
    const state = await getStoreState();
    // Autocorrección: marca de liquidación sin ningún ingreso de nómina que la respalde (borrado antes de la reversión automática)
    const until = state.profile?.jornadas_liquidadas_hasta;
    const hasSettlementTx = (state.transactions || []).some((t) => t.es_liquidacion
        || (t.tipo === 'ingreso' && t.descripcion === 'Liquidación de jornadas generadas'));
    if (until && !hasSettlementTx) await updateProfileAndGoals({ jornadas_liquidadas_hasta: '' });
    const cycleStart = getBalanceCycleRange(state.profile).startStr;
    const ref = state.profile?.saldo_mes;
    if (!ref || ref.length !== 10 || ref > cycleStart) return updateProfileAndGoals({ saldo_mes: cycleStart });
    return state.profile;
}

// Modo nómina: convierte lo 'Generado' en un ingreso real (Cobrado) a fecha de hoy
export async function settleGeneratedWork() {
    const state = await getStoreState();
    const today = localDateString(new Date());
    const back = new Date();
    back.setDate(back.getDate() - 62);
    const lastSettled = state.profile?.jornadas_liquidadas_hasta;
    const startStr = lastSettled && lastSettled >= localDateString(back) ? lastSettled : localDateString(back);
    const { economy } = computePeriodMetrics(state, { startStr, endStr: today, label: 'Pendiente' });
    const amount = economy.generatedIncome;
    if (!(amount > 0)) return 0;
    await addTransaction({
        fecha: today,
        tipo: 'ingreso',
        cantidad: amount,
        categoria: 'Nómina',
        descripcion: 'Liquidación de jornadas generadas',
        es_liquidacion: true,
        liquidacion_previa: lastSettled || null,
        liquidacion_hasta: today,
    });
    await updateProfileAndGoals({ jornadas_liquidadas_hasta: today });
    return amount;
}

export async function addMealRecord(meal) {
    const prevState = await getStoreState();
    const fecha = meal.fecha || getTodayStr();
    const newItem = {
        id: null,
        fecha,
        hora: meal.hora,
        tipo_comida: meal.tipo_comida || 'Otros/Snack',
        nombre_personalizado: meal.nombre_personalizado,
        alimentos: meal.alimentos,
    };

    const userId = await requireCurrentUserId();
    const { data: regDiario, error: dailyError } = await supabase.from('registros_diarios')
        .upsert([{ user_id: userId, fecha }], { onConflict: 'user_id,fecha' })
        .select('id')
        .single();
    if (dailyError) throw new Error(`No se pudo guardar el registro diario: ${dailyError.message}`);
    const { data: inserted, error } = await supabase.from('ingestas').insert([{
        registro_diario_id: regDiario.id,
        hora: meal.hora,
        tipo_comida: meal.tipo_comida || 'Otros/Snack',
        nombre_personalizado: meal.nombre_personalizado,
        alimentos: meal.alimentos,
    }]).select().single();
    if (error) throw new Error(`No se pudo guardar la comida en la base de datos: ${error.message}`);
    Object.assign(newItem, inserted, { fecha });

    const nextState = {
        ...memoryState,
        meals: [newItem, ...memoryState.meals],
    };
    memoryState = nextState;
    writeLocalStorage(memoryState);
    notifyListeners();
    checkGoalCompletionTransition(prevState, nextState);
    return newItem;
}

export async function deleteMealRecord(id) {
    await getStoreState();
    const { error } = await supabase.from('ingestas').delete().eq('id', id);
    if (error) throw new Error(`No se pudo eliminar la comida: ${error.message}`);
    memoryState = {
        ...memoryState,
        meals: memoryState.meals.filter((m) => m.id !== id),
    };
    writeLocalStorage(memoryState);
    notifyListeners();
}

export async function removeFoodFromMeal(id, foodIndex) {
    await getStoreState();
    const meal = (memoryState.meals || []).find((m) => m.id === id);
    if (!meal) return;
    const remaining = (meal.alimentos || []).filter((_, i) => i !== foodIndex);
    if (remaining.length === 0) return deleteMealRecord(id);
    const { error } = await supabase.from('ingestas').update({ alimentos: remaining }).eq('id', id);
    if (error) throw new Error(`No se pudo actualizar la comida: ${error.message}`);
    memoryState = { ...memoryState, meals: memoryState.meals.map((m) => (m.id === id ? { ...m, alimentos: remaining } : m)) };
    writeLocalStorage(memoryState);
    notifyListeners();
}

export async function addWorkoutRecord(workout, seriesList = [], exercisesDetail = []) {
    const prevState = await getStoreState();
    const userId = await requireCurrentUserId();
    const { data: insertedWorkout, error: workoutError } = await supabase.from('entrenamientos').insert([{
        user_id: userId,
        fecha: workout.fecha,
        hora_inicio: workout.hora_inicio,
        duracion_minutos: workout.duracion_minutos,
        gasto_calorico: workout.gasto_calorico,
        tipo_entrenamiento: workout.tipo_entrenamiento,
        tonelaje: workout.tonelaje || 0,
        series_totales: workout.series_totales || 0,
        ejercicios_detalle: exercisesDetail,
    }]).select().single();
    if (workoutError) throw new Error(`No se pudo guardar el entrenamiento en la base de datos: ${workoutError.message}`);
    if (seriesList.length > 0) {
        const payload = seriesList.map((series) => ({ ...series, entrenamiento_id: insertedWorkout.id }));
        const { error: seriesError } = await supabase.from('series_entrenamiento').insert(payload);
        if (seriesError) {
            await supabase.from('entrenamientos').delete().eq('id', insertedWorkout.id);
            throw new Error(`No se pudieron guardar las series: ${seriesError.message}`);
        }
    }
    const newItem = { ...insertedWorkout, ejercicios_detalle: exercisesDetail };

    const nextState = {
        ...memoryState,
        workouts: [newItem, ...memoryState.workouts],
    };
    memoryState = nextState;
    writeLocalStorage(memoryState);
    notifyListeners();
    checkGoalCompletionTransition(prevState, nextState);
    return newItem;
}

export async function attachWorkoutPhoto(workoutId, uri) {
    await getStoreState();
    const userId = await requireCurrentUserId();
    const path = `${userId}/${workoutId}-${Date.now()}.jpg`;
    const buffer = await (await fetch(uri)).arrayBuffer();
    const { error: uploadError } = await supabase.storage.from('progreso').upload(path, buffer, { contentType: 'image/jpeg' });
    if (uploadError) throw new Error(`No se pudo subir la foto: ${uploadError.message}`);
    const { error } = await supabase.from('entrenamientos').update({ foto_path: path }).eq('id', workoutId);
    if (error) throw new Error(`No se pudo vincular la foto: ${error.message}`);
    memoryState = { ...memoryState, workouts: memoryState.workouts.map((w) => (w.id === workoutId ? { ...w, foto_path: path } : w)) };
    writeLocalStorage(memoryState);
    notifyListeners();
    return path;
}

export async function getProgressPhotoUrls(paths = []) {
    if (!paths.length) return {};
    const { data, error } = await supabase.storage.from('progreso').createSignedUrls(paths, 3600);
    if (error) throw new Error(`No se pudieron cargar las fotos: ${error.message}`);
    return Object.fromEntries((data || []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
}

export async function deleteWorkoutRecord(id) {
    await getStoreState();
    const photo = (memoryState.workouts || []).find((w) => w.id === id)?.foto_path;
    if (photo) await supabase.storage.from('progreso').remove([photo]);
    const { error } = await supabase.from('entrenamientos').delete().eq('id', id);
    if (error) throw new Error(`No se pudo eliminar el entrenamiento: ${error.message}`);
    memoryState = { ...memoryState, workouts: (memoryState.workouts || []).filter((workout) => workout.id !== id) };
    writeLocalStorage(memoryState);
    notifyListeners();
}

export async function clearAllLocalData() {
    memoryState = {
        profile: { ...memoryState?.profile },
        customFoods: [],
        appointments: [],
        workSessions: [],
        transactions: [],
        meals: [],
        workouts: [],
    };
    writeLocalStorage(memoryState);
    notifyListeners();
    return memoryState;
}

// Ciclo del balance neto: mes natural o ciclo de nómina (día de cobro configurable)
export function getBalanceCycleRange(profile = {}, now = new Date()) {
    const y = now.getFullYear();
    const m = now.getMonth();
    if (profile?.ciclo_balance === 'nomina') {
        const day = Math.min(28, Math.max(1, parseInt(profile.dia_nomina, 10) || 25));
        const start = new Date(y, now.getDate() >= day ? m : m - 1, day);
        const end = new Date(start.getFullYear(), start.getMonth() + 1, day - 1);
        return { startStr: localDateString(start), endStr: localDateString(end), label: `Ciclo de nómina (día ${day})` };
    }
    return {
        startStr: localDateString(new Date(y, m, 1)),
        endStr: localDateString(new Date(y, m + 1, 0)),
        label: 'Mes natural',
    };
}

// 'Generado' = jornada acumulada pendiente de cobro (modo nómina); 'Cobrado' en el resto
export function getWorkPayStatus(profile = {}, fecha) {
    if (profile?.cobro_jornada !== 'nomina') return 'Cobrado';
    const until = profile?.jornadas_liquidadas_hasta;
    return until && String(fecha) <= until ? 'Cobrado' : 'Generado';
}

// Cálculo de rangos de fecha según periodo: 'diario' | 'semanal' | 'mensual' | 'anual'
export function getDateRangeForPeriod(period) {
    if (period && typeof period === 'object' && period.startStr && period.endStr) {
        return {
            startStr: period.startStr,
            endStr: period.endStr,
            label: period.label || `${period.startStr} – ${period.endStr}`,
        };
    }
    const now = new Date();
    const todayStr = localDateString(now);

    if (period === 'diario') {
        return { startStr: todayStr, endStr: todayStr, label: 'Hoy' };
    }

    if (period === 'semanal') {
        const day = now.getDay() === 0 ? 6 : now.getDay() - 1;
        const start = new Date(now);
        start.setDate(now.getDate() - day);
        return { startStr: localDateString(start), endStr: todayStr, label: 'Esta semana' };
    }

    if (period === 'mensual') {
        const start = new Date(now.getFullYear(), now.getMonth(), 1);
        return { startStr: localDateString(start), endStr: todayStr, label: 'Este mes' };
    }

    const start = new Date(now.getFullYear(), 0, 1);
    return { startStr: localDateString(start), endStr: todayStr, label: `Año ${now.getFullYear()}` };
}

function getDateOnly(dateOrIso) {
    if (!dateOrIso) return '';
    const raw = String(dateOrIso);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    const parsed = new Date(raw);
    return Number.isFinite(parsed.getTime()) ? localDateString(parsed) : raw.split('T')[0];
}

function getWorkSessionEndTimestamp(session) {
    const dateMatch = String(session?.fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const startTime = String(session?.turno1_inicio || '').match(/^(\d{2}):(\d{2})/);
    const endTime = String(session?.[session?.jornada_partida && session?.turno2_fin ? 'turno2_fin' : 'turno1_fin'] || '').match(/^(\d{2}):(\d{2})/);
    if (dateMatch && endTime) {
        const [, year, month, day] = dateMatch.map(Number);
        const [, endHour, endMinute] = endTime.map(Number);
        const endAt = new Date(year, month - 1, day, endHour, endMinute, 0, 0);
        if (startTime) {
            const [, startHour, startMinute] = startTime.map(Number);
            if (endHour * 60 + endMinute < startHour * 60 + startMinute) endAt.setDate(endAt.getDate() + 1);
        }
        return endAt.getTime();
    }
    const parsedEnd = session?.hora_fin ? new Date(session.hora_fin).getTime() : NaN;
    return Number.isFinite(parsedEnd) ? parsedEnd : null;
}

export function hasWorkSessionEnded(session, now = new Date()) {
    const endAt = getWorkSessionEndTimestamp(session);
    const nowTime = now instanceof Date ? now.getTime() : Number(now);
    return endAt != null && Number.isFinite(nowTime) && endAt <= nowTime;
}

function armWorkCompletionNotification() {
    if (workCompletionTimer) clearTimeout(workCompletionTimer);
    workCompletionTimer = null;
    const now = Date.now();
    const recordedEnd = (memoryState?.workSessions || [])
        .map(getWorkSessionEndTimestamp)
        .filter((timestamp) => timestamp != null && timestamp > now)
        .sort((a, b) => a - b)[0];
    const scheduledEnds = [];
    const profile = memoryState?.profile || {};
    const schedule = profile.horario_semanal || {};
    const dayKeys = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
    const daysOff = new Set((profile.dias_no_laborables || []).map((item) => typeof item === 'string' ? item : item?.fecha).filter(Boolean));
    const recordedDates = new Set((memoryState?.workSessions || []).map((session) => getDateOnly(session.fecha || session.hora_inicio)));
    for (let offset = 0; offset < 8; offset += 1) {
        const day = new Date();
        day.setDate(day.getDate() + offset);
        const date = localDateString(day);
        if (recordedDates.has(date) || daysOff.has(date)) continue;
        const ranges = schedule[dayKeys[day.getDay()]] || [];
        ranges.forEach((range) => {
            const match = String(range?.fin || '').match(/^(\d{2}):(\d{2})$/);
            if (!match) return;
            const end = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(match[1]), Number(match[2]));
            if (range.inicio && range.fin < range.inicio) end.setDate(end.getDate() + 1);
            if (end.getTime() > now) scheduledEnds.push(end.getTime());
        });
    }
    const nextEnd = [recordedEnd, ...scheduledEnds].filter((value) => value != null).sort((a, b) => a - b)[0];
    if (!nextEnd) return;
    const maxTimeout = 2_147_000_000;
    workCompletionTimer = setTimeout(() => {
        workCompletionTimer = null;
        notifyListeners();
        armWorkCompletionNotification();
    }, Math.min(maxTimeout, Math.max(50, nextEnd - now + 50)));
}

// Motor de métricas por periodo ('diario' | 'semanal' | 'mensual' | 'anual')
export function computePeriodMetrics(state, period = 'diario') {
    if (!state) return null;
    const { startStr, endStr, label } = period === 'balance'
        ? getBalanceCycleRange(state.profile)
        : getDateRangeForPeriod(period);
    const inRange = (d) => {
        const day = getDateOnly(d);
        return day >= startStr && day <= endStr;
    };

    // A work entry can be added in advance. Count its hours and income only
    // once its recorded final shift time has actually passed.
    const filteredWork = (state.workSessions || []).filter((w) =>
        inRange(w.fecha || w.hora_inicio) && hasWorkSessionEnded(w)
    );
    const scheduledWork = getCompletedScheduledWork(state, startStr, endStr);
    const scheduledRecords = scheduledWork.map((day) => {
        const date = new Date(`${day.fecha}T12:00:00`);
        const dayKey = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'][date.getDay()];
        const ranges = state.profile?.horario_semanal?.[dayKey] || [];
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
            precio_hora: Number(state.profile?.precio_hora) || 0,
            ingreso_generado: day.ingreso,
            horarioAutomatico: true,
        };
    });
    const filteredTx = (state.transactions || []).filter((t) => inRange(t.fecha));
    const filteredMeals = (state.meals || []).filter((m) => inRange(m.fecha));
    const filteredWorkouts = (state.workouts || []).filter((w) => inRange(w.fecha));

    // Trabajo (ordinarias, extra y descansos)
    let workHours = 0;
    let ordinaryHours = 0;
    let overtimeHours = 0;
    let breakMinutes = 0;
    let workIncome = 0;
    let generatedIncome = 0; // acumulado pendiente de nómina
    let settledWorkIncome = 0; // ya liquidado: figura como ingreso en su transacción
    let splitShiftCount = 0;

    filteredWork.forEach((w) => {
        const breakMin = Number(w.descanso_minutos) || 0;
        breakMinutes += breakMin;
        if (w.jornada_partida) splitShiftCount += 1;

        if (w.horas_ordinarias !== undefined || w.horas_extra !== undefined) {
            const ord = Number(w.horas_ordinarias) || 0;
            const ext = Number(w.horas_extra) || 0;
            ordinaryHours += ord;
            overtimeHours += ext;
            workHours += ord + ext;
        } else if (w.hora_inicio && w.hora_fin) {
            const diff = new Date(w.hora_fin) - new Date(w.hora_inicio);
            const rawHours = Math.max(0, diff / 3600000);
            const netHours = Math.max(0, rawHours - breakMin / 60);
            ordinaryHours += netHours;
            workHours += netHours;
        }
        const income = Number(w.ingreso_generado) || 0;
        workIncome += income;
        if (getWorkPayStatus(state.profile, getDateOnly(w.fecha || w.hora_inicio)) === 'Generado') generatedIncome += income;
        else if (state.profile?.cobro_jornada === 'nomina') settledWorkIncome += income;
    });
    scheduledWork.forEach((day) => {
        workHours += day.horas;
        ordinaryHours += day.horas;
        workIncome += day.ingreso;
        if (getWorkPayStatus(state.profile, day.fecha) === 'Generado') generatedIncome += day.ingreso;
        else if (state.profile?.cobro_jornada === 'nomina') settledWorkIncome += day.ingreso;
    });
    splitShiftCount += scheduledRecords.filter((session) => session.jornada_partida).length;

    // Economía
    let extraIncome = 0;
    let expenses = 0;
    let foodExpenses = 0;
    const expensesByCategory = {};

    filteredTx.forEach((tx) => {
        const amt = Number(tx.cantidad) || 0;
        if (tx.tipo?.toLowerCase() === 'ingreso') {
            extraIncome += amt;
        } else {
            expenses += amt;
            const cat = tx.categoria || 'General';
            expensesByCategory[cat] = (expensesByCategory[cat] || 0) + amt;
            if (cat.toLowerCase().includes('aliment')) {
                foodExpenses += amt;
            }
        }
    });

    const realWorkIncome = workIncome - generatedIncome - settledWorkIncome;
    const totalIncome = realWorkIncome + extraIncome;
    const netBalance = totalIncome - expenses;
    const savingsRate = totalIncome > 0 ? Math.round((netBalance / totalIncome) * 100) : 0;

    // Nutrición
    let caloriesIn = 0;
    let protein = 0;
    let carbs = 0;
    let fats = 0;
    const foodFrequency = {};

    filteredMeals.forEach((m) => {
        const list = Array.isArray(m.alimentos) ? m.alimentos : [];
        list.forEach((item) => {
            caloriesIn += Number(item.kcal || item.kcal_totales || 0);
            protein += Number(item.proteina || 0);
            carbs += Number(item.carbohidratos || 0);
            fats += Number(item.grasas || 0);
            if (item.nombre) {
                foodFrequency[item.nombre] = (foodFrequency[item.nombre] || 0) + 1;
            }
        });
    });

    const macroKcal = protein * 4 + carbs * 4 + fats * 9;
    const proteinPct = macroKcal > 0 ? Math.round(((protein * 4) / macroKcal) * 100) : 0;
    const carbsPct = macroKcal > 0 ? Math.round(((carbs * 4) / macroKcal) * 100) : 0;
    const fatsPct = macroKcal > 0 ? Math.max(0, 100 - proteinPct - carbsPct) : 0;

    // Entrenamiento
    let caloriesBurned = 0;
    let calorieRecordsCount = 0;
    let totalMinutes = 0;
    let totalTonnage = 0;
    let totalSets = 0;
    const muscleCounts = {};

    filteredWorkouts.forEach((w) => {
        if (w.gasto_calorico != null) {
            caloriesBurned += Number(w.gasto_calorico) || 0;
            calorieRecordsCount += 1;
        }
        totalMinutes += Number(w.duracion_minutos) || 0;
        totalTonnage += Number(w.tonelaje) || 0;
        totalSets += Number(w.series_totales) || 0;
        if (Array.isArray(w.ejercicios_detalle)) {
            w.ejercicios_detalle.forEach((ex) => {
                const grp = ex.grupo_muscular || 'General';
                muscleCounts[grp] = (muscleCounts[grp] || 0) + (Array.isArray(ex.series) ? ex.series.length : 1);
            });
        }
    });

    return {
        period,
        label,
        startStr,
        endStr,
        records: {
            work: [...filteredWork, ...scheduledRecords],
            transactions: filteredTx,
            meals: filteredMeals,
            workouts: filteredWorkouts,
        },
        work: {
            hours: Number(workHours.toFixed(1)),
            ordinaryHours: Number(ordinaryHours.toFixed(1)),
            overtimeHours: Number(overtimeHours.toFixed(1)),
            breakMinutes: Math.round(breakMinutes),
            splitShiftCount,
            income: Math.round(workIncome),
            effectiveHourlyRate: workHours > 0 ? Math.round(workIncome / workHours) : 0,
            sessionsCount: filteredWork.length + scheduledRecords.length,
        },
        economy: {
            totalIncome: Math.round(totalIncome),
            workIncome: Math.round(realWorkIncome),
            generatedIncome: Math.round(generatedIncome),
            extraIncome: Math.round(extraIncome),
            expenses: Math.round(expenses),
            foodExpenses: Math.round(foodExpenses),
            expensesByCategory,
            netBalance: Math.round(netBalance),
            savingsRate,
        },
        health: {
            caloriesIn: Math.round(caloriesIn),
            protein: Math.round(protein),
            carbs: Math.round(carbs),
            fats: Math.round(fats),
            proteinPct,
            carbsPct,
            fatsPct,
            mealsCount: filteredMeals.length,
            foodFrequency,
        },
        training: {
            sessionsCount: filteredWorkouts.length,
            caloriesBurned: calorieRecordsCount > 0 ? Math.round(caloriesBurned) : null,
            calorieRecordsCount,
            totalMinutes,
            totalTonnage: Math.round(totalTonnage),
            avgTonnage: filteredWorkouts.length > 0 ? Math.round(totalTonnage / filteredWorkouts.length) : 0,
            totalSets,
            muscleCounts,
        },
    };
}

// Evaluar objetivos activos y generar anillos + consejos humanos
export function evaluateGoalsAndAdvice(state) {
    if (!state) return { goals: [], advice: [], completedCount: 0 };

    const todayMetrics = computePeriodMetrics(state, 'diario');
    const weekMetrics = computePeriodMetrics(state, 'semanal');
    const monthMetrics = computePeriodMetrics(state, 'balance');
    const p = state.profile || {};

    const goals = [];
    const advice = [];

    // 1. Objetivo calórico diario
    if (Number(p.objetivo_calorico_diario) > 0) {
        const target = Number(p.objetivo_calorico_diario) + (todayMetrics.training.caloriesBurned || 0);
        const current = todayMetrics.health.caloriesIn;
        const pct = Math.round((current / target) * 100);

        goals.push({
            id: 'goal-calories',
            profileField: 'objetivo_calorico_diario',
            title: 'Calorías hoy',
            current,
            target,
            unit: 'kcal',
            progress: pct,
            completed: current >= target,
            color: '#F59E0B',
        });

        if (current >= target) {
            advice.push({
                id: 'adv-cal-done',
                type: 'completed',
                title: 'Objetivo calórico cubierto',
                message: 'Tu aporte energético de hoy ya está cubierto teniendo en cuenta tu entrenamiento. Prioriza hidratación y buen descanso esta noche.',
            });
        } else {
            const left = target - current;
            advice.push({
                id: 'adv-cal-help',
                type: 'help',
                title: `Te faltan ${left} kcal hoy`,
                message: todayMetrics.health.protein < 110
                    ? `Como entrenador te recomiendo priorizar proteína en tu próxima ingesta (${todayMetrics.health.protein}g acumulados): pollo, ternera o huevos.`
                    : `Vas sólido en proteína (${todayMetrics.health.protein}g). Completa las ${left} kcal restantes con carbohidratos limpios como arroz, patata o fruta.`,
            });
        }
    }

    // 2. Objetivo de horas semanales
    if (Number(p.objetivo_horas_semanales) > 0) {
        const target = Number(p.objetivo_horas_semanales);
        const current = weekMetrics.work.hours;
        const pct = Math.round((current / target) * 100);
        const completed = current >= target;

        goals.push({
            id: 'goal-work',
            profileField: 'objetivo_horas_semanales',
            title: 'Trabajo semanal',
            current,
            target,
            unit: 'h',
            progress: pct,
            completed,
            color: '#38BDF8',
        });

        if (completed) {
            advice.push({
                id: 'adv-work-done',
                type: 'completed',
                title: 'Meta semanal de trabajo completada',
                message: `Has alcanzado ${current}h productivas (+${weekMetrics.work.income} €). Como asistente te sugiero proteger tu tiempo libre y evitar horas extra innecesarias.`,
            });
        } else {
            const left = Math.max(0, Number((target - current).toFixed(1)));
            advice.push({
                id: 'adv-work-help',
                type: 'help',
                title: `${left}h para tu objetivo semanal`,
                message: `Llevas ${current}h netas (${weekMetrics.work.overtimeHours}h extra) y ${weekMetrics.work.income} € generados. Bloquea tramos continuos de foco y respeta pausas de 15 min.`,
            });
        }
    }

    // 3. Objetivo de ahorro mensual
    if (Number(p.objetivo_ahorro_mensual) > 0) {
        const target = Number(p.objetivo_ahorro_mensual);
        const current = monthMetrics.economy.netBalance;
        const pct = Math.max(0, Math.round((current / target) * 100));
        const completed = current >= target;

        goals.push({
            id: 'goal-savings',
            profileField: 'objetivo_ahorro_mensual',
            title: 'Ahorro del ciclo',
            current,
            target,
            unit: '€',
            progress: pct,
            completed,
            color: '#34D399',
        });

        if (completed) {
            advice.push({
                id: 'adv-sav-done',
                type: 'completed',
                title: 'Objetivo de ahorro conseguido',
                message: `Tu balance neto del mes (${current} €) supera tu meta de ${target} €. Reserva ese excedente antes de cerrar el mes.`,
            });
        } else if (monthMetrics.economy.expenses > monthMetrics.economy.totalIncome * 0.6) {
            advice.push({
                id: 'adv-sav-help',
                type: 'tip',
                title: 'Vigila el margen de ahorro mensual',
                message: `Llevas el ${pct}% de tu meta de ahorro. Recortar pequeños gastos fuera de lo esencial elevará tu tasa del ${monthMetrics.economy.savingsRate}% al objetivo.`,
            });
        }
    }

    // 4. Objetivo de entrenamientos semanales
    if (Number(p.objetivo_entrenos_semanales) > 0) {
        const target = Number(p.objetivo_entrenos_semanales);
        const current = weekMetrics.training.sessionsCount;
        const pct = Math.round((current / target) * 100);
        const completed = current >= target;

        goals.push({
            id: 'goal-workouts',
            profileField: 'objetivo_entrenos_semanales',
            title: 'Entrenos semana',
            current,
            target,
            unit: 'ses.',
            progress: pct,
            completed,
            color: '#FB7185',
        });

        if (completed) {
            advice.push({
                id: 'adv-wko-done',
                type: 'completed',
                title: 'Rutina semanal completada',
                message: `¡${current} sesiones completadas esta semana! Mantén al menos 7-8h de sueño para consolidar tus ganancias de fuerza.`,
            });
        }
    }

    const pendingAppts = (state.appointments || []).filter((a) => a.estado === 'pendiente').length;
    advice.push({
        id: 'adv-org-summary',
        type: 'summary',
        title: 'Nota de tu asistente personal',
        message: `Esta semana sumas ${weekMetrics.work.hours}h de jornada, ${weekMetrics.training.sessionsCount} entrenamientos y ${pendingAppts} cita(s) pendiente(s) en agenda.`,
    });

    const completedCount = goals.filter((g) => g.completed).length;
    return { goals, advice, completedCount };
}

// Análisis experto profundo por categoría (Entrenador Personal + Asistente Personal)
export function generateCategoryAnalysis(state, period = 'semanal', category = 'general') {
    const m = computePeriodMetrics(state, period);
    const p = state?.profile || {};
    const name = p.nombre ? p.nombre.split(' ')[0] : '';
    const greet = name ? `${name}, ` : '';
    const today = getTodayStr();
    const pendingAppts = (state?.appointments || []).filter((a) => a.estado === 'pendiente');
    const forgottenAppts = (state?.appointments || []).filter((a) => a.estado === 'olvidada');

    if (category === 'training') {
        const topMuscle = Object.entries(m.training.muscleGroups || m.training.muscleCounts || {}).sort((a, b) => b[1] - a[1])[0];
        const cards = [
            {
                id: 'tr-coach-1',
                role: 'Entrenador Personal',
                tone: m.training.sessionsCount > 0 ? 'success' : 'focus',
                title: m.training.sessionsCount > 0 ? 'Lectura de carga y estímulo' : 'Sin sesiones registradas aún',
                message: m.training.sessionsCount > 0
                    ? `${greet}acumulas ${m.training.sessionsCount} sesiones (${m.training.totalMinutes} min totales) con un volumen medio de ${m.training.avgTonnage.toLocaleString()} kg por entreno.${topMuscle ? ` Tu grupo más estimulado es ${topMuscle[0]} (${topMuscle[1]} series).` : ''}`
                    : `${greet}no hay entrenamientos registrados en este periodo (${m.label.toLowerCase()}); no puedo analizar tu carga de entrenamiento.`,
            },
            {
                id: 'tr-coach-2',
                role: 'Entrenador Personal',
                tone: 'tip',
                title: 'Progresión y recuperación',
                message: m.training.totalSets > 0
                    ? `Has registrado ${m.training.totalSets} series efectivas${m.training.caloriesBurned != null ? ` y ${m.training.caloriesBurned} kcal registradas` : '; la app no mide las calorías quemadas'}.`
                    : 'No hay series de entrenamiento registradas en este periodo. Añade una sesión para ver tu progresión.',
            },
            {
                id: 'tr-asst-1',
                role: 'Asistente Personal',
                tone: 'tip',
                title: 'Encaje horario con tu jornada',
                message: m.work.hours > 0
                    ? `Has registrado ${m.work.hours} horas de trabajo en este periodo y ${m.training.sessionsCount} entrenamientos. Elige un horario según tu agenda y preferencias; no hay datos suficientes para recomendar una hora óptima.`
                    : 'No hay horas de trabajo registradas en este periodo.',
            },
        ];

        return {
            title: 'Análisis de Entrenamiento',
            subtitle: `Seguimiento físico · ${m.label}`,
            kpis: [
                { label: 'Sesiones', value: `${m.training.sessionsCount}`, color: '#FB7185' },
                { label: 'Tonelaje', value: `${m.training.totalTonnage.toLocaleString()} kg`, color: '#FAFAFA' },
                { label: 'Media / sesión', value: `${m.training.avgTonnage.toLocaleString()} kg`, color: '#38BDF8' },
                { label: 'Calorías', value: m.training.caloriesBurned == null ? 'Sin medir' : `${m.training.caloriesBurned} kcal`, color: '#F59E0B' },
            ],
            cards,
        };
    }

    if (category === 'diet') {
        const targetPerDay = Number(p.objetivo_calorico_diario) || null;
        const avgMeals = m.health.mealsCount;
        const lowProtein = m.health.proteinPct < 22 && m.health.caloriesIn > 0;
        const cards = [
            {
                id: 'dt-coach-1',
                role: 'Entrenador Personal',
                tone: lowProtein ? 'focus' : 'success',
                title: lowProtein ? 'Refuerza la densidad proteica' : 'Distribución de macronutrientes',
                message: m.health.caloriesIn > 0
                    ? `${greet}tu reparto actual es ${m.health.proteinPct}% proteína (${m.health.protein}g), ${m.health.carbsPct}% carbohidratos (${m.health.carbs}g) y ${m.health.fatsPct}% grasas (${m.health.fats}g). ${lowProtein ? 'Subir la proteína hacia el 25-30% protegerá tu masa muscular mientras entrenas fuerza.' : 'El equilibrio de proteína y energía acompaña muy bien tus cargas de entrenamiento.'}`
                    : `Todavía no hay ingestas registradas en ${m.label.toLowerCase()}. Registrar desayuno y almuerzo te dará visibilidad real de tu energía.`,
            },
            {
                id: 'dt-coach-2',
                role: 'Entrenador Personal',
                tone: 'tip',
                title: 'Ajuste con tu gasto deportivo',
                message: period === 'diario'
                    ? (m.training.caloriesBurned == null
                        ? `La app no mide las calorías del entrenamiento. Has registrado ${m.health.caloriesIn} kcal consumidas${targetPerDay ? ` frente al objetivo configurado de ${targetPerDay} kcal` : ''}.`
                        : `Has registrado ${m.training.caloriesBurned} kcal de gasto. Has consumido ${m.health.caloriesIn} kcal${targetPerDay ? ` frente al objetivo configurado de ${targetPerDay} kcal` : ''}.`)
                    : `Acumulas ${avgMeals} ingestas registradas en ${m.label.toLowerCase()} con un total de ${m.health.caloriesIn.toLocaleString()} kcal.`,
            },
            {
                id: 'dt-asst-1',
                role: 'Asistente Personal',
                tone: 'tip',
                title: 'Coste y eficiencia nutricional',
                message: m.economy.foodExpenses > 0
                    ? `Has destinado ${m.economy.foodExpenses} € a alimentación en este periodo. Planificar la compra semanal de básicos (huevos, carne, arroz, fruta) evita improvisar gastos fuera de casa.`
                    : `Si registras la compra en Economía bajo la categoría Alimentación, cruzaré cuánto te cuesta cada semana mantener tu dieta.`,
            },
        ];

        return {
            title: 'Análisis de Dieta',
            subtitle: `Nutrición y macros · ${m.label}`,
            kpis: [
                { label: 'Calorías', value: `${m.health.caloriesIn.toLocaleString()} kcal`, color: '#F59E0B' },
                { label: 'Proteína', value: `${m.health.protein}g (${m.health.proteinPct}%)`, color: '#38BDF8' },
                { label: 'Carbohidratos', value: `${m.health.carbs}g (${m.health.carbsPct}%)`, color: '#34D399' },
                { label: 'Grasas', value: `${m.health.fats}g (${m.health.fatsPct}%)`, color: '#FB7185' },
            ],
            cards,
        };
    }

    if (category === 'work') {
        const hasOvertime = m.work.overtimeHours > 0;
        const cards = [
            {
                id: 'wk-asst-1',
                role: 'Asistente Personal',
                tone: 'success',
                title: 'Rendimiento horario y tarifa efectiva',
                message: m.work.hours > 0
                    ? `${greet}has trabajado ${m.work.hours}h netas (${m.work.ordinaryHours}h ordinarias y ${m.work.overtimeHours}h extra) generando ${m.work.income} €, a una media efectiva de ${m.work.effectiveHourlyRate} €/h.`
                    : `No hay jornadas registradas en ${m.label.toLowerCase()}. Registra turnos continuos o partidos para medir tu rentabilidad real por hora.`,
            },
            {
                id: 'wk-asst-2',
                role: 'Asistente Personal',
                tone: m.work.breakMinutes < m.work.sessionsCount * 15 ? 'focus' : 'tip',
                title: 'Gestión de descansos y fatiga',
                message: m.work.sessionsCount > 0
                    ? `Sumas ${m.work.breakMinutes} min de descanso registrado entre ${m.work.sessionsCount} jornadas (${m.work.splitShiftCount} partidas). ${hasOvertime ? `Cuidado con las ${m.work.overtimeHours}h extra: asegúrate de compensarlas con sueño.` : 'Mantener pausas claras mejora la concentración del tramo final.'}`
                    : `Usa la pausa del cronómetro en Jornada para descontar automáticamente tus descansos.`,
            },
            {
                id: 'wk-coach-1',
                role: 'Entrenador Personal',
                tone: 'tip',
                title: 'Impacto laboral en tu energía física',
                message: m.work.hours >= 40
                    ? `Con ${m.work.hours}h acumuladas, el estrés cortical puede subir. No te saltes las comidas alrededor del entreno y evita recortar horas de sueño para no frenar tu recuperación.`
                    : `Tu carga de horas deja margen excelente para cumplir con tus sesiones de fuerza sin sobrecarga nerviosa.`,
            },
        ];

        return {
            title: 'Análisis de Jornada',
            subtitle: `Productividad y turnos · ${m.label}`,
            kpis: [
                { label: 'Horas netas', value: `${m.work.hours}h`, color: '#38BDF8' },
                { label: 'Horas extra', value: `${m.work.overtimeHours}h`, color: '#F59E0B' },
                { label: 'Descansos', value: `${m.work.breakMinutes} min`, color: '#A1A1AA' },
                { label: 'Generado', value: `${m.work.income} €`, color: '#34D399' },
            ],
            cards,
        };
    }

    if (category === 'economy') {
        const topExpenseCat = Object.entries(m.economy.expensesByCategory || {}).sort((a, b) => b[1] - a[1])[0];
        const cards = [
            {
                id: 'ec-asst-1',
                role: 'Asistente Personal',
                tone: m.economy.netBalance >= 0 ? 'success' : 'focus',
                title: m.economy.netBalance >= 0 ? 'Flujo de caja positivo' : 'Atención al balance del periodo',
                message: `${greet}tus ingresos totales son ${m.economy.totalIncome} € (${m.economy.workIncome} € de jornada y ${m.economy.extraIncome} € extra) frente a ${m.economy.expenses} € en gastos. Tu tasa de ahorro actual es del ${m.economy.savingsRate}%.`,
            },
            {
                id: 'ec-asst-2',
                role: 'Asistente Personal',
                tone: 'tip',
                title: 'Distribución del gasto',
                message: topExpenseCat
                    ? `Tu mayor partida de gasto en ${m.label.toLowerCase()} es ${topExpenseCat[0]} (${Math.round(topExpenseCat[1])} €).${m.economy.foodExpenses > 0 ? ` Alimentación supone ${m.economy.foodExpenses} € (${m.economy.expenses > 0 ? Math.round((m.economy.foodExpenses / m.economy.expenses) * 100) : 0}% del gasto total).` : ''}`
                    : `No hay gastos anotados en este periodo. Registrar incluso compras pequeñas evita fugas silenciosas.`,
            },
            {
                id: 'ec-coach-1',
                role: 'Entrenador Personal',
                tone: 'tip',
                title: 'Inversión en salud',
                message: `Cada euro bien invertido en comida real de calidad y descanso rinde el doble en rendimiento laboral y físico a medio plazo.`,
            },
        ];

        return {
            title: 'Análisis Económico',
            subtitle: `Balance y liquidez · ${m.label}`,
            kpis: [
                { label: 'Ingresos', value: `${m.economy.totalIncome} €`, color: '#34D399' },
                { label: 'Gastos', value: `${m.economy.expenses} €`, color: '#FB7185' },
                { label: 'Balance neto', value: `${m.economy.netBalance} €`, color: m.economy.netBalance >= 0 ? '#34D399' : '#FB7185' },
                { label: 'Tasa ahorro', value: `${m.economy.savingsRate}%`, color: '#38BDF8' },
            ],
            cards,
        };
    }

    // GENERAL (Visión combinada de Entrenador Personal + Asistente Personal)
    const todayAppts = (state?.appointments || []).filter((a) => a.fecha === today && a.estado === 'pendiente');
    const cards = [
        {
            id: 'gen-coach-1',
            role: 'Entrenador Personal',
            tone: m.training.sessionsCount > 0 ? 'success' : 'focus',
            title: 'Estado físico y combustible',
            message: `${greet}en ${m.label.toLowerCase()} llevas ${m.training.sessionsCount} sesiones (${m.training.totalTonnage.toLocaleString()} kg movidos) y ${m.health.protein}g de proteína registrados. Para valorar si la proteína se ajusta a tu objetivo necesito un objetivo nutricional configurado y tus datos completos.`,
        },
        {
            id: 'gen-asst-1',
            role: 'Asistente Personal',
            tone: m.economy.netBalance >= 0 ? 'success' : 'focus',
            title: 'Pulso de trabajo, finanzas y agenda',
            message: `Has acumulado ${m.work.hours}h productivas (+${m.work.income} €) con un balance neto de ${m.economy.netBalance} €. En tu agenda tienes ${pendingAppts.length} cita(s) pendiente(s)${todayAppts.length > 0 ? ` (${todayAppts.length} hoy)` : ''}${forgottenAppts.length > 0 ? ` y ${forgottenAppts.length} marcada(s) como olvidada(s) para reprogramar` : ''}.`,
        },
        {
            id: 'gen-asst-2',
            role: 'Asistente Personal',
            tone: 'tip',
            title: 'Siguiente palanca recomendada',
            message: m.work.overtimeHours > 3
                ? `Has registrado ${m.work.overtimeHours} horas extra en este periodo.`
                : pendingAppts.length > 0
                    ? `Revisa tu próxima cita "${pendingAppts[0].titulo}" (${pendingAppts[0].fecha} a las ${pendingAppts[0].hora}) y actualiza su estado al terminarla.`
                    : `Todo bajo control. Aprovecha la pestaña de cada categoría arriba si quieres bajar al detalle técnico.`,
        },
    ];

    return {
        title: 'Visión General',
        subtitle: `Diagnóstico integral · ${m.label}`,
        kpis: [
            { label: 'Horas trabajo', value: `${m.work.hours}h`, color: '#38BDF8' },
            { label: 'Balance neto', value: `${m.economy.netBalance} €`, color: m.economy.netBalance >= 0 ? '#34D399' : '#FB7185' },
            { label: 'Energía dieta', value: `${m.health.caloriesIn.toLocaleString()} kcal`, color: '#F59E0B' },
            { label: 'Entrenos', value: `${m.training.sessionsCount} ses.`, color: '#FB7185' },
        ],
        cards,
    };
}
