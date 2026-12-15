import { computePeriodMetrics } from './dataStore';

const MEALS = ['Desayuno', 'Aperitivo de mañana', 'Almuerzo', 'Merienda', 'Cena'];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const C = {
    nutricion: { color: '#FB923C', icon: '🥗', label: 'Nutrición' },
    entreno: { color: '#818CF8', icon: '🏋️', label: 'Entrenamiento' },
    economia: { color: '#10B981', icon: '💶', label: 'Economía' },
};
const card = (category, id, title, metric, message, action) => ({ id, category, ...C[category], title, metric, message, action });

// Próxima toma sin registrar hoy según la hora actual
function nextMeal(meals, hour) {
    const done = new Set(meals.map((m) => m.tipo_comida || m.alimentos?.[0]?.toma));
    const byHour = hour < 10 ? 0 : hour < 12 ? 1 : hour < 16 ? 2 : hour < 20 ? 3 : 4;
    for (let i = byHour; i < MEALS.length; i++) if (!done.has(MEALS[i])) return MEALS[i];
    return null;
}

// Alimentos habituales (última semana) con más proteína por registro
function favouriteProteins(state) {
    const week = computePeriodMetrics(state, 'semanal');
    const acc = {};
    week.records.meals.forEach((m) => (m.alimentos || []).forEach((f) => {
        if (!f.nombre) return;
        acc[f.nombre] = acc[f.nombre] || { n: 0, p: 0 };
        acc[f.nombre].n += 1;
        acc[f.nombre].p += Number(f.proteina) || 0;
    }));
    return Object.entries(acc)
        .filter(([, v]) => v.p / v.n >= 10)
        .sort((a, b) => b[1].n - a[1].n)
        .slice(0, 2)
        .map(([name]) => name);
}

function nutritionAdvice(state, out, now) {
    const p = state.profile || {};
    const today = computePeriodMetrics(state, 'diario');
    const h = today.health;
    const meal = nextMeal(today.records.meals, now.getHours());
    const where = meal ? `en ${meal.toLowerCase() === 'cena' ? 'la cena' : `tu ${meal.toLowerCase()}`}` : 'mañana desde el desayuno';
    const favs = favouriteProteins(state);
    const favTxt = favs.length ? ` Te funcionan bien ${favs.join(' o ')}.` : '';
    const protT = Number(p.objetivo_proteina_g) || 0;
    const kcalT = Number(p.objetivo_calorico_diario) || 0;
    const carbT = Number(p.objetivo_carbohidratos_g) || 0;

    if (!h.mealsCount && now.getHours() >= 11) {
        out.push(card('nutricion', 'n-empty', 'Aún no has registrado comidas hoy', '0 ingestas hoy', 'Registrar lo que comes es la mitad del camino: añade tu primera toma y ajustamos el resto del día.', { label: 'Registrar comida', screen: 'meal' }));
        return;
    }
    if (protT > 0 && h.protein < protT) {
        const left = Math.round(protT - h.protein);
        out.push(card('nutricion', 'n-prot', 'Refuerza la proteína', `Te faltan ${left} g de proteína hoy`, `Llevas ${h.protein} g de ${protT} g. Prioriza proteína ${where}.${favTxt}`, { label: 'Añadir alimento', screen: 'meal' }));
    }
    if (kcalT > 0) {
        const left = kcalT - h.caloriesIn;
        if (left > 0 && h.mealsCount > 0) {
            out.push(card('nutricion', 'n-kcal', 'Energía del día', `Te quedan ${left} kcal`, carbT > 0 && h.carbs < carbT * 0.6 ? `Vas corto de hidratos (${h.carbs} g de ${carbT} g): arroz, patata o fruta ${where} te ayudarán a rendir.` : `Reparte las kcal restantes ${where} para llegar sin atracones al final del día.`, { label: 'Añadir alimento', screen: 'meal' }));
        } else if (left <= 0) {
            out.push(card('nutricion', 'n-kcal', 'Objetivo calórico cubierto', `+${Math.abs(left)} kcal sobre tu meta`, 'Has cubierto tu energía de hoy. Si te queda hambre, elige verdura o algo ligero.', null));
        }
    }
}

