// Motor de asistente y consultas verificables para Organizator.
// Integra clima Open-Meteo y proveedores de IA configurados por cada usuario.
import { hasWorkSessionEnded } from './dataStore';

const CITIES_COORDINATES = {
    'madrid': { lat: 40.4168, lon: -3.7038, name: 'Madrid' },
    'barcelona': { lat: 41.3851, lon: 2.1734, name: 'Barcelona' },
    'valencia': { lat: 39.4699, lon: -0.3763, name: 'Valencia' },
    'sevilla': { lat: 37.3891, lon: -5.9845, name: 'Sevilla' },
    'zaragoza': { lat: 41.6488, lon: -0.8891, name: 'Zaragoza' },
    'malaga': { lat: 36.7213, lon: -4.4214, name: 'Málaga' },
    'murcia': { lat: 37.9870, lon: -1.1300, name: 'Murcia' },
    'palma': { lat: 39.5696, lon: 2.6502, name: 'Palma' },
    'las palmas': { lat: 28.1235, lon: -15.4363, name: 'Las Palmas' },
    'bilbao': { lat: 43.2630, lon: -2.9350, name: 'Bilbao' },
    'alicante': { lat: 38.3452, lon: -0.4810, name: 'Alicante' },
    'cordoba': { lat: 37.8882, lon: -4.7794, name: 'Córdoba' },
    'valladolid': { lat: 41.6523, lon: -4.7245, name: 'Valladolid' },
    'vigo': { lat: 42.2406, lon: -8.7207, name: 'Vigo' },
    'gijon': { lat: 43.5357, lon: -5.6615, name: 'Gijón' },
    'granada': { lat: 37.1773, lon: -3.5986, name: 'Granada' },
    'coruna': { lat: 43.3623, lon: -8.4115, name: 'A Coruña' },
    'oviedo': { lat: 43.3619, lon: -5.8494, name: 'Oviedo' },
    'santander': { lat: 43.4623, lon: -3.8099, name: 'Santander' },
    'pamplona': { lat: 42.8125, lon: -1.6458, name: 'Pamplona' },
};

export async function getCityCoordinates(cityName) {
    if (!cityName) return null;
    const raw = String(cityName).trim();
    const clean = raw.toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '');

    if (CITIES_COORDINATES[clean]) {
        return CITIES_COORDINATES[clean];
    }

    // Si tiene comas o paréntesis como "Dos Hermanas, Sevilla", extraer el municipio principal
    const primaryName = raw.split(/[,(]/)[0].trim();
    const primaryClean = primaryName.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (CITIES_COORDINATES[primaryClean]) {
        return { ...CITIES_COORDINATES[primaryClean], name: raw };
    }

    // Consulta dinámica a la API de geocodificación gratuita de Open-Meteo
    try {
        const queryTerm = encodeURIComponent(primaryName || raw);
        const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${queryTerm}&count=5&language=es&format=json`;
        const res = await fetch(geoUrl, { headers: { Accept: 'application/json' } });
        if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data.results) && data.results.length > 0) {
                // Priorizar resultado en España si existe
                const match = data.results.find((r) => r.country_code === 'ES') || data.results[0];
                const found = {
                    lat: match.latitude,
                    lon: match.longitude,
                    name: raw,
                };
                CITIES_COORDINATES[clean] = found;
                return found;
            }
        }
    } catch (e) {
        // En caso de fallo de red en geocoding
    }

    return null;
}

function interpretWeatherCode(code) {
    if (code === 0) return { label: 'Despejado', icon: '☀️', isRain: false };
    if ([1, 2].includes(code)) return { label: 'Poco nuboso', icon: '🌤️', isRain: false };
    if (code === 3) return { label: 'Nublado', icon: '☁️', isRain: false };
    if ([45, 48].includes(code)) return { label: 'Niebla', icon: '🌫️', isRain: false };
    if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return { label: 'Lluvia', icon: '🌧️', isRain: true };
    if ([71, 73, 75, 85, 86].includes(code)) return { label: 'Nieve', icon: '❄️', isRain: true };
    if ([95, 96, 99].includes(code)) return { label: 'Tormenta', icon: '⛈️', isRain: true };
    return { label: 'Condición no reconocida', icon: '⛅', isRain: null };
}

// 1. Clima en tiempo real (Open-Meteo)
export async function fetchWeather(cityName = '') {
    const coords = await getCityCoordinates(cityName);
    if (!coords) return { unavailable: true, city: cityName || null };
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,precipitation,weather_code&hourly=temperature_2m,precipitation_probability,weather_code&forecast_days=1&timezone=auto`;
        const res = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();

        const current = data.current || {};
        const weatherInfo = current.weather_code == null ? null : interpretWeatherCode(current.weather_code);

        const hourly = [];
        if (data.hourly && Array.isArray(data.hourly.time)) {
            const times = data.hourly.time;
            const temps = data.hourly.temperature_2m || [];
            const probs = data.hourly.precipitation_probability || [];
            const codes = data.hourly.weather_code || [];

            for (let i = 0; i < times.length; i++) {
                const hourStr = String(times[i]).split('T')[1]?.slice(0, 5) || `${i}:00`;
                const hCode = codes[i] ?? 0;
                hourly.push({
                    time: hourStr,
                    hour: parseInt(hourStr.split(':')[0], 10),
                    temp: temps[i] == null ? null : Math.round(temps[i]),
                    rainProb: probs[i] ?? null,
                    weather: codes[i] == null ? null : interpretWeatherCode(hCode),
                });
            }
        }

        return {
            city: coords.name,
            temp: current.temperature_2m == null ? null : Math.round(current.temperature_2m),
            label: weatherInfo?.label || null,
            icon: weatherInfo?.icon || null,
            isRain: weatherInfo?.isRain ?? null,
            hourly,
        };
    } catch (e) {
        return { unavailable: true, city: coords.name };
    }
}

