// Motor de Inteligencia Artificial y Hábitos para Organizator
// Integra: Open-Meteo Weather, Curva de Afluencia de Gimnasio y Google Gemini 2.0 Flash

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
    if (!cityName) return CITIES_COORDINATES['madrid'];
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

    return { lat: 40.4168, lon: -3.7038, name: raw };
}

function interpretWeatherCode(code) {
    if (code === 0) return { label: 'Despejado', icon: '☀️', isRain: false };
    if ([1, 2].includes(code)) return { label: 'Poco nuboso', icon: '🌤️', isRain: false };
    if (code === 3) return { label: 'Nublado', icon: '☁️', isRain: false };
    if ([45, 48].includes(code)) return { label: 'Niebla', icon: '🌫️', isRain: false };
    if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) return { label: 'Lluvia', icon: '🌧️', isRain: true };
    if ([71, 73, 75, 85, 86].includes(code)) return { label: 'Nieve', icon: '❄️', isRain: true };
    if ([95, 96, 99].includes(code)) return { label: 'Tormenta', icon: '⛈️', isRain: true };
    return { label: 'Templado', icon: '⛅', isRain: false };
}

// 1. Clima en tiempo real (Open-Meteo)
export async function fetchWeather(cityName = 'Madrid') {
    const coords = await getCityCoordinates(cityName);
    try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,precipitation,weather_code&hourly=temperature_2m,precipitation_probability,weather_code&forecast_days=1&timezone=auto`;
        const res = await fetch(url, { headers: { Accept: 'application/json' } });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const data = await res.json();

        const current = data.current || {};
        const weatherInfo = interpretWeatherCode(current.weather_code ?? 0);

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
                    temp: Math.round(temps[i] ?? 18),
                    rainProb: probs[i] ?? 0,
                    weather: interpretWeatherCode(hCode),
                });
            }
        }

        return {
            city: coords.name,
            temp: Math.round(current.temperature_2m ?? 18),
            label: weatherInfo.label,
            icon: weatherInfo.icon,
            isRain: weatherInfo.isRain,
            hourly,
        };
    } catch (e) {
        const defaultHourly = [];
        for (let h = 7; h <= 23; h++) {
            defaultHourly.push({
                time: `${String(h).padStart(2, '0')}:00`,
                hour: h,
                temp: 18,
                rainProb: 0,
                weather: { label: 'Despejado', icon: '☀️', isRain: false },
            });
        }
        return {
            city: coords.name,
            temp: 19,
            label: 'Despejado',
            icon: '☀️',
            isRain: false,
            hourly: defaultHourly,
        };
    }
}

// 2. Modelo de afluencia por hora (Alineado con el estudio de horas punta de Google para gimnasios)
export function getGymCrowdAtHour(hour, isWeekend = false, isRaining = false) {
    let crowd = 30;

    if (isWeekend) {
        if (hour >= 6 && hour <= 8) crowd = 15;
        else if (hour >= 9 && hour <= 12) crowd = 65;
        else if (hour >= 13 && hour <= 16) crowd = 35;
        else if (hour >= 17 && hour <= 20) crowd = 45;
        else crowd = 18;
    } else {
        // Basado en el patrón de Google Popular Times de gimnasios en España
        if (hour <= 6) crowd = 15;
        else if (hour === 7) crowd = 25;
        else if (hour === 8) crowd = 35;
        else if (hour >= 9 && hour <= 11) crowd = 42;
        else if (hour >= 12 && hour <= 13) crowd = 48;
        else if (hour === 14) crowd = 60; // Típico pico de mediodía (un poco concurrido)
        else if (hour === 15) crowd = 68;
        else if (hour === 16) crowd = 75;
        else if (hour === 17) crowd = 82;
        else if (hour >= 18 && hour <= 19) crowd = 95; // Pico máximo de tarde (hora punta)
        else if (hour === 20) crowd = 82;
        else if (hour === 21) crowd = 55;
        else if (hour === 22) crowd = 30;
        else crowd = 15;
    }

    if (isRaining && hour >= 17 && hour <= 21) {
        crowd = Math.min(99, crowd + 5);
    }

    let category = 'Baja';
    let color = '#34D399';
    if (crowd > 75) {
        category = 'Alta (Hora punta)';
        color = '#FB7185';
    } else if (crowd > 45) {
        category = 'Media';
        color = '#F59E0B';
    }

    return { crowd, category, color };
}

function parseHourSimple(hhmm, fallback) {
    if (!hhmm || !String(hhmm).includes(':')) return fallback;
    const h = parseInt(String(hhmm).split(':')[0], 10);
    return !isNaN(h) && h >= 0 && h <= 23 ? h : fallback;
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

    const targetKcal = Number(profile.objetivo_calorico_diario || 2400);

    // Entrenamientos
    const recentWorkouts = [...workouts].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const lastWorkout = recentWorkouts[0] || null;

    let daysSinceLastWorkout = 999;
    if (lastWorkout && lastWorkout.fecha) {
        const diffMs = new Date() - new Date(lastWorkout.fecha);
        daysSinceLastWorkout = Math.max(0, Math.floor(diffMs / (1000 * 60 * 60 * 24)));
    }

    const lastWorkoutType = lastWorkout?.tipo_entrenamiento || profile.rutina_tipo || 'Fuerza';
    let suggestedMuscle = 'Torso';
    if (lastWorkoutType.toLowerCase().includes('torso') || lastWorkoutType.toLowerCase().includes('pecho')) {
        suggestedMuscle = 'Pierna / Cadena posterior';
    } else if (lastWorkoutType.toLowerCase().includes('pierna')) {
        suggestedMuscle = 'Torso / Tracción o Empuje';
    }

    // Jornadas
    const todayWork = workSessions.filter((w) => (w.fecha || '').startsWith(todayStr));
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
        sexo: profile.sexo || 'hombre',
        provincia: profile.provincia || '',
        ciudad: profile.ciudad || 'Madrid',
        gimnasio: profile.gimnasio_nombre || 'Basic-Fit Centro',
        horarioPreferido: profile.horario_preferido_gym || 'tarde',
        nivelActividad: profile.nivel_actividad || 'moderado',
        horasSueno: Number(profile.horas_sueno) || 7.5,
        horaDespertar: profile.hora_despertar || '07:30',
        horaDormir: profile.hora_dormir || '23:30',
        prioridadPrincipal: profile.prioridad_principal || 'equilibrio',

        // Trabajo y economía
        situacionLaboral: profile.situacion_laboral || 'asalariado',
        horarioLaboralInicio: profile.horario_laboral_inicio || '09:00',
        horarioLaboralFin: profile.horario_laboral_fin || '18:00',
        jornadaPartida: !!profile.jornada_partida,
        diasLaborables: profile.dias_laborables || 'L-V',
        precioHora: Number(profile.precio_hora) || 0,
        ingresosFijos: Number(profile.ingresos_fijos) || 0,
        gastosFijos: Number(profile.gastos_fijos) || 0,
        saldoDisponible: Number(profile.saldo_disponible) || 0,
        metaAhorroMensual: Number(profile.objetivo_ahorro_mensual) || 0,
        presupuestoComidaSemanal: Number(profile.presupuesto_comida_semanal) || 0,

        // Dieta y biometría
        pesoActual: Number(profile.peso_actual) || 0,
        alturaCm: Number(profile.altura_cm) || 0,
        pesoObjetivo: Number(profile.peso_objetivo) || 0,
        comidasAlDia: Number(profile.comidas_al_dia) || 4,
        objetivoNutricional: profile.objetivo_nutricional || 'mantenimiento',
        tipoDieta: profile.tipo_dieta || 'omnivora',
        alergias: profile.alergias_intolerancias || '',
        objetivoAguaLitros: Number(profile.objetivo_agua_litros) || 2.5,
        objetivoProt: Number(profile.objetivo_proteina_g) || 150,
        objetivoCarbs: Number(profile.objetivo_carbohidratos_g) || 250,
        objetivoGrasas: Number(profile.objetivo_grasas_g) || 75,

        // Entrenamiento
        deportes: Array.isArray(profile.deportes_practicados) ? profile.deportes_practicados : ['Gimnasio / Fuerza'],
        nivelExperiencia: profile.nivel_experiencia || 'intermedio',
        frecuenciaEntrenos: Number(profile.objetivo_entrenos_semanales) || 4,
        duracionSesion: Number(profile.duracion_sesion_minutos) || 60,
        materialDisponible: profile.material_disponible || 'gimnasio_comercial',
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
    const now = new Date();
    const currentHour = now.getHours();
    const isWeekend = now.getDay() === 0 || now.getDay() === 6;
    const isRain = !!weatherData?.isRain;

    const busyHours = new Set();
    (habits?.todayAppts || []).forEach((a) => {
        if (a.hora && a.hora.includes(':')) {
            busyHours.add(parseInt(a.hora.split(':')[0], 10));
        }
    });

    const workStartHour = parseHourSimple(habits?.horarioLaboralInicio, 9);
    const workEndHour = parseHourSimple(habits?.horarioLaboralFin, 18);
    const startH = Math.max(6, currentHour);
    const candidateSlots = [];

    for (let h = startH; h <= 22; h++) {
        const isDuringWork = !isWeekend && h >= workStartHour && h < workEndHour && h !== 14;
        const isFree = !busyHours.has(h) && !isDuringWork;
        const crowdInfo = getGymCrowdAtHour(h, isWeekend, isRain);
        const hourlyWeather = weatherData?.hourly?.find((item) => item.hour === h) || {
            temp: weatherData?.temp || 18,
            weather: { icon: '🌤️', label: 'Agradable' },
            rainProb: 0,
        };

        candidateSlots.push({
            hour: h,
            timeLabel: `${String(h).padStart(2, '0')}:00`,
            crowd: crowdInfo.crowd,
            crowdLabel: crowdInfo.category,
            crowdColor: crowdInfo.color,
            temp: hourlyWeather.temp,
            weatherIcon: hourlyWeather.weather.icon,
            weatherLabel: hourlyWeather.weather.label,
            rainProb: hourlyWeather.rainProb,
            isFree,
        });
    }

    const freeSlots = candidateSlots.filter((s) => s.isFree);
    let bestSlot = null;

    if (habits?.horarioPreferido === 'mañana') {
        bestSlot = freeSlots.find((s) => s.hour <= 11) || freeSlots[0];
    } else if (habits?.horarioPreferido === 'mediodia') {
        bestSlot = freeSlots.find((s) => s.hour >= 13 && s.hour <= 16 && s.crowd < 50) || freeSlots[0];
    } else if (habits?.horarioPreferido === 'noche') {
        bestSlot = freeSlots.find((s) => s.hour >= 21) || freeSlots[0];
    } else {
        bestSlot = freeSlots.find((s) => s.hour >= 19 && s.crowd <= 60) ||
            freeSlots.find((s) => s.crowd < 45) ||
            freeSlots[0] ||
            candidateSlots[candidateSlots.length - 1];
    }

    let fuelTip = 'Llega bien hidratado con agua y sal marina.';
    if (habits?.todayProt < 80) {
        fuelTip = `Llevas ${habits.todayProt}g de proteína: añade una fuente proteica (pollo, huevos o batido) 1 hora antes de entrenar.`;
    } else if (habits?.todayKcal < habits.targetKcal * 0.5) {
        fuelTip = 'Llevas pocas calorías hoy: añade hidratos rápidos (fruta o arroz) 45 min antes para tener energía alta.';
    }

    return {
        gymName: habits?.gimnasio || 'Basic-Fit Centro',
        cityName: habits?.ciudad || 'Madrid',
        bestSlot: bestSlot || {
            hour: 19,
            timeLabel: '19:30',
            crowd: 38,
            crowdLabel: 'Baja',
            crowdColor: '#34D399',
            temp: 18,
            weatherIcon: '🌤️',
            weatherLabel: 'Agradable',
            rainProb: 0,
        },
        suggestedMuscle: habits?.suggestedMuscle || 'Torso',
        daysSinceLastWorkout: habits?.daysSinceLastWorkout ?? 1,
        slots: candidateSlots,
        fuelTip,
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

    const weatherText = `${weatherData.temp}°C ${weatherData.icon} en ${weatherData.city} (${weatherData.label}).`;
    const gymAdvice = `Ventana óptima para ${gymRec.gymName}: hoy a las ${gymRec.bestSlot.timeLabel} (${gymRec.bestSlot.crowd}% de afluencia, ${gymRec.bestSlot.crowdLabel.toLowerCase()}). Toca estimular ${gymRec.suggestedMuscle}.`;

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

// 6. Consulta a la IA Real (Gemini con fallback de modelos) con contexto verificable
const GEMINI_MODELS = [
    'gemini-flash-lite-latest',
    'gemini-flash-latest',
    'gemini-3.8-flash',
    'gemini-pro-latest',
];

export async function askPersonalAssistant(userMessage, storeState, weatherData) {
    const habits = extractUserHabits(storeState);
    const gymRec = calculateGymRecommendation(storeState, weatherData);

    const apiKey = (storeState?.profile?.gemini_api_key || '').trim() ||
        (typeof process !== 'undefined' && process.env ? (process.env.EXPO_PUBLIC_GEMINI_API_KEY || '').trim() : '');

    if (!apiKey) {
        return {
            source: 'config_required',
            text: `Para que la IA procese tus datos con un modelo de lenguaje real, añade tu clave de Gemini en Ajustes o en el archivo .env.`,
        };
    }

    const todayDayName = new Date().toLocaleDateString('es-ES', { weekday: 'long' });
    const promptContext = `Eres el Asistente Personal, Asesor Financiero y Preparador Físico de confianza de Organizator.
Usuario: ${habits.nombre}${habits.apellidos ? ` ${habits.apellidos}` : ''}${habits.edad ? ` (${habits.edad} años, ${habits.sexo})` : ''}.
Fecha y día actual: ${todayDayName}, ${new Date().toLocaleDateString('es-ES')}.

PERFIL COMPLETO DEL USUARIO:
- Ubicación: ${habits.ciudad}${habits.provincia ? ` (${habits.provincia})` : ''}.
- Meteorología en tiempo real: ${weatherData.temp}°C, ${weatherData.label} (${weatherData.isRain ? 'Hay lluvia prevista' : 'Cielo despejado sin lluvia'}).
- Estilo de vida: Actividad diaria ${habits.nivelActividad}, duerme ~${habits.horasSueno}h (${habits.horaDespertar} - ${habits.horaDormir}), prioridad principal: ${habits.prioridadPrincipal}.
- Situación y horario laboral: ${habits.situacionLaboral}, horario ${habits.horarioLaboralInicio}-${habits.horarioLaboralFin} (${habits.diasLaborables}${habits.jornadaPartida ? ', jornada partida' : ''})${habits.precioHora > 0 ? `, tarifa ${habits.precioHora} €/h` : ''}.
- Economía declarada: ${habits.ingresosFijos > 0 ? `Ingresos fijos ${habits.ingresosFijos} €/mes, ` : ''}${habits.gastosFijos > 0 ? `gastos fijos ${habits.gastosFijos} €/mes, ` : ''}${habits.saldoDisponible > 0 ? `saldo inicial ${habits.saldoDisponible} €, ` : ''}${habits.metaAhorroMensual > 0 ? `meta ahorro ${habits.metaAhorroMensual} €/mes` : 'sin meta de ahorro fijada'}.
- Biometría y dieta: ${habits.pesoActual > 0 ? `${habits.pesoActual} kg` : 'peso no indicado'}${habits.alturaCm > 0 ? `, ${habits.alturaCm} cm` : ''}${habits.pesoObjetivo > 0 ? `, objetivo ${habits.pesoObjetivo} kg` : ''}. Meta: ${habits.objetivoNutricional}, ${habits.comidasAlDia} comidas/día, dieta ${habits.tipoDieta}${habits.alergias ? ` (evita: ${habits.alergias})` : ''}.
- Objetivos diarios de macros: ${habits.targetKcal} kcal (${habits.objetivoProt}g prot, ${habits.objetivoCarbs}g carbos, ${habits.objetivoGrasas}g grasas, ${habits.objetivoAguaLitros}L agua).
- Deportes y entrenamiento: ${habits.deportes.join(', ')} (nivel ${habits.nivelExperiencia}, ${habits.frecuenciaEntrenos} días/semana, ~${habits.duracionSesion} min/sesión, entorno: ${habits.materialDisponible}).
- Gimnasio habitual: ${habits.gimnasio} (preferencia: ${habits.horarioPreferido}).
- Rutina habitual: ${habits.rutinaTipo}${habits.rutinaDetalle ? ` (${habits.rutinaDetalle})` : ''}.
- Récords personales (PRs): ${habits.recordsPersonales || 'No especificados aún'}.
- Lesiones o limitaciones: ${habits.lesiones || 'Ninguna reportada'}.

DATOS REGISTRADOS HOY:
- Curva de afluencia estimada hoy para su gym: ${gymRec.slots.map((s) => `${s.timeLabel}:${s.crowd}%`).join(', ')}.
- Franja recomendada hoy según su horario y agenda: ${gymRec.bestSlot.timeLabel} (~${gymRec.bestSlot.crowd}% afluencia).
- Grupo muscular sugerido hoy: ${gymRec.suggestedMuscle} (${habits.daysSinceLastWorkout === 999 ? 'sin registros previos' : `hace ${habits.daysSinceLastWorkout} días de su último entreno`}).
- Último entrenamiento: ${habits.lastWorkout ? `${habits.lastWorkout.tipo_entrenamiento} (${habits.lastWorkout.fecha}, ${habits.lastWorkout.duracion_minutos} min, ${habits.lastWorkout.tonelaje || 0} kg)` : 'Ninguno registrado aún'}.
- Nutrición de hoy: ${habits.todayKcal} / ${habits.targetKcal} kcal consumidas (${habits.todayProt}g proteína, ${habits.todayCarbs}g carbohidratos, ${habits.todayFats}g grasas en ${habits.todayMealsCount} comidas).
- Alimentos ingeridos hoy: ${habits.todayFoodNames.join(', ') || 'Ninguno registrado todavía'}.
- Jornada laboral hoy: ${habits.todayWorkHrs}h registradas. Gastos hoy: ${habits.todayExpenses} €.
- Citas pendientes hoy: ${habits.todayAppts.map((a) => `${a.hora} - ${a.titulo} (${a.tipo})`).join(', ') || 'Ninguna cita pendiente'}.
- Citas olvidadas: ${habits.forgottenAppts.map((a) => a.titulo).join(', ') || 'Ninguna'}.

DIRECTRICES DE TONO Y ESTILO (OBLIGATORIAS):
- Habla de forma COMPLETAMENTE NATURAL, cercana, humana y conversacional en español de España. Como si fueras un colega y entrenador personal de confianza que le habla de tú a tú.
- PROHIBIDO TERMINANTEMENTE usar listas numeradas con negritas robóticas (NADA de '1. Cierre laboral:... 2. Entrenamiento:... 3. Agenda:...').
- No uses esquemas rígidos ni plantillas fijas. Redáctalo como un consejo fluido en 2 párrafos concisos, prácticos y motivadores.
- Adapta siempre tus recomendaciones a sus alergias, lesiones, horario laboral real, nivel de experiencia y objetivos declarados.`;

    for (const model of GEMINI_MODELS) {
        try {
            const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
            const response = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [
                        { role: 'user', parts: [{ text: `${promptContext}\n\nPregunta de ${habits.nombre}: "${userMessage}"` }] },
                    ],
                    generationConfig: {
                        temperature: 0.7,
                        maxOutputTokens: 700,
                    },
                }),
            });

            if (response.ok) {
                const result = await response.json();
                const parts = result?.candidates?.[0]?.content?.parts || [];
                const aiText = parts.map((p) => p.text || '').join('');
                if (aiText && aiText.trim()) {
                    return {
                        source: 'gemini',
                        text: aiText.trim(),
                    };
                }
            }
        } catch (e) {
            // Intenta el siguiente modelo del array
        }
    }

    return {
        source: 'offline_fallback',
        text: `Hola ${habits.nombre}, no he podido conectar con el servicio de Gemini (comprueba tu clave o conexión). Según el análisis de tus registros, en ${habits.gimnasio} (${habits.ciudad}) el mejor hueco estimado es a las ${gymRec.bestSlot.timeLabel} (con ~${gymRec.bestSlot.crowd}% de afluencia prevista) y ${weatherData.temp}°C (${weatherData.label}). Te toca estimular ${gymRec.suggestedMuscle}. Llevas ${habits.todayWorkHrs}h de jornada y ${habits.todayProt}g de proteína: buen momento para merendar algo nutritivo antes de irte.`,
    };
}