function trainingAdvice(state, out, now) {
    const p = state.profile || {};
    const workouts = [...(state.workouts || [])].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    if (!workouts.length) {
        out.push(card('entreno', 'e-none', 'Empieza tu racha', 'Sin entrenos registrados', 'Una sesión corta hoy ya cuenta. Registra la primera y empezamos a seguir tu progreso.', { label: 'Registrar entreno', screen: 'workout' }));
        return;
    }
    const dates = new Set(workouts.map((w) => String(w.fecha).slice(0, 10)));
    const cur = new Date();
    if (!dates.has(ymd(cur))) cur.setDate(cur.getDate() - 1);
    let streak = 0;
    while (dates.has(ymd(cur))) { streak += 1; cur.setDate(cur.getDate() - 1); }
    const daysSince = Math.floor((new Date(ymd(now)) - new Date(String(workouts[0].fecha).slice(0, 10))) / 86400000);

    if (streak >= 2) out.push(card('entreno', 'e-streak', `¡Racha de ${streak} días!`, `${streak} días seguidos entrenando`, 'Gran constancia. Cuida el descanso y la proteína para sostenerla.', null));
    else if (daysSince >= 3) out.push(card('entreno', 'e-gap', 'Hora de volver al gimnasio', `${daysSince} días sin entrenar`, 'Retomar con una sesión ligera es mejor que esperar al lunes perfecto.', { label: 'Registrar entreno', screen: 'workout' }));

    const goal = Number(p.objetivo_entrenos_semanales) || 0;
    if (goal > 0) {
        const done = computePeriodMetrics(state, 'semanal').training.sessionsCount;
        if (done < goal) out.push(card('entreno', 'e-week', 'Objetivo semanal', `${done}/${goal} entrenos esta semana`, `Te quedan ${goal - done} sesión(es). Agéndalas ya para no dejarlas al final de semana.`, { label: 'Ir a entrenar', screen: 'workout' }));
    }

    // Progresión de cargas: mejor peso por ejercicio, última sesión vs la anterior
    const best = (w, name) => Math.max(0, ...((w.ejercicios_detalle || []).find((e) => e.nombre === name)?.series || []).map((s) => Number(s.peso) || 0));
    const last = workouts[0];
    for (const ex of last.ejercicios_detalle || []) {
        const prev = workouts.slice(1).find((w) => (w.ejercicios_detalle || []).some((e) => e.nombre === ex.nombre));
        if (!prev) continue;
        const now_ = best(last, ex.nombre);
        const before = best(prev, ex.nombre);
        if (now_ > before && before > 0) {
            out.push(card('entreno', 'e-prog', 'Progresión de cargas', `${ex.nombre}: +${now_ - before} kg (${before} → ${now_} kg)`, 'Estás subiendo cargas. Consolida un par de sesiones con este peso antes de volver a subir.', null));
            break;
        }
    }
}

function economyAdvice(state, out, now) {
    const p = state.profile || {};
    const cycle = computePeriodMetrics(state, 'balance');
    const start = new Date(`${cycle.startStr}T00:00:00`);
    const total = Math.round((new Date(`${cycle.endStr}T00:00:00`) - start) / 86400000) + 1;
    const elapsed = Math.max(1, Math.min(total, Math.floor((now - start) / 86400000) + 1));
    const e = cycle.economy;
    const goal = Number(p.objetivo_ahorro_mensual) || 0;

    if (goal > 0) {
        const expected = Math.round((goal * elapsed) / total);
        const diff = e.netBalance - expected;
        if (diff >= 0) out.push(card('economia', 'm-ahead', 'Ahorro por encima del ritmo', `+${diff} € sobre lo esperado a hoy`, `Llevas ${e.netBalance} € frente a ${expected} € esperados. Aparta el excedente antes de que se diluya.`, null));
        else out.push(card('economia', 'm-behind', 'Ahorro por debajo del ritmo', `Te faltan ${-diff} € para ir en objetivo`, `Llevas ${e.netBalance} € de ${expected} € esperados. Recorta ocio y compras no esenciales unos días.`, { label: 'Ver economía', screen: 'finance' }));
    }
    const projected = Math.round((e.expenses / elapsed) * total);
    if (e.totalIncome > 0 && projected > e.totalIncome) {
        out.push(card('economia', 'm-spend', 'Gasto acelerado', `Proyección: ${projected} € de gasto vs ${e.totalIncome} € ingresados`, 'A este ritmo cerrarás el ciclo en negativo. Revisa tus categorías más altas.', { label: 'Ver economía', screen: 'finance' }));
    }
    if (p.cobro_jornada === 'nomina' && e.generatedIncome > 0) {
        out.push(card('economia', 'm-gen', 'Nómina pendiente', `${e.generatedIncome} € generados sin cobrar`, 'Cuando llegue la nómina, márcala como cobrada para que entre en tu balance.', { label: 'Ir a economía', screen: 'finance' }));
    }
}

export function generateSmartAdvice(state, now = new Date()) {
    if (!state) return [];
    const out = [];
    nutritionAdvice(state, out, now);
    trainingAdvice(state, out, now);
    economyAdvice(state, out, now);
    return out;
}