// No se dispone de una fuente de afluencia real por gimnasio; no se generan porcentajes estimados.

function parseHourSimple(hhmm, fallback) {
    if (!hhmm || !String(hhmm).includes(':')) return fallback;
    const h = parseInt(String(hhmm).split(':')[0], 10);
    return !isNaN(h) && h >= 0 && h <= 23 ? h : fallback;
}

function parseTimeMinutes(value) {
    const match = String(value || '').match(/^(\d{2}):(\d{2})$/);
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    return hour <= 23 && minute <= 59 ? hour * 60 + minute : null;
}

function getAgeFromBirthDate(fechaNacimiento) {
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

// 3. Extracción de datos reales y hábitos del usuario
export function extractUserHabits(storeState) {
    if (!storeState) return null;

    const {
        workSessions = [],
        workouts = [],
        meals = [],
        profile = {},
        appointments = [],
        transactions = [],
    } = storeState;

    const todayStr = new Date().toISOString().split('T')[0];

    // Comidas de hoy
    const todayMeals = meals.filter((m) => m.fecha === todayStr);
    let todayKcal = 0;
    let todayProt = 0;
    let todayCarbs = 0;
    let todayFats = 0;
    const todayFoodNames = [];

    todayMeals.forEach((m) => {
        (Array.isArray(m.alimentos) ? m.alimentos : []).forEach((f) => {
            todayKcal += Number(f.kcal || f.kcal_totales || 0);
            todayProt += Number(f.proteina || 0);
            todayCarbs += Number(f.carbohidratos || 0);
            todayFats += Number(f.grasas || 0);
            if (f.nombre) todayFoodNames.push(`${f.nombre} (${f.gramos}g)`);
        });
    });

    const targetKcal = Number(profile.objetivo_calorico_diario) || null;

    // Entrenamientos
    const recentWorkouts = [...workouts].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const lastWorkout = recentWorkouts[0] || null;

    let daysSinceLastWorkout = 999;
    if (lastWorkout && lastWorkout.fecha) {
        const diffMs = new Date() - new Date(lastWorkout.fecha);
        daysSinceLastWorkout = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    }

    const suggestedMuscle = String(profile.rutina_detalle || '').trim() || null;

    // Jornadas
    const todayWork = workSessions.filter((w) => (w.fecha || '').startsWith(todayStr) && hasWorkSessionEnded(w));
    let todayWorkHrs = 0;
    todayWork.forEach((w) => {
        if (w.horas_ordinarias !== undefined || w.horas_extra !== undefined) {
            todayWorkHrs += (Number(w.horas_ordinarias) || 0) + (Number(w.horas_extra) || 0);
        } else if (w.hora_inicio && w.hora_fin) {
            todayWorkHrs += Math.max(0, (new Date(w.hora_fin) - new Date(w.hora_inicio)) / 3600000);
        }
    });

    // Citas
    const todayAppts = appointments.filter((a) => a.fecha === todayStr && a.estado === 'pendiente');
    const forgottenAppts = appointments.filter((a) => a.estado === 'olvidada');

    // Economía
    const todayTx = transactions.filter((t) => (t.fecha || '').startsWith(todayStr));
    let todayExpenses = 0;
    todayTx.forEach((tx) => {
        if (tx.tipo?.toLowerCase() === 'gasto') todayExpenses += Number(tx.cantidad || 0);
    });

    return {
        nombre: profile.nombre || 'Usuario',
        apellidos: profile.apellidos || '',
        edad: getAgeFromBirthDate(profile.fecha_nacimiento),
        sexo: profile.sexo || null,
        provincia: profile.provincia || '',
        ciudad: profile.ciudad || null,
        gimnasio: profile.gimnasio_nombre || null,
        horarioPreferido: profile.horario_preferido_gym || null,
        nivelActividad: profile.nivel_actividad || null,
        horasSueno: Number(profile.horas_sueno) || null,
        horaDespertar: profile.hora_despertar || null,
        horaDormir: profile.hora_dormir || null,
        prioridadPrincipal: profile.prioridad_principal || null,

        // Trabajo y economía
        situacionLaboral: profile.situacion_laboral || null,
        horarioLaboralInicio: profile.horario_laboral_inicio || null,
        horarioLaboralFin: profile.horario_laboral_fin || null,
        jornadaPartida: !!profile.jornada_partida,
        diasLaborables: profile.dias_laborables || null,
        precioHora: Number(profile.precio_hora) || 0,
        ingresosFijos: Number(profile.ingresos_fijos) || 0,
        gastosFijos: Number(profile.gastos_fijos) || 0,
        saldoDisponible: Number(profile.saldo_disponible) || 0,
        metaAhorroMensual: Number(profile.objetivo_ahorro_mensual) || null,
        presupuestoComidaSemanal: Number(profile.presupuesto_comida_semanal) || 0,

        // Dieta y biometría
        pesoActual: Number(profile.peso_actual) || 0,
        alturaCm: Number(profile.altura_cm) || 0,
        pesoObjetivo: Number(profile.peso_objetivo) || 0,
        comidasAlDia: Number(profile.comidas_al_dia) || null,
        objetivoNutricional: profile.objetivo_nutricional || null,
        tipoDieta: profile.tipo_dieta || null,
        alergias: profile.alergias_intolerancias || '',
        objetivoAguaLitros: Number(profile.objetivo_agua_litros) || null,
        objetivoProt: Number(profile.objetivo_proteina_g) || null,
        objetivoCarbs: Number(profile.objetivo_carbohidratos_g) || null,
        objetivoGrasas: Number(profile.objetivo_grasas_g) || null,

        // Entrenamiento
        deportes: Array.isArray(profile.deportes_practicados) ? profile.deportes_practicados : [],
        nivelExperiencia: profile.nivel_experiencia || null,
        frecuenciaEntrenos: Number(profile.objetivo_entrenos_semanales) || null,
        duracionSesion: Number(profile.duracion_sesion_minutos) || null,
        materialDisponible: profile.material_disponible || null,
        rutinaTipo: profile.rutina_tipo || '',
        rutinaDetalle: profile.rutina_detalle || '',
        recordsPersonales: profile.records_personales || '',
        lesiones: profile.lesiones_limitaciones || '',

        // Actividad hoy
        todayKcal: Math.round(todayKcal),
        todayProt: Math.round(todayProt),
        todayCarbs: Math.round(todayCarbs),
        todayFats: Math.round(todayFats),
        targetKcal,
        todayFoodNames,
        todayMealsCount: todayMeals.length,
        daysSinceLastWorkout,
        lastWorkout,
        suggestedMuscle,
        totalWorkouts: workouts.length,
        todayWorkHrs: Number(todayWorkHrs.toFixed(1)),
        todayWorkCount: todayWork.length,
        todayAppts,
        forgottenAppts,
        todayExpenses,
    };
}

// 4. Calcular Hueco Óptimo de Gimnasio
export function calculateGymRecommendation(storeState, weatherData) {
    const habits = extractUserHabits(storeState);
    const weekday = new Date().toLocaleDateString('es-ES', { weekday: 'long' }).toLowerCase();
    const normalizeDay = (value) => String(value || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const todayRoutine = (storeState?.routines || []).find((routine) =>
        (Array.isArray(routine.dias) ? routine.dias : []).some((day) => normalizeDay(day) === normalizeDay(weekday))
    );
    const now = new Date();
    const currentHour = now.getHours();
    const isWeekend = now.getDay() === 0 || now.getDay() === 6;

    const busyHours = new Set();
    (habits?.todayAppts || []).forEach((a) => {
        if (a.hora && a.hora.includes(':')) {
            busyHours.add(parseInt(a.hora.split(':')[0], 10));
        }
    });

    const workStartHour = parseHourSimple(habits?.horarioLaboralInicio, null);
    const workEndHour = parseHourSimple(habits?.horarioLaboralFin, null);
    const profile = storeState?.profile || {};
    const weeklySchedule = profile.horario_semanal && typeof profile.horario_semanal === 'object' ? profile.horario_semanal : {};
    const weekdayKeys = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
    const todaySchedule = Array.isArray(weeklySchedule[weekdayKeys[now.getDay()]]) ? weeklySchedule[weekdayKeys[now.getDay()]] : [];
    const hasWeeklySchedule = Object.values(weeklySchedule).some((ranges) => Array.isArray(ranges) && ranges.length > 0);
    const hasWorkSchedule = !!profile.horario_laboral_confirmado && (hasWeeklySchedule || (workStartHour !== null && workEndHour !== null && !!habits?.diasLaborables));
    const workDays = normalizeDay(habits?.diasLaborables).toLowerCase();
    const todayName = normalizeDay(weekday);
    const compactDays = workDays.replace(/[\s.]/g, '');
    const isWorkDay = ['l-v', 'lunes-viernes', 'lunesaviernes'].includes(compactDays)
        ? !isWeekend
        : ['l-s', 'lunes-sabado', 'lunesasabado'].includes(compactDays)
            ? now.getDay() !== 0
            : ['l-d', 'lunes-domingo'].includes(compactDays)
                ? true
                : workDays.split(/[,;/]+/).map((day) => day.trim()).includes(todayName);
    const startH = Math.max(6, currentHour);
    const candidateSlots = [];

    for (let h = startH; h <= 22; h++) {
        const slotStart = h * 60;
        const slotEnd = (h + 1) * 60;
        const overlaps = (range) => {
            const start = parseTimeMinutes(range?.inicio);
            const end = parseTimeMinutes(range?.fin);
            return start !== null && end !== null && start < slotEnd && end > slotStart;
        };
        const isDuringWork = hasWorkSchedule && (hasWeeklySchedule
            ? todaySchedule.some(overlaps)
            : isWorkDay && h >= workStartHour && h < workEndHour);
        const isFree = hasWorkSchedule ? !busyHours.has(h) && !isDuringWork : null;
        const hourlyWeather = weatherData?.hourly?.find((item) => item.hour === h) || {
            temp: weatherData?.temp ?? null,
            weather: weatherData?.unavailable ? null : { icon: weatherData?.icon, label: weatherData?.label },
            rainProb: null,
        };

        candidateSlots.push({
            hour: h,
            timeLabel: `${String(h).padStart(2, '0')}:00`,
            temp: hourlyWeather.temp,
            weatherIcon: hourlyWeather.weather?.icon || null,
            weatherLabel: hourlyWeather.weather?.label || null,
            rainProb: hourlyWeather.rainProb,
            isFree,
        });
    }

    const freeSlots = candidateSlots.filter((s) => s.isFree === true);
    let bestSlot = null;

    if (habits?.horarioPreferido === 'mañana') {
        bestSlot = freeSlots.find((s) => s.hour <= 11) || freeSlots[0] || null;
    } else if (habits?.horarioPreferido === 'mediodia') {
        bestSlot = freeSlots.find((s) => s.hour >= 13 && s.hour <= 16) || freeSlots[0] || null;
    } else if (habits?.horarioPreferido === 'noche') {
        bestSlot = freeSlots.find((s) => s.hour >= 21) || freeSlots[0] || null;
    } else {
        bestSlot = freeSlots.find((s) => s.hour >= 19) || freeSlots[0] || null;
    }

    const fuelTip = habits?.targetKcal
        ? `Según las comidas registradas llevas ${habits.todayKcal} kcal de un objetivo de ${habits.targetKcal} kcal.`
        : 'No hay un objetivo calórico configurado; no puedo calcular cuánto te falta.';

    return {
        gymName: habits?.gimnasio || 'Gimnasio no especificado',
        cityName: habits?.ciudad || 'Ubicación no especificada',
        bestSlot,
        suggestedMuscle: habits?.suggestedMuscle || null,
        userRoutine: todayRoutine
            ? `${todayRoutine.nombre}: ${(todayRoutine.ejercicios || []).map((exercise) => exercise.nombre).join(', ')}`
            : String(profile.rutina_detalle || '').trim() || null,
        daysSinceLastWorkout: habits?.daysSinceLastWorkout ?? 1,
        slots: candidateSlots,
        fuelTip,
        crowdAvailability: 'unavailable',
        scheduleAvailability: hasWorkSchedule ? 'available' : 'unavailable',
    };
}

// 5. Briefing Proactivo
export function generateDailyBriefing(storeState, weatherData) {
    const habits = extractUserHabits(storeState);
    const gymRec = calculateGymRecommendation(storeState, weatherData);
    const hour = new Date().getHours();

    let momentLabel = 'Briefing matinal';
    let headline = 'Tu día organizado para máximo rendimiento';
    if (hour >= 12 && hour < 19) {
        momentLabel = 'Seguimiento de tarde';
        headline = 'Momento clave para cerrar jornada y entrenar';
    } else if (hour >= 19) {
        momentLabel = 'Cierre nocturno y balance';
        headline = 'Revisión de resultados y preparación de mañana';
    }

    const apptText = habits.todayAppts.length > 0
        ? `Tienes ${habits.todayAppts.length} cita(s) pendiente(s) hoy (próxima: "${habits.todayAppts[0].titulo}" a las ${habits.todayAppts[0].hora}).`
        : 'Tu agenda no tiene citas pendientes hoy.';

    const weatherText = weatherData && !weatherData.unavailable
        ? `${weatherData.temp ?? 'Temperatura no disponible'}°C ${weatherData.icon || ''} en ${weatherData.city} (${weatherData.label}).`
        : 'No se pudo obtener el clima actual; no se muestra una estimación.';
    const gymAdvice = gymRec.bestSlot
        ? `Según el horario laboral y las citas registradas, tienes una franja libre desde las ${gymRec.bestSlot.timeLabel}. La afluencia del gimnasio no está conectada a una fuente verificable.`
        : 'No encuentro una franja libre posterior en el horario y las citas registradas. La afluencia del gimnasio no está conectada a una fuente verificable.';

    return {
        momentLabel,
        headline,
        weatherText,
        apptText,
        gymAdvice,
        gymRec,
        habits,
    };
}

// 6. Consulta al proveedor elegido por el usuario con contexto verificable
const AI_PROVIDERS = {
    gemini: { label: 'Gemini', model: 'gemini-flash-latest', endpoint: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent' },
    openai: { label: 'OpenAI', model: 'gpt-5.4-mini', endpoint: 'https://api.openai.com/v1/chat/completions' },
    claude: { label: 'Claude Haiku 5.5', model: 'claude-haiku-5-5', endpoint: 'https://api.anthropic.com/v1/messages' },
    deepseek: { label: 'DeepSeek', model: 'deepseek-flash', endpoint: 'https://api.deepseek.com/chat/completions' },
};

export async function readNutritionLabelImage(imageBase64, mimeType = 'image/jpeg', storeState) {
    const providerId = storeState?.profile?.ai_provider || 'gemini';
    const provider = AI_PROVIDERS[providerId] || AI_PROVIDERS.gemini;
    const apiKey = (storeState?.profile?.ai_api_key || (providerId === 'gemini' ? storeState?.profile?.gemini_api_key : '') || '').trim();
    if (!apiKey) throw new Error(`Configura tu clave API de ${provider.label} para leer la etiqueta. También puedes introducir los valores manualmente.`);

    const instruction = 'Transcribe la tabla nutricional visible con cuidado. En etiquetas europeas suele haber columnas por 100 g y por ración: prioriza siempre la columna por 100 g. No mezcles columnas. Devuelve solo JSON válido con este formato: {"name":string|null,"basis":"per_100g"|"per_serving"|"unknown","serving_grams":number|null,"kcal":number|null,"protein_g":number|null,"carbohydrates_g":number|null,"fat_g":number|null}. Usa basis per_100g si leíste la columna por 100 g. Si solo hay valores por ración, usa per_serving e incluye serving_grams solo si está impreso. Si solo aparece energía en kJ, conviértela a kcal dividiendo entre 4.184. Devuelve null si un valor no se ve con claridad; nunca lo adivines. Los números deben ser numéricos, usando punto decimal.';
    const headers = { 'Content-Type': 'application/json' };
    let url = provider.endpoint;
    let body;

    if (providerId === 'gemini') {
        url += `?key=${encodeURIComponent(apiKey)}`;
        body = { contents: [{ role: 'user', parts: [{ text: instruction }, { inline_data: { mime_type: mimeType, data: imageBase64 } }] }], generationConfig: { temperature: 0, maxOutputTokens: 300 } };
    } else if (providerId === 'claude') {
        headers['x-api-key'] = apiKey;
        headers['anthropic-version'] = '2023-06-01';
        headers['anthropic-dangerous-direct-browser-access'] = 'true';
        body = { model: provider.model, max_tokens: 180, output_config: { effort: 'low' }, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: mimeType, data: imageBase64 } }, { type: 'text', text: instruction }] }] };
    } else {
        headers.Authorization = `Bearer ${apiKey}`;
        body = providerId === 'openai'
            ? { model: provider.model, max_completion_tokens: 300, messages: [{ role: 'user', content: [{ type: 'text', text: instruction }, { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } }] }] }
            : { model: provider.model, max_tokens: 300, messages: [{ role: 'user', content: [{ type: 'text', text: instruction }, { type: 'image_url', image_url: { url: `data:${mimeType};base64,${imageBase64}` } }] }] };
    }

    const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
    const result = await response.json();
    if (!response.ok) throw new Error(result?.error?.message || result?.message || `HTTP ${response.status}`);
    const text = providerId === 'gemini'
        ? (result?.candidates?.[0]?.content?.parts || []).map((part) => part.text || '').join('')
        : providerId === 'claude'
            ? (result?.content || []).map((part) => part.text || '').join('')
            : result?.choices?.[0]?.message?.content;
    const match = String(text || '').match(/\{[\s\S]*\}/);
    if (!match) throw new Error('No pude leer una respuesta estructurada de la etiqueta. Introduce los valores manualmente.');
    const parsed = JSON.parse(match[0]);
    const asNumber = (value) => {
        if (value === null || value === undefined || value === '') return null;
        const normalized = typeof value === 'string'
            ? value.trim().replace(/\s/g, '').replace(',', '.')
            : value;
        const number = Number(normalized);
        return Number.isFinite(number) && number >= 0 ? number : null;
    };
    const servingGrams = asNumber(parsed.serving_grams);
    const rawBasis = String(parsed.basis || '').toLowerCase();
    const basis = /100\s*g|per_100g|100g/.test(rawBasis)
        ? 'per_100g'
        : /serving|raci[oó]n/.test(rawBasis)
            ? 'per_serving'
            : 'unknown';
    const convertTo100g = (value) => {
        const amount = asNumber(value);
        if (basis === 'per_100g') return amount;
        if (basis === 'per_serving' && servingGrams > 0 && amount !== null) return amount * 100 / servingGrams;
        return null;
    };
    return {
        nombre: typeof parsed.name === 'string' ? parsed.name.trim() : '',
        kcal_100g: convertTo100g(parsed.kcal),
        proteina_100g: convertTo100g(parsed.protein_g),
        carbohidratos_100g: convertTo100g(parsed.carbohydrates_g),
        grasas_100g: convertTo100g(parsed.fat_g),
        basis,
        servingGrams,
    };
}

export async function askPersonalAssistant(userMessage, storeState, weatherData) {
    const habits = extractUserHabits(storeState);
    const gymRec = calculateGymRecommendation(storeState, weatherData);
    const wantsRoutineAction = /\b(crea|crear|añade|anade|añadir|anadir|guarda|guardar|registra|registrar|haz|hazme|diseña|disena|diseñar|disenar)\b[\s\S]{0,80}\b(rutina|plan de entrenamiento)\b/i.test(userMessage);
    const normalizeText = (value) => String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const query = normalizeText(userMessage);
    const wantsNutrition = /comida|comer|desayun|almorz|cenar|meriend|alimento|dieta|caloria|kcal|proteina|macro|nutricion|peso|adelgazar|engordar|alergia/.test(query);
    const wantsTraining = wantsRoutineAction || /entreno|entrenam|entrenar|ejercicio|rutina|musculo|fuerza|gimnasio|gym|serie|repeticion|torso|pierna/.test(query);
    const wantsFinance = /ahorr|puedo guardar|podria guardar|guardar al mes|reserv|gasto|ingreso|sueldo|dinero|presupuesto|finanza|saldo|economia|economico/.test(query);
    const wantsSchedule = /agenda|cita|horario|hueco|disponible|cuando ir|a que hora/.test(query);
    const wantsWeather = /clima|tiempo|lluvia|temperatura/.test(query);

    const providerId = storeState?.profile?.ai_provider || 'gemini';
    const provider = AI_PROVIDERS[providerId] || AI_PROVIDERS.gemini;
    const apiKey = (storeState?.profile?.ai_api_key || (providerId === 'gemini' ? storeState?.profile?.gemini_api_key : '') || '').trim();

    if (!apiKey) {
        return {
            source: 'config_required',
            text: `Para usar ${provider.label}, selecciona el proveedor y añade tu propia clave API en Configuración.`,
        };
    }

    const now = new Date();
    const today = now.toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const monthTransactions = (storeState?.transactions || []).filter((tx) => String(tx.fecha || '').startsWith(month));
    const monthlyIncome = monthTransactions.filter((tx) => tx.tipo?.toLowerCase() === 'ingreso').reduce((sum, tx) => sum + Number(tx.cantidad || 0), 0);
    const monthlyExpenses = monthTransactions.filter((tx) => tx.tipo?.toLowerCase() === 'gasto').reduce((sum, tx) => sum + Number(tx.cantidad || 0), 0);
    const monthlyWorkIncome = (storeState?.workSessions || [])
        .filter((work) => String(work.fecha || work.hora_inicio || '').startsWith(month) && hasWorkSessionEnded(work))
        .reduce((sum, work) => sum + Number(work.ingreso_generado || 0), 0);
    const userName = [habits.nombre, habits.apellidos].filter(Boolean).join(' ');
    const sections = [
        `Asistente personal de Organizator. Responde en español, breve y directo. Usa solo estos datos; no inventes ni completes ausencias. Si faltan datos, dilo. Usuario: ${userName || 'sin nombre'}. Fecha: ${now.toLocaleDateString('es-ES')}.`,
    ];

    if (wantsNutrition) {
        sections.push(`NUTRICIÓN: ${habits.pesoActual ? `${habits.pesoActual} kg` : 'peso sin registrar'}; objetivo ${habits.pesoObjetivo || 'sin registrar'} kg; meta ${habits.objetivoNutricional || 'sin registrar'}; dieta ${habits.tipoDieta || 'sin indicar'}; alergias ${habits.alergias || 'sin indicar'}. Objetivos: ${habits.targetKcal ?? 'sin configurar'} kcal, proteína ${habits.objetivoProt ?? 'sin configurar'} g, carbohidratos ${habits.objetivoCarbs ?? 'sin configurar'} g, grasas ${habits.objetivoGrasas ?? 'sin configurar'} g. Hoy: ${habits.todayKcal} kcal, ${habits.todayProt} g proteína, ${habits.todayCarbs} g carbohidratos, ${habits.todayFats} g grasas; comidas: ${habits.todayFoodNames.slice(0, 8).join(', ') || 'ninguna registrada'}.`);
    }
    if (wantsTraining) {
        sections.push(`ENTRENAMIENTO: deportes ${habits.deportes.join(', ') || 'sin indicar'}; experiencia ${habits.nivelExperiencia || 'sin indicar'}; lesiones ${habits.lesiones || 'ninguna reportada'}. Rutina registrada: ${gymRec.userRoutine || 'ninguna'}. Último entreno: ${habits.lastWorkout ? `${habits.lastWorkout.tipo_entrenamiento}, ${habits.lastWorkout.fecha}, ${habits.lastWorkout.duracion_minutos} min` : 'ninguno registrado'}. Respeta la rutina del usuario; no deduzcas qué grupo muscular toca.`);
    }
    if (wantsFinance) {
        sections.push(`FINANZAS: ingresos fijos declarados ${habits.ingresosFijos || 'sin dato'} €/mes; gastos fijos ${habits.gastosFijos || 'sin dato'} €/mes; saldo declarado ${habits.saldoDisponible || 'sin dato'} €; meta de ahorro ${habits.metaAhorroMensual || 'sin dato'} €/mes. Jornadas completadas este mes: ${monthlyWorkIncome.toFixed(2)} €. Movimientos registrados este mes (${monthTransactions.length}): otros ingresos ${monthlyIncome.toFixed(2)} €, gastos ${monthlyExpenses.toFixed(2)} €. Las jornadas solo cuentan al superar su hora final. Usa estos datos como registros del usuario, no como movimientos verificados por el banco.`);
    }
    if (wantsSchedule) {
        sections.push(`AGENDA: horario laboral confirmado ${storeState?.profile?.horario_laboral_confirmado ? `${habits.horarioLaboralInicio || '?'}-${habits.horarioLaboralFin || '?'} (${habits.diasLaborables || 'días sin indicar'})` : 'no'}; franja libre calculable ${gymRec.bestSlot?.timeLabel || 'no'}. Citas de hoy: ${habits.todayAppts.map((a) => `${a.hora} ${a.titulo}`).join('; ') || 'ninguna'}.`);
    }
    if (wantsWeather) {
        sections.push(`CLIMA: ${weatherData && !weatherData.unavailable ? `${weatherData.temp ?? 'sin temperatura'}°C, ${weatherData.label || 'condición no disponible'}${weatherData.city ? ` en ${weatherData.city}` : ''}` : 'sin datos verificados'}.`);
    }
    if (!wantsNutrition && !wantsTraining && !wantsFinance && !wantsSchedule && !wantsWeather) {
        sections.push(`Resumen registrado hoy: nutrición ${habits.todayKcal} kcal; trabajo ${habits.todayWorkHrs} h; gastos ${habits.todayExpenses} €; citas pendientes ${habits.todayAppts.length}.`);
    }
    sections.push('Sé conciso. No afirmes que una fuente externa verificó los datos. No des consejos médicos ni financieros como certezas.');
    if (wantsRoutineAction) {
        sections.push('ACCIÓN: devuelve solo JSON válido: {"type":"routine","name":"...","days":["..."],"exercises":[{"name":"...","muscle_group":"...","sets":null,"reps":null,"weight_kg":null}],"message":"..."}. Conserva días y ejercicios pedidos literalmente; no inventes cargas ni repeticiones. Si el usuario pide diseñarla, marca las propuestas en message.');
    }
    const promptContext = sections.join('\n');

    try {
        const prompt = `${promptContext}\nPregunta: "${userMessage}"`;
        const headers = { 'Content-Type': 'application/json' };
        let body;
        let url = provider.endpoint;
        if (providerId === 'gemini') {
            url += `?key=${encodeURIComponent(apiKey)}`;
            body = { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.7, maxOutputTokens: wantsRoutineAction ? 600 : 300 } };
        } else if (providerId === 'claude') {
            headers['x-api-key'] = apiKey;
            headers['anthropic-version'] = '2023-06-01';
            headers['anthropic-dangerous-direct-browser-access'] = 'true';
            body = {
                model: provider.model,
                max_tokens: wantsRoutineAction ? 600 : 300,
                output_config: { effort: 'low' },
                messages: [{ role: 'user', content: prompt }],
            };
        } else if (providerId === 'openai') {
            headers.Authorization = `Bearer ${apiKey}`;
            body = { model: provider.model, max_completion_tokens: wantsRoutineAction ? 600 : 300, messages: [{ role: 'user', content: prompt }] };
        } else {
            headers.Authorization = `Bearer ${apiKey}`;
            body = { model: provider.model, max_tokens: wantsRoutineAction ? 600 : 300, temperature: 0.7, messages: [{ role: 'user', content: prompt }] };
        }
        const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(body) });
        const result = await response.json();
        if (!response.ok) throw new Error(result?.error?.message || result?.message || `HTTP ${response.status}`);
        const aiText = providerId === 'gemini'
            ? (result?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('')
            : providerId === 'claude'
                ? (result?.content || []).map((p) => p.text || '').join('')
                : result?.choices?.[0]?.message?.content;
        if (aiText && aiText.trim()) {
            if (wantsRoutineAction) {
                try {
                    const match = aiText.match(/\{[\s\S]*\}/);
                    const action = match ? JSON.parse(match[0]) : null;
                    if (action?.type === 'routine' && typeof action.name === 'string' && Array.isArray(action.exercises) && action.exercises.every((exercise) => typeof exercise.name === 'string' && exercise.name.trim())) {
                        return { source: providerId, text: action.message || 'Voy a guardar la rutina en tu cuenta.', action };
                    }
                } catch {
                    // Si la respuesta no es un plan estructurado, no afirmamos que se haya guardado.
                }
                return { source: providerId, text: 'No pude convertir la respuesta en una rutina guardable. Pídemela indicando los días y ejercicios, y la guardaré cuando el formato sea válido.' };
            }
            return { source: providerId, text: aiText.trim() };
        }
        throw new Error('El proveedor devolvió una respuesta vacía.');
    } catch (e) {
        const providerError = String(e?.message || 'Error desconocido');
        if (providerId === 'claude' && /invalid x-api-key|authentication_error/i.test(providerError)) {
            return {
                source: 'offline_fallback',
                text: 'Anthropic ha rechazado la clave API (error 401). Crea o copia una clave desde Anthropic Console → Settings → API Keys, pégala en la configuración de Organizator y guarda. La suscripción de Claude.ai no sustituye a una clave de API.',
            };
        }
        return { source: 'offline_fallback', text: `No he podido conectar con ${provider.label} (${providerError}). Comprueba la clave API y tu conexión.` };
    }
}
