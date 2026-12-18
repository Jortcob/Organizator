import React, { useState, useMemo, useEffect } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    LayoutAnimation,
    UIManager,
} from 'react-native';
import { TextInput } from './DecimalTextInput';
import {
    loginWithCredentials,
    registerBasicAccount,
    saveOnboardingProgress,
    calculateNutritionTargets,
    getStoreState,
} from './dataStore';
import { sendPasswordReset, resendVerificationEmail } from './authLinks';
import DateTimePickerField from './DateTimePickerField';
import WeeklyScheduleEditor, { getWeeklySchedule, isWeeklyScheduleValid, WEEKDAYS } from './WeeklyScheduleEditor';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
    UIManager.setLayoutAnimationEnabledExperimental(true);
}

const animateExpand = () => {
    if (Platform.OS !== 'web') {
        LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
};

const SPORTS_OPTIONS = [
    'Gimnasio / Fuerza',
    'Running',
    'Pádel',
    'Fútbol',
    'Ciclismo',
    'Natación',
    'CrossFit',
    'Calistenia',
    'Boxeo / MMA',
];

const ROUTINE_OPTIONS = [
    'Torso / Pierna',
    'Push / Pull / Legs',
    'Full Body',
    'Weider (por músculo)',
    'Cardio / Deporte',
];

export default function AuthOnboardingScreen({
    initialView = 'auth', // 'auth' | 'onboarding'
    initialStep = 1,
    onAuthenticated,
    onCompletedOnboarding,
}) {
    const [view, setView] = useState(initialView); // 'auth' | 'onboarding'
    const [authTab, setAuthTab] = useState('login'); // 'login' | 'register'
    const [step, setStep] = useState(initialStep || 1); // 1 | 2 | 3 | 4
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    // Login state
    const [loginEmail, setLoginEmail] = useState('');
    const [loginPassword, setLoginPassword] = useState('');
    const [needsConfirm, setNeedsConfirm] = useState(false);
    const [infoMsg, setInfoMsg] = useState('');

    const runMail = async (fn, okMsg) => {
        setErrorMsg(''); setInfoMsg('');
        try { setLoading(true); await fn(loginEmail); setInfoMsg(okMsg); }
        catch (e) { setErrorMsg(e.message); } finally { setLoading(false); }
    };

    // Registro normal inicial (solo datos esenciales de cuenta)
    const [regNombre, setRegNombre] = useState('');
    const [regCorreo, setRegCorreo] = useState('');
    const [regCorreoRepeat, setRegCorreoRepeat] = useState('');
    const [regPassword, setRegPassword] = useState('');
    const [regPasswordRepeat, setRegPasswordRepeat] = useState('');

    // Flags para despliegue dinámico de preguntas secundarias
    const [expandStep1, setExpandStep1] = useState(false);
    const [expandStep2, setExpandStep2] = useState(false);
    const [expandStep3, setExpandStep3] = useState(false);
    const [expandStep4, setExpandStep4] = useState(false);

    // Paso 1/4: Generales
    const [apellidos, setApellidos] = useState('');
    const [fechaNacimiento, setFechaNacimiento] = useState('');
    const [ciudad, setCiudad] = useState('');
    const [sexo, setSexo] = useState('');
    const [telefono, setTelefono] = useState('');
    const [provincia, setProvincia] = useState('');
    const [direccion, setDireccion] = useState('');
    const [weeklySchedule, setWeeklySchedule] = useState({});
    const [nivelActividad, setNivelActividad] = useState('');
    const [horasSueno, setHorasSueno] = useState('');
    const [horaDespertar, setHoraDespertar] = useState('');
    const [horaDormir, setHoraDormir] = useState('');
    const [prioridadPrincipal, setPrioridadPrincipal] = useState('');

    // Paso 2/4: Economía y Jornada (Opcionales)
    const [situacionLaboral, setSituacionLaboral] = useState('');
    const [horasSemanales, setHorasSemanales] = useState('');
    const [precioHora, setPrecioHora] = useState('');
    const [precioHoraExtra, setPrecioHoraExtra] = useState('');
    const [ingresosFijos, setIngresosFijos] = useState('');
    const [gastosFijos, setGastosFijos] = useState('');
    const [saldoDisponible, setSaldoDisponible] = useState('');
    const [metaAhorrar, setMetaAhorrar] = useState('');
    const [presupuestoComida, setPresupuestoComida] = useState('');

    // Paso 3/4: Dieta y Biometría
    const [pesoActual, setPesoActual] = useState('');
    const [alturaCm, setAlturaCm] = useState('');
    const [pesoObjetivo, setPesoObjetivo] = useState('');
    const [comidasAlDia, setComidasAlDia] = useState('');
    const [objetivoNutricional, setObjetivoNutricional] = useState('');
    const [tipoDieta, setTipoDieta] = useState('');
    const [alergias, setAlergias] = useState('');
    const [aguaLitros, setAguaLitros] = useState('');
    const [kcalManual, setKcalManual] = useState('');

    // Paso 4/4: Entrenamiento
    const [deportes, setDeportes] = useState([]);
    const [otroDeporte, setOtroDeporte] = useState('');
    const [frecuenciaSemanal, setFrecuenciaSemanal] = useState('');
    const [nivelExperiencia, setNivelExperiencia] = useState('');
    const [duracionSesion, setDuracionSesion] = useState('');
    const [materialDisponible, setMaterialDisponible] = useState('');
    const [gimnasioNombre, setGimnasioNombre] = useState('');
    const [horarioPreferidoGym, setHorarioPreferidoGym] = useState('');
    const [rutinaTipo, setRutinaTipo] = useState('');
    const [rutinaDetalle, setRutinaDetalle] = useState('');
    const [prBanca, setPrBanca] = useState('');
    const [prSentadilla, setPrSentadilla] = useState('');
    const [prPesoMuerto, setPrPesoMuerto] = useState('');
    const [prCardio, setPrCardio] = useState('');
    const [recordsExtra, setRecordsExtra] = useState('');
    const [lesiones, setLesiones] = useState('');

    // Precargar datos existentes si entra o reanuda el cuestionario guiado
    useEffect(() => {
        if (initialView === 'onboarding') {
            setView('onboarding');
            setStep(initialStep || 1);
            getStoreState().then((s) => {
                const p = s?.profile || {};
                if (p.nombre) setRegNombre(p.nombre);
                if (p.apellidos) setApellidos(p.apellidos);
                if (p.fecha_nacimiento) setFechaNacimiento(p.fecha_nacimiento);
                if (p.ciudad) setCiudad(p.ciudad);
                if (p.provincia) setProvincia(p.provincia);
                if (p.telefono) setTelefono(p.telefono);
                if (p.direccion) setDireccion(p.direccion);
                setWeeklySchedule(getWeeklySchedule(p));
                if (p.sexo) setSexo(p.sexo);
                if (Number(p.peso_actual) > 0) setPesoActual(String(p.peso_actual));
                if (Number(p.altura_cm) > 0) setAlturaCm(String(p.altura_cm));
                if (Number(p.peso_objetivo) > 0) setPesoObjetivo(String(p.peso_objetivo));
                if (Number(p.ingresos_fijos) > 0) setIngresosFijos(String(p.ingresos_fijos));
                if (Number(p.gastos_fijos) > 0) setGastosFijos(String(p.gastos_fijos));
                if (Number(p.saldo_disponible) > 0) setSaldoDisponible(String(p.saldo_disponible));
                if (Number(p.objetivo_ahorro_mensual) > 0) setMetaAhorrar(String(p.objetivo_ahorro_mensual));
                if (Number(p.precio_hora) > 0) setPrecioHora(String(p.precio_hora));
                if (p.gimnasio_nombre && p.gimnasio_nombre !== 'Basic-Fit Centro') setGimnasioNombre(p.gimnasio_nombre);
            });
        } else {
            setView('auth');
        }
    }, [initialView]);

    // Reglas dinámicas: al rellenar los campos clave de cada paso, aparecen los complementarios
    const showExtraStep1 = expandStep1 || (ciudad.trim().length >= 2 && (fechaNacimiento.trim().length >= 4 || apellidos.trim().length >= 2));
    const showExtraStep2 = expandStep2 || !!situacionLaboral || Object.values(weeklySchedule).some((ranges) => ranges?.length) || ingresosFijos.trim().length > 0;
    const showExtraStep3 = expandStep3 || (Number(pesoActual) > 25 && Number(alturaCm) > 100);
    const showExtraStep4 = expandStep4 || deportes.length > 0 || otroDeporte.trim().length >= 2;

    const doesStrengthTraining =
        deportes.includes('Gimnasio / Fuerza') ||
        deportes.includes('CrossFit') ||
        deportes.includes('Calistenia') ||
        deportes.length === 0;

    const doesCardioOrFieldSport =
        deportes.some((d) => ['Running', 'Pádel', 'Fútbol', 'Ciclismo', 'Natación', 'Boxeo / MMA'].includes(d)) ||
        otroDeporte.trim().length > 0;

    const nutritionPreview = useMemo(() => {
        return calculateNutritionTargets({
            peso_actual: parseFloat(pesoActual) || 0,
            altura_cm: parseFloat(alturaCm) || 0,
            peso_objetivo: parseFloat(pesoObjetivo) || 0,
            fecha_nacimiento: fechaNacimiento,
            sexo,
            nivel_actividad: nivelActividad,
            objetivo_nutricional: objetivoNutricional,
        });
    }, [pesoActual, alturaCm, pesoObjetivo, fechaNacimiento, sexo, nivelActividad, objetivoNutricional]);

    const emailsMatch =
        regCorreo.trim().length > 0 &&
        regCorreoRepeat.trim().length > 0 &&
        regCorreo.trim().toLowerCase() === regCorreoRepeat.trim().toLowerCase();

    const passwordsMatch =
        regPassword.length >= 6 &&
        regPasswordRepeat.length >= 6 &&
        regPassword === regPasswordRepeat;

    const toggleSport = (sport) => {
        animateExpand();
        setDeportes((prev) =>
            prev.includes(sport) ? prev.filter((s) => s !== sport) : [...prev, sport]
        );
    };

    const handleLogin = async () => {
        setErrorMsg('');
        if (!loginEmail.trim() || !loginPassword) {
            setErrorMsg('Introduce tu correo electrónico y contraseña.');
            return;
        }
        try {
            setLoading(true);
            await loginWithCredentials(loginEmail, loginPassword);
            if (onAuthenticated) onAuthenticated();
        } catch (err) {
            const msg = String(err.message || '');
            if (/not confirmed/i.test(msg)) {
                setNeedsConfirm(true);
                setErrorMsg('Tu correo aún no está verificado. Revisa tu bandeja o reenvía el correo.');
            } else if (/invalid login/i.test(msg)) {
                setErrorMsg('Correo o contraseña incorrectos.');
            } else {
                setErrorMsg('No se pudo iniciar sesión. Inténtalo de nuevo.');
            }
        } finally {
            setLoading(false);
        }
    };

    const handleBasicRegister = async () => {
        setErrorMsg('');
        const email1 = regCorreo.trim().toLowerCase();
        const email2 = regCorreoRepeat.trim().toLowerCase();

        if (!regNombre.trim()) {
            setErrorMsg('Introduce tu nombre para crear la cuenta.');
            return;
        }
        if (!apellidos.trim()) {
            setErrorMsg('Introduce tus apellidos para completar el registro.');
            return;
        }
        if (!email1 || !email1.includes('@')) {
            setErrorMsg('Introduce un correo electrónico válido.');
            return;
        }
        if (email1 !== email2) {
            setErrorMsg('Los correos electrónicos no coinciden. Revísalos.');
            return;
        }
        if (!regPassword || regPassword.length < 6) {
            setErrorMsg('La contraseña debe tener al menos 6 caracteres.');
            return;
        }
        if (regPassword !== regPasswordRepeat) {
            setErrorMsg('Las contraseñas no coinciden. Escríbelas de nuevo.');
            return;
        }

        try {
            setLoading(true);
            await registerBasicAccount({
                nombre: regNombre.trim(),
                correo: email1,
                password: regPassword,
                perfil: {
                    apellidos: apellidos.trim(),
                    direccion: direccion.trim(),
                    fecha_nacimiento: fechaNacimiento,
                    ciudad: ciudad.trim(),
                    provincia: provincia.trim(),
                },
            });
            animateExpand();
            setStep(2);
            setView('onboarding');
        } catch (err) {
            setErrorMsg(err.message || 'No se pudo crear la cuenta.');
        } finally {
            setLoading(false);
        }
    };

    const buildCurrentProfilePatch = () => {
        const finalSports = [...deportes];
        if (otroDeporte.trim() && !finalSports.includes(otroDeporte.trim())) {
            finalSports.push(otroDeporte.trim());
        }

        const prsList = [];
        if (prBanca.trim()) prsList.push(`Press Banca: ${prBanca.trim()} kg`);
        if (prSentadilla.trim()) prsList.push(`Sentadilla: ${prSentadilla.trim()} kg`);
        if (prPesoMuerto.trim()) prsList.push(`Peso Muerto: ${prPesoMuerto.trim()} kg`);
        if (prCardio.trim()) prsList.push(`Marca/Cardio: ${prCardio.trim()}`);
        if (recordsExtra.trim()) prsList.push(recordsExtra.trim());

        const patch = {
            // 1/4
            apellidos: apellidos.trim(),
            fecha_nacimiento: fechaNacimiento.trim(),
            ciudad: ciudad.trim(),
            sexo,
            telefono: telefono.trim(),
            provincia: provincia.trim(),
            direccion: direccion.trim(),
            nivel_actividad: nivelActividad,
            horas_sueno: parseFloat(horasSueno) || 0,
            hora_despertar: horaDespertar.trim(),
            hora_dormir: horaDormir.trim(),
            prioridad_principal: prioridadPrincipal,

            // 2/4
            situacion_laboral: situacionLaboral,
            horario_laboral_inicio: Object.values(weeklySchedule).flat()[0]?.inicio || '',
            horario_laboral_fin: Object.values(weeklySchedule).flat()[0]?.fin || '',
            horario_laboral_confirmado: isWeeklyScheduleValid(weeklySchedule),
            horario_semanal: weeklySchedule,
            jornada_partida: Object.values(weeklySchedule).some((ranges) => ranges.length > 1),
            horario_turno2_inicio: Object.values(weeklySchedule).find((ranges) => ranges.length > 1)?.[1]?.inicio || '',
            horario_turno2_fin: Object.values(weeklySchedule).find((ranges) => ranges.length > 1)?.[1]?.fin || '',
            dias_laborables: WEEKDAYS.filter(([day]) => (weeklySchedule[day] || []).length).map(([, label]) => label).join(', '),
            objetivo_horas_semanales: parseFloat(horasSemanales) || 0,
            precio_hora: parseFloat(precioHora) || 0,
            precio_hora_extra: parseFloat(precioHoraExtra) || 0,
            ingresos_fijos: parseFloat(ingresosFijos) || 0,
            gastos_fijos: parseFloat(gastosFijos) || 0,
            saldo_disponible: parseFloat(saldoDisponible) || 0,
            objetivo_ahorro_mensual: parseFloat(metaAhorrar) || 0,
            presupuesto_comida_semanal: parseFloat(presupuestoComida) || 0,

            // 3/4
            peso_actual: parseFloat(pesoActual) || 0,
            altura_cm: parseFloat(alturaCm) || 0,
            peso_objetivo: parseFloat(pesoObjetivo) || 0,
            comidas_al_dia: parseInt(comidasAlDia, 10) || 0,
            objetivo_nutricional: objetivoNutricional,
            tipo_dieta: tipoDieta,
            alergias_intolerancias: alergias.trim(),
            objetivo_agua_litros: parseFloat(aguaLitros) || 0,

            // 4/4
            deportes_practicados: finalSports,
            nivel_experiencia: nivelExperiencia,
            objetivo_entrenos_semanales: parseInt(frecuenciaSemanal, 10) || 0,
            duracion_sesion_minutos: parseInt(duracionSesion, 10) || 0,
            material_disponible: materialDisponible,
            gimnasio_nombre: gimnasioNombre.trim(),
            horario_preferido_gym: horarioPreferidoGym,
            rutina_tipo: rutinaTipo,
            rutina_detalle: rutinaDetalle.trim(),
            pr_press_banca: prBanca.trim(),
            pr_sentadilla: prSentadilla.trim(),
            pr_peso_muerto: prPesoMuerto.trim(),
            pr_cardio: prCardio.trim(),
            records_personales: prsList.join(' | '),
            lesiones_limitaciones: lesiones.trim(),
        };

        if (parseInt(kcalManual, 10) > 0) {
            patch.objetivo_calorico_diario = parseInt(kcalManual, 10);
        }

        return patch;
    };

    const handleNextOnboardingStep = async () => {
        setErrorMsg('');
        if (step === 1 && !ciudad.trim()) {
            setErrorMsg('Dinos al menos tu ciudad para adaptar el clima y las recomendaciones.');
            return;
        }
        try {
            setLoading(true);
            const next = Math.min(4, step + 1);
            await saveOnboardingProgress(buildCurrentProfilePatch(), {
                completed: false,
                skipped: false,
                nextStep: next,
            });
            animateExpand();
            setStep(next);
        } catch (err) {
            setErrorMsg(err.message || 'No se pudo guardar el avance.');
        } finally {
            setLoading(false);
        }
    };

    const handleSkipForLater = async () => {
        try {
            setLoading(true);
            await saveOnboardingProgress(buildCurrentProfilePatch(), {
                completed: true,
                skipped: true,
                nextStep: step,
            });
            if (onCompletedOnboarding) onCompletedOnboarding();
        } finally {
            setLoading(false);
        }
    };

    const handleFinishOnboarding = async () => {
        try {
            setLoading(true);
            await saveOnboardingProgress(buildCurrentProfilePatch(), {
                completed: true,
                skipped: false,
                nextStep: 4,
            });
            if (onCompletedOnboarding) onCompletedOnboarding();
        } catch (err) {
            setErrorMsg(err.message || 'No se pudo finalizar la configuración.');
        } finally {
            setLoading(false);
        }
    };

    const renderChips = (options, selectedValue, onSelect, multi = false) => (
        <View style={styles.chipsWrap}>
            {options.map((opt) => {
                const id = typeof opt === 'string' ? opt : opt.id;
                const label = typeof opt === 'string' ? opt : opt.label;
                const active = multi ? selectedValue.includes(id) : selectedValue === id;
                return (
                    <TouchableOpacity
                        key={id}
                        style={[styles.chip, active && styles.chipActive]}
                        onPress={() => {
                            animateExpand();
                            onSelect(id);
                        }}
                        activeOpacity={0.75}
                    >
                        <Text style={[styles.chipText, active && styles.chipTextActive]}>
                            {label}
                        </Text>
                    </TouchableOpacity>
                );
            })}
        </View>
    );

    const STEP_TITLES = [
        { num: 1, short: 'General', title: 'Tu perfil básico', sub: 'Empieza con los datos clave; al completarlos podrás añadir detalles extra si quieres.' },
        { num: 2, short: 'Economía', title: 'Economía y jornada', sub: 'Paso opcional. Indica tu situación o horario laboral y se desplegarán los ajustes económicos.' },
        { num: 3, short: 'Dieta', title: 'Dieta y biometría', sub: 'Con tus datos podemos estimar calorías y macros. La estimación depende de la información que introduzcas.' },
        { num: 4, short: 'Entreno', title: 'Entrenamiento y récords', sub: 'Elige qué practicas y las preguntas se adaptarán automáticamente a tu deporte.' },
    ];

    const currentStepMeta = STEP_TITLES[step - 1];

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
            >
                <View style={styles.innerWrap}>
                    {/* Brand Header */}
                    <View style={styles.brandHeader}>
                        <View style={styles.logoBadge}>
                            <Text style={styles.logoIcon}>⚡</Text>
                        </View>
                        <Text style={styles.brandTitle}>Organizator</Text>
                        <Text style={styles.brandSub}>
                            {view === 'auth'
                                ? 'Tu organizador personal, financiero y de entrenamiento'
                                : `Hola${regNombre ? `, ${regNombre}` : ''} — adapta Organizator a tu ritmo`}
                        </Text>
                    </View>

                    {errorMsg ? (
                        <View style={styles.errorBanner}>
                            <Text style={styles.errorText}>⚠️ {errorMsg}</Text>
                        </View>
                    ) : null}

                    {infoMsg ? (
                        <View style={[styles.errorBanner, { borderColor: 'rgba(52,211,153,0.4)', backgroundColor: 'rgba(52,211,153,0.12)' }]}>
                            <Text style={[styles.errorText, { color: '#6EE7B7' }]}>✓ {infoMsg}</Text>
                        </View>
                    ) : null}

                    {/* VISTA 1: LOGIN / REGISTRO NORMAL */}
                    {view === 'auth' ? (
                        <View>
                            <View style={styles.modeSwitch}>
                                <TouchableOpacity
                                    style={[styles.modeBtn, authTab === 'login' && styles.modeBtnActive]}
                                    onPress={() => {
                                        setAuthTab('login');
                                        setErrorMsg('');
                                    }}
                                >
                                    <Text style={[styles.modeBtnText, authTab === 'login' && styles.modeBtnTextActive]}>
                                        Iniciar sesión
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.modeBtn, authTab === 'register' && styles.modeBtnActive]}
                                    onPress={() => {
                                        setAuthTab('register');
                                        setErrorMsg('');
                                    }}
                                >
                                    <Text style={[styles.modeBtnText, authTab === 'register' && styles.modeBtnTextActive]}>
                                        Registrarse
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {authTab === 'login' ? (
                                <View style={styles.card}>
                                    <Text style={styles.cardTitle}>Accede a tu cuenta</Text>
                                    <Text style={styles.cardSub}>
                                        Inicia sesión con tu correo y contraseña para recuperar tu perfil.
                                    </Text>

                                    <View style={styles.inputGroup}>
                                        <Text style={styles.label}>Correo electrónico</Text>
                                        <TextInput
                                            style={styles.input}
                                            value={loginEmail}
                                            onChangeText={setLoginEmail}
                                            placeholder="tu@correo.com"
                                            placeholderTextColor="#52525B"
                                            keyboardType="email-address"
                                            autoCapitalize="none"
                                        />
                                    </View>

                                    <View style={styles.inputGroup}>
                                        <Text style={styles.label}>Contraseña</Text>
                                        <TextInput
                                            style={styles.input}
                                            value={loginPassword}
                                            onChangeText={setLoginPassword}
                                            placeholder="••••••••"
                                            placeholderTextColor="#52525B"
                                            secureTextEntry
                                        />
                                    </View>

                                    <TouchableOpacity
                                        style={styles.primaryBtn}
                                        onPress={handleLogin}
                                        disabled={loading}
                                        activeOpacity={0.85}
                                    >
                                        {loading ? (
                                            <ActivityIndicator color="#000000" />
                                        ) : (
                                            <Text style={styles.primaryBtnText}>Entrar</Text>
                                        )}
                                    </TouchableOpacity>

                                    {needsConfirm && (
                                        <TouchableOpacity style={styles.switchHintBtn} onPress={() => runMail(resendVerificationEmail, 'Correo de verificación reenviado.')}>
                                            <Text style={styles.switchHintHighlight}>Reenviar correo de verificación</Text>
                                        </TouchableOpacity>
                                    )}
                                    <TouchableOpacity style={styles.switchHintBtn} onPress={() => runMail(sendPasswordReset, 'Si el correo existe, recibirás un enlace para restablecer tu contraseña.')}>
                                        <Text style={styles.switchHintText}>¿Olvidaste tu contraseña? <Text style={styles.switchHintHighlight}>Recupérala</Text></Text>
                                    </TouchableOpacity>

                                    <TouchableOpacity
                                        style={styles.switchHintBtn}
                                        onPress={() => {
                                            setAuthTab('register');
                                            setErrorMsg('');
                                        }}
                                    >
                                        <Text style={styles.switchHintText}>
                                            ¿Eres nuevo? <Text style={styles.switchHintHighlight}>Crea tu cuenta aquí →</Text>
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            ) : (
                                <View style={styles.card}>
                                    <Text style={styles.cardTitle}>Crear cuenta</Text>
                                    <Text style={styles.cardSub}>
                                        Introduce tus datos personales y de acceso. Los guardaremos en tu perfil.
                                    </Text>

                                    <View style={styles.row2}>
                                        <View style={[styles.inputGroup, styles.colHalf]}>
                                            <Text style={styles.label}>Nombre *</Text>
                                            <TextInput style={styles.input} value={regNombre} onChangeText={setRegNombre} placeholder="Ej. Javier" placeholderTextColor="#52525B" />
                                        </View>
                                        <View style={[styles.inputGroup, styles.colHalf]}>
                                            <Text style={styles.label}>Apellidos *</Text>
                                            <TextInput style={styles.input} value={apellidos} onChangeText={setApellidos} placeholder="Tus apellidos" placeholderTextColor="#52525B" />
                                        </View>
                                    </View>

                                    <View style={styles.row2}>
                                        <View style={[styles.inputGroup, styles.colHalf]}>
                                            <Text style={styles.label}>Dirección</Text>
                                            <TextInput style={styles.input} value={direccion} onChangeText={setDireccion} placeholder="Calle y número" placeholderTextColor="#52525B" />
                                        </View>
                                        <View style={[styles.inputGroup, styles.colHalf]}>
                                            <Text style={styles.label}>Fecha de nacimiento</Text>
                                            <DateTimePickerField style={styles.input} mode="date" value={fechaNacimiento} onChange={setFechaNacimiento} accessibilityLabel="Fecha de nacimiento" />
                                        </View>
                                    </View>

                                    <View style={styles.row2}>
                                        <View style={[styles.inputGroup, styles.colHalf]}>
                                            <Text style={styles.label}>Ciudad</Text>
                                            <TextInput style={styles.input} value={ciudad} onChangeText={setCiudad} placeholder="Ciudad" placeholderTextColor="#52525B" />
                                        </View>
                                        <View style={[styles.inputGroup, styles.colHalf]}>
                                            <Text style={styles.label}>Provincia</Text>
                                            <TextInput style={styles.input} value={provincia} onChangeText={setProvincia} placeholder="Provincia" placeholderTextColor="#52525B" />
                                        </View>
                                    </View>

                                    <View style={styles.inputGroup}>
                                        <Text style={styles.label}>Correo electrónico *</Text>
                                        <TextInput style={styles.input} value={regCorreo} onChangeText={setRegCorreo} placeholder="tu@correo.com" placeholderTextColor="#52525B" keyboardType="email-address" autoCapitalize="none" />
                                    </View>

                                    <View style={styles.inputGroup}>
                                        <View style={styles.labelRow}>
                                            <Text style={styles.label}>Repetir correo electrónico *</Text>
                                            {regCorreoRepeat.length > 0 && (
                                                <Text style={[styles.matchHint, { color: emailsMatch ? '#34D399' : '#FB7185' }]}>
                                                    {emailsMatch ? '✓ Coincide' : 'No coincide'}
                                                </Text>
                                            )}
                                        </View>
                                        <TextInput
                                            style={[
                                                styles.input,
                                                regCorreoRepeat.length > 0 && !emailsMatch && styles.inputError,
                                            ]}
                                            value={regCorreoRepeat}
                                            onChangeText={setRegCorreoRepeat}
                                            placeholder="Vuelve a escribir tu correo"
                                            placeholderTextColor="#52525B"
                                            keyboardType="email-address"
                                            autoCapitalize="none"
                                        />
                                    </View>

                                    <View style={styles.row2}>
                                        <View style={[styles.inputGroup, styles.colHalf]}>
                                            <Text style={styles.label}>Contraseña * (mín. 6)</Text>
                                            <TextInput style={styles.input} value={regPassword} onChangeText={setRegPassword} placeholder="••••••••" placeholderTextColor="#52525B" secureTextEntry />
                                        </View>
                                        <View style={[styles.inputGroup, styles.colHalf]}>
                                            <View style={styles.labelRow}>
                                                <Text style={styles.label}>Confirmar contraseña *</Text>
                                                {regPasswordRepeat.length > 0 && <Text style={[styles.matchHint, { color: passwordsMatch ? '#34D399' : '#FB7185' }]}>{passwordsMatch ? '✓' : 'No coincide'}</Text>}
                                            </View>
                                            <TextInput style={[styles.input, regPasswordRepeat.length > 0 && !passwordsMatch && styles.inputError]} value={regPasswordRepeat} onChangeText={setRegPasswordRepeat} placeholder="Repite la contraseña" placeholderTextColor="#52525B" secureTextEntry />
                                        </View>
                                    </View>

                                    <TouchableOpacity
                                        style={styles.primaryBtn}
                                        onPress={handleBasicRegister}
                                        disabled={loading}
                                        activeOpacity={0.85}
                                    >
                                        {loading ? (
                                            <ActivityIndicator color="#000000" />
                                        ) : (
                                            <Text style={styles.primaryBtnText}>Crear cuenta y continuar →</Text>
                                        )}
                                    </TouchableOpacity>
                                </View>
                            )}
                        </View>
                    ) : (
                        /* VISTA 2: CUESTIONARIO DINÁMICO EN 4 PASOS (POST-REGISTRO) */
                        <View>
                            <View style={styles.stepperCard}>
                                <View style={styles.stepperTop}>
                                    <Text style={styles.stepCounter}>{step}/4 · {currentStepMeta.short}</Text>
                                    <TouchableOpacity onPress={handleSkipForLater} disabled={loading}>
                                        <Text style={styles.laterLink}>Completar más tarde →</Text>
                                    </TouchableOpacity>
                                </View>
                                <View style={styles.progressTrack}>
                                    {[1, 2, 3, 4].map((idx) => (
                                        <View
                                            key={idx}
                                            style={[
                                                styles.progressSegment,
                                                idx <= step && styles.progressSegmentActive,
                                            ]}
                                        />
                                    ))}
                                </View>
                                <View style={styles.stepTabsRow}>
                                    {STEP_TITLES.map((item) => {
                                        const isCurrent = item.num === step;
                                        const isDone = item.num < step;
                                        return (
                                            <TouchableOpacity
                                                key={item.num}
                                                style={styles.stepTab}
                                                onPress={() => {
                                                    animateExpand();
                                                    setErrorMsg('');
                                                    setStep(item.num);
                                                }}
                                            >
                                                <Text style={[
                                                    styles.stepTabText,
                                                    isCurrent && styles.stepTabTextActive,
                                                    isDone && styles.stepTabTextDone,
                                                ]}>
                                                    {item.num}. {item.short}
                                                </Text>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            </View>

                            <View style={styles.card}>
                                <Text style={styles.cardTitle}>{step}/4 — {currentStepMeta.title}</Text>
                                <Text style={styles.cardSub}>{currentStepMeta.sub}</Text>

                                {/* PASO 1/4 DINÁMICO: GENERAL */}
                                {step === 1 && (
                                    <View>
                                        <View style={styles.row2}>
                                            <View style={[styles.inputGroup, styles.colHalf]}>
                                                <Text style={styles.label}>Apellidos</Text>
                                                <TextInput
                                                    style={styles.input}
                                                    value={apellidos}
                                                    onChangeText={setApellidos}
                                                    placeholder="Tus apellidos"
                                                    placeholderTextColor="#52525B"
                                                />
                                            </View>
                                            <View style={[styles.inputGroup, styles.colHalf]}>
                                                <Text style={styles.label}>Fecha nacimiento</Text>
                                                <DateTimePickerField style={styles.input} mode="date" value={fechaNacimiento} onChange={setFechaNacimiento} />
                                            </View>
                                        </View>

                                        <View style={styles.row2}>
                                            <View style={[styles.inputGroup, styles.colHalf]}>
                                                <Text style={styles.label}>Ciudad * (para clima y entorno)</Text>
                                                <TextInput style={styles.input} value={ciudad} onChangeText={setCiudad} placeholder="Ciudad" placeholderTextColor="#52525B" />
                                            </View>
                                            <View style={[styles.inputGroup, styles.colHalf]}>
                                                <Text style={styles.label}>Provincia</Text>
                                                <TextInput style={styles.input} value={provincia} onChangeText={setProvincia} placeholder="Provincia" placeholderTextColor="#52525B" />
                                            </View>
                                        </View>

                                        <View style={styles.inputGroup}>
                                            <Text style={styles.label}>Sexo biológico (para cálculo metabólico)</Text>
                                            {renderChips(
                                                [
                                                    { id: 'hombre', label: 'Hombre' },
                                                    { id: 'mujer', label: 'Mujer' },
                                                    { id: 'otro', label: 'Prefiero no decir' },
                                                ],
                                                sexo,
                                                setSexo
                                            )}
                                        </View>

                                        {!showExtraStep1 ? (
                                            <TouchableOpacity
                                                style={styles.revealBtn}
                                                onPress={() => {
                                                    animateExpand();
                                                    setExpandStep1(true);
                                                }}
                                            >
                                                <Text style={styles.revealBtnText}>
                                                    + Añadir contacto, descanso y prioridad (opcional)
                                                </Text>
                                            </TouchableOpacity>
                                        ) : (
                                            <View style={styles.dynamicBlock}>
                                                <Text style={styles.dynamicBadge}>✨ Preguntas complementarias desbloqueadas</Text>

                                                <View style={styles.row2}>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Teléfono</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={telefono}
                                                            onChangeText={setTelefono}
                                                            placeholder="600 123 456"
                                                            placeholderTextColor="#52525B"
                                                            keyboardType="phone-pad"
                                                        />
                                                    </View>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Dirección (opcional)</Text>
                                                        <TextInput style={styles.input} value={direccion} onChangeText={setDireccion} placeholder="Calle y número" placeholderTextColor="#52525B" />
                                                    </View>
                                                </View>

                                                <View style={styles.inputGroup}>
                                                    <Text style={styles.label}>Actividad diaria (fuera del entreno)</Text>
                                                    {renderChips(
                                                        [
                                                            { id: 'sedentario', label: 'Oficina' },
                                                            { id: 'ligero', label: 'Ligero' },
                                                            { id: 'moderado', label: 'Moderado' },
                                                            { id: 'activo', label: 'Físico' },
                                                            { id: 'muy_activo', label: 'Muy intenso' },
                                                        ],
                                                        nivelActividad,
                                                        setNivelActividad
                                                    )}
                                                </View>

                                                <View style={styles.row3}>
                                                    <View style={[styles.inputGroup, styles.colThird]}>
                                                        <Text style={styles.label}>Sueño (h)</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={horasSueno}
                                                            onChangeText={setHorasSueno}
                                                            keyboardType="decimal-pad"
                                                            placeholder="7.5"
                                                            placeholderTextColor="#52525B"
                                                        />
                                                    </View>
                                                    <View style={[styles.inputGroup, styles.colThird]}>
                                                        <Text style={styles.label}>Despertar</Text>
                                                        <DateTimePickerField style={styles.input} mode="time" value={horaDespertar} onChange={setHoraDespertar} />
                                                    </View>
                                                    <View style={[styles.inputGroup, styles.colThird]}>
                                                        <Text style={styles.label}>Dormir</Text>
                                                        <DateTimePickerField style={styles.input} mode="time" value={horaDormir} onChange={setHoraDormir} />
                                                    </View>
                                                </View>

                                                <View style={styles.inputGroupLast}>
                                                    <Text style={styles.label}>Tu prioridad principal hoy</Text>
                                                    {renderChips(
                                                        [
                                                            { id: 'musculo', label: '💪 Ganar músculo' },
                                                            { id: 'grasa', label: '🔥 Perder grasa' },
                                                            { id: 'ahorro', label: '💰 Ahorro' },
                                                            { id: 'equilibrio', label: '⚖️ Equilibrio' },
                                                        ],
                                                        prioridadPrincipal,
                                                        setPrioridadPrincipal
                                                    )}
                                                </View>
                                            </View>
                                        )}
                                    </View>
                                )}

                                {/* PASO 2/4 DINÁMICO: ECONOMÍA Y JORNADA (OPCIONAL) */}
                                {step === 2 && (
                                    <View>
                                        <View style={styles.inputGroup}>
                                            <Text style={styles.label}>Situación laboral actual</Text>
                                            {renderChips(
                                                [
                                                    { id: 'asalariado', label: 'Asalariado' },
                                                    { id: 'autonomo', label: 'Autónomo / Horas' },
                                                    { id: 'turnos', label: 'Turnos rotativos' },
                                                    { id: 'estudiante', label: 'Estudiante / Otro' },
                                                ],
                                                situacionLaboral,
                                                setSituacionLaboral
                                            )}
                                        </View>

                                        <View style={styles.inputGroup}>
                                            <Text style={styles.label}>Horario laboral semanal</Text>
                                            <WeeklyScheduleEditor value={weeklySchedule} onChange={setWeeklySchedule} inputStyle={styles.input} />
                                        </View>

                                        {!showExtraStep2 ? (
                                            <TouchableOpacity
                                                style={styles.revealBtn}
                                                onPress={() => {
                                                    animateExpand();
                                                    setExpandStep2(true);
                                                }}
                                            >
                                                <Text style={styles.revealBtnText}>
                                                    + Configurar ingresos, gastos fijos y meta de ahorro (opcional)
                                                </Text>
                                            </TouchableOpacity>
                                        ) : (
                                            <View style={styles.dynamicBlock}>
                                                <Text style={styles.dynamicBadge}>✨ Opciones de jornada y economía</Text>

                                                <View style={styles.row2}>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Horas semanales</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={horasSemanales}
                                                            onChangeText={setHorasSemanales}
                                                            keyboardType="decimal-pad"
                                                            placeholder="40"
                                                            placeholderTextColor="#52525B"
                                                        />
                                                    </View>
                                                </View>

                                                <View style={styles.row2}>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Precio €/hora</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={precioHora}
                                                            onChangeText={setPrecioHora}
                                                            keyboardType="decimal-pad"
                                                            placeholder="Ej. 15"
                                                            placeholderTextColor="#52525B"
                                                        />
                                                    </View>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Precio €/h extra</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={precioHoraExtra}
                                                            onChangeText={setPrecioHoraExtra}
                                                            keyboardType="decimal-pad"
                                                            placeholder="Ej. 22"
                                                            placeholderTextColor="#52525B"
                                                        />
                                                    </View>
                                                </View>

                                                <View style={styles.row2}>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Ingresos fijos (€/mes)</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={ingresosFijos}
                                                            onChangeText={setIngresosFijos}
                                                            keyboardType="decimal-pad"
                                                            placeholder="Ej. 1800"
                                                            placeholderTextColor="#52525B"
                                                        />
                                                    </View>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Gastos fijos (€/mes)</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={gastosFijos}
                                                            onChangeText={setGastosFijos}
                                                            keyboardType="decimal-pad"
                                                            placeholder="Ej. 750"
                                                            placeholderTextColor="#52525B"
                                                        />
                                                    </View>
                                                </View>

                                                <View style={styles.row2}>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Saldo disponible (€)</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={saldoDisponible}
                                                            onChangeText={setSaldoDisponible}
                                                            keyboardType="decimal-pad"
                                                            placeholder="Ej. 2500"
                                                            placeholderTextColor="#52525B"
                                                        />
                                                    </View>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Meta ahorrar (€/mes)</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={metaAhorrar}
                                                            onChangeText={setMetaAhorrar}
                                                            keyboardType="decimal-pad"
                                                            placeholder="Ej. 500"
                                                            placeholderTextColor="#52525B"
                                                        />
                                                    </View>
                                                </View>

                                                <View style={styles.inputGroupLast}>
                                                    <Text style={styles.label}>Presupuesto semanal comida (€)</Text>
                                                    <TextInput
                                                        style={styles.input}
                                                        value={presupuestoComida}
                                                        onChangeText={setPresupuestoComida}
                                                        keyboardType="decimal-pad"
                                                        placeholder="Ej. 70"
                                                        placeholderTextColor="#52525B"
                                                    />
                                                </View>
                                            </View>
                                        )}
                                    </View>
                                )}

                                {/* PASO 3/4 DINÁMICO: DIETA Y BIOMETRÍA */}
                                {step === 3 && (
                                    <View>
                                        <View style={styles.row3}>
                                            <View style={[styles.inputGroup, styles.colThird]}>
                                                <Text style={styles.label}>Peso (kg)</Text>
                                                <TextInput
                                                    style={styles.input}
                                                    value={pesoActual}
                                                    onChangeText={setPesoActual}
                                                    keyboardType="decimal-pad"
                                                    placeholder="75"
                                                    placeholderTextColor="#52525B"
                                                />
                                            </View>
                                            <View style={[styles.inputGroup, styles.colThird]}>
                                                <Text style={styles.label}>Altura (cm)</Text>
                                                <TextInput
                                                    style={styles.input}
                                                    value={alturaCm}
                                                    onChangeText={setAlturaCm}
                                                    keyboardType="decimal-pad"
                                                    placeholder="178"
                                                    placeholderTextColor="#52525B"
                                                />
                                            </View>
                                            <View style={[styles.inputGroup, styles.colThird]}>
                                                <Text style={styles.label}>Objetivo (kg)</Text>
                                                <TextInput
                                                    style={styles.input}
                                                    value={pesoObjetivo}
                                                    onChangeText={setPesoObjetivo}
                                                    keyboardType="decimal-pad"
                                                    placeholder="72"
                                                    placeholderTextColor="#52525B"
                                                />
                                            </View>
                                        </View>

                                        <View style={styles.inputGroup}>
                                            <Text style={styles.label}>Comidas al día</Text>
                                            {renderChips(
                                                ['2', '3', '4', '5', '6'],
                                                comidasAlDia,
                                                setComidasAlDia
                                            )}
                                        </View>

                                        {!showExtraStep3 ? (
                                            <TouchableOpacity
                                                style={styles.revealBtn}
                                                onPress={() => {
                                                    animateExpand();
                                                    setExpandStep3(true);
                                                }}
                                            >
                                                <Text style={styles.revealBtnText}>
                                                    + Introduce peso y altura para calcular tus calorías o pulsa aquí
                                                </Text>
                                            </TouchableOpacity>
                                        ) : (
                                            <View style={styles.dynamicBlock}>
                                                <Text style={styles.dynamicBadge}>🎯 Plan nutricional adaptado para ti</Text>

                                                <View style={styles.inputGroup}>
                                                    <Text style={styles.label}>Objetivo nutricional</Text>
                                                    {renderChips(
                                                        [
                                                            { id: 'definicion', label: '🔥 Perder grasa' },
                                                            { id: 'mantenimiento', label: '⚖️ Mantener' },
                                                            { id: 'volumen', label: '💪 Ganar masa' },
                                                        ],
                                                        objetivoNutricional,
                                                        setObjetivoNutricional
                                                    )}
                                                </View>

                                                <View style={styles.inputGroup}>
                                                    <Text style={styles.label}>Tipo de alimentación</Text>
                                                    {renderChips(
                                                        [
                                                            { id: 'omnivora', label: 'Omnívora' },
                                                            { id: 'vegetariana', label: 'Vegetariana' },
                                                            { id: 'vegana', label: 'Vegana' },
                                                            { id: 'ayuno', label: 'Ayuno 16/8' },
                                                            { id: 'sin_gluten', label: 'Sin gluten' },
                                                        ],
                                                        tipoDieta,
                                                        setTipoDieta
                                                    )}
                                                </View>

                                                <View style={styles.row2}>
                                                    <View style={[styles.inputGroup, { flex: 1.5 }]}>
                                                        <Text style={styles.label}>Alergias o alimentos evitados</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={alergias}
                                                            onChangeText={setAlergias}
                                                            placeholder="Ej. lactosa, nueces..."
                                                            placeholderTextColor="#52525B"
                                                        />
                                                    </View>
                                                    <View style={[styles.inputGroup, { flex: 0.7 }]}>
                                                        <Text style={styles.label}>Agua (L/día)</Text>
                                                        <TextInput
                                                            style={styles.input}
                                                            value={aguaLitros}
                                                            onChangeText={setAguaLitros}
                                                            keyboardType="decimal-pad"
                                                            placeholder="2.5"
                                                            placeholderTextColor="#52525B"
                                                        />
                                                    </View>
                                                </View>

                                                <View style={styles.aiPreviewCard}>
                                                    <Text style={styles.aiPreviewTitle}>Estimación diaria de referencia</Text>
                                                    <Text style={styles.aiPreviewSub}>
                                                        {nutritionPreview.tmb != null ? `TMB estimada: ${nutritionPreview.tmb} kcal · Mantenimiento estimado: ${nutritionPreview.maintenance ?? '—'} kcal` : 'Completa peso, altura, fecha de nacimiento, sexo, actividad y objetivo para ver la estimación.'}
                                                    </Text>
                                                    <View style={styles.macroGrid}>
                                                        <View style={styles.macroCell}>
                                                            <Text style={[styles.macroVal, { color: '#F59E0B' }]}>
                                                                {kcalManual ? kcalManual : nutritionPreview.targetKcal}
                                                            </Text>
                                                            <Text style={styles.macroLbl}>kcal/día</Text>
                                                        </View>
                                                        <View style={styles.macroCell}>
                                                            <Text style={[styles.macroVal, { color: '#38BDF8' }]}>
                                                                {nutritionPreview.proteinG ?? '—'}{nutritionPreview.proteinG != null ? 'g' : ''}
                                                            </Text>
                                                            <Text style={styles.macroLbl}>Proteína</Text>
                                                        </View>
                                                        <View style={styles.macroCell}>
                                                            <Text style={[styles.macroVal, { color: '#34D399' }]}>
                                                                {nutritionPreview.carbsG ?? '—'}{nutritionPreview.carbsG != null ? 'g' : ''}
                                                            </Text>
                                                            <Text style={styles.macroLbl}>Carbos</Text>
                                                        </View>
                                                        <View style={styles.macroCell}>
                                                            <Text style={[styles.macroVal, { color: '#FB7185' }]}>
                                                                {nutritionPreview.fatsG ?? '—'}{nutritionPreview.fatsG != null ? 'g' : ''}
                                                            </Text>
                                                            <Text style={styles.macroLbl}>Grasas</Text>
                                                        </View>
                                                    </View>
                                                    <TextInput
                                                        style={[styles.input, { marginTop: 10, paddingVertical: 8, fontSize: 13 }]}
                                                        value={kcalManual}
                                                        onChangeText={setKcalManual}
                                                        keyboardType="decimal-pad"
                                                        placeholder={`Ajuste manual kcal (sugerido: ${nutritionPreview.targetKcal})`}
                                                        placeholderTextColor="#52525B"
                                                    />
                                                </View>
                                            </View>
                                        )}
                                    </View>
                                )}

                                {/* PASO 4/4 DINÁMICO: ENTRENAMIENTO ADAPTADO AL DEPORTE */}
                                {step === 4 && (
                                    <View>
                                        <View style={styles.inputGroup}>
                                            <Text style={styles.label}>¿Qué deporte(s) practicas? (elige para adaptar las preguntas)</Text>
                                            {renderChips(SPORTS_OPTIONS, deportes, toggleSport, true)}
                                            <TextInput
                                                style={[styles.input, { marginTop: 8 }]}
                                                value={otroDeporte}
                                                onChangeText={setOtroDeporte}
                                                placeholder="Otro deporte (ej. Escalada, Tenis, Baloncesto...)"
                                                placeholderTextColor="#52525B"
                                            />
                                        </View>

                                        <View style={styles.inputGroup}>
                                            <Text style={styles.label}>Frecuencia semanal (días / semana)</Text>
                                            {renderChips(
                                                ['1', '2', '3', '4', '5', '6', '7'],
                                                frecuenciaSemanal,
                                                setFrecuenciaSemanal
                                            )}
                                        </View>

                                        {!showExtraStep4 ? (
                                            <TouchableOpacity
                                                style={styles.revealBtn}
                                                onPress={() => {
                                                    animateExpand();
                                                    setExpandStep4(true);
                                                }}
                                            >
                                                <Text style={styles.revealBtnText}>
                                                    Selecciona un deporte arriba o pulsa aquí para configurar rutina y récords
                                                </Text>
                                            </TouchableOpacity>
                                        ) : (
                                            <View style={styles.dynamicBlock}>
                                                <Text style={styles.dynamicBadge}>🏋️‍♂️ Preguntas adaptadas a tu entreno</Text>

                                                <View style={styles.row2}>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Nivel</Text>
                                                        {renderChips(
                                                            [
                                                                { id: 'principiante', label: 'Principiante' },
                                                                { id: 'intermedio', label: 'Intermedio' },
                                                                { id: 'avanzado', label: 'Avanzado' },
                                                            ],
                                                            nivelExperiencia,
                                                            setNivelExperiencia
                                                        )}
                                                    </View>
                                                    <View style={[styles.inputGroup, styles.colHalf]}>
                                                        <Text style={styles.label}>Duración (min)</Text>
                                                        {renderChips(
                                                            ['45', '60', '75', '90'],
                                                            duracionSesion,
                                                            setDuracionSesion
                                                        )}
                                                    </View>
                                                </View>

                                                {doesStrengthTraining && (
                                                    <View>
                                                        <View style={styles.inputGroup}>
                                                            <Text style={styles.label}>Material / lugar habitual</Text>
                                                            {renderChips(
                                                                [
                                                                    { id: 'gimnasio_comercial', label: 'Gimnasio' },
                                                                    { id: 'gym_casa', label: 'Gym en casa' },
                                                                    { id: 'calistenia', label: 'Calistenia' },
                                                                ],
                                                                materialDisponible,
                                                                setMaterialDisponible
                                                            )}
                                                        </View>

                                                        <View style={styles.inputGroup}>
                                                            <Text style={styles.label}>Nombre de tu gimnasio</Text>
                                                            <TextInput
                                                                style={styles.input}
                                                                value={gimnasioNombre}
                                                                onChangeText={setGimnasioNombre}
                                                                placeholder="Ej. Basic-Fit Avenida Adolfo Suárez"
                                                                placeholderTextColor="#52525B"
                                                            />
                                                        </View>

                                                        <View style={styles.inputGroup}>
                                                            <Text style={styles.label}>Horario preferido para entrenar</Text>
                                                            {renderChips(
                                                                [
                                                                    { id: 'mañana', label: 'Mañana' },
                                                                    { id: 'mediodia', label: 'Mediodía' },
                                                                    { id: 'tarde', label: 'Tarde' },
                                                                    { id: 'noche', label: 'Noche' },
                                                                ],
                                                                horarioPreferidoGym,
                                                                setHorarioPreferidoGym
                                                            )}
                                                        </View>

                                                        <View style={styles.inputGroup}>
                                                            <Text style={styles.label}>Rutina de ejercicios</Text>
                                                            {renderChips(ROUTINE_OPTIONS, rutinaTipo, setRutinaTipo)}
                                                            <TextInput
                                                                style={[styles.input, { marginTop: 8, minHeight: 62, textAlignVertical: 'top' }]}
                                                                value={rutinaDetalle}
                                                                onChangeText={setRutinaDetalle}
                                                                placeholder="Ejercicios o días clave (ej. Lunes pecho/tríceps, Miércoles pierna...)"
                                                                placeholderTextColor="#52525B"
                                                                multiline
                                                            />
                                                        </View>

                                                        <View style={styles.row3}>
                                                            <View style={[styles.inputGroup, styles.colThird]}>
                                                                <Text style={styles.label}>Banca (kg)</Text>
                                                                <TextInput
                                                                    style={styles.input}
                                                                    value={prBanca}
                                                                    onChangeText={setPrBanca}
                                                                    keyboardType="decimal-pad"
                                                                    placeholder="85"
                                                                    placeholderTextColor="#52525B"
                                                                />
                                                            </View>
                                                            <View style={[styles.inputGroup, styles.colThird]}>
                                                                <Text style={styles.label}>Sentadilla</Text>
                                                                <TextInput
                                                                    style={styles.input}
                                                                    value={prSentadilla}
                                                                    onChangeText={setPrSentadilla}
                                                                    keyboardType="decimal-pad"
                                                                    placeholder="110"
                                                                    placeholderTextColor="#52525B"
                                                                />
                                                            </View>
                                                            <View style={[styles.inputGroup, styles.colThird]}>
                                                                <Text style={styles.label}>Peso Muerto</Text>
                                                                <TextInput
                                                                    style={styles.input}
                                                                    value={prPesoMuerto}
                                                                    onChangeText={setPrPesoMuerto}
                                                                    keyboardType="decimal-pad"
                                                                    placeholder="140"
                                                                    placeholderTextColor="#52525B"
                                                                />
                                                            </View>
                                                        </View>
                                                    </View>
                                                )}

                                                {(doesCardioOrFieldSport || !doesStrengthTraining) && (
                                                    <View style={styles.row2}>
                                                        <View style={[styles.inputGroup, styles.colHalf]}>
                                                            <Text style={styles.label}>Marca / Récord principal</Text>
                                                            <TextInput
                                                                style={styles.input}
                                                                value={prCardio}
                                                                onChangeText={setPrCardio}
                                                                placeholder="Ej. 5K en 24 min"
                                                                placeholderTextColor="#52525B"
                                                            />
                                                        </View>
                                                        <View style={[styles.inputGroup, styles.colHalf]}>
                                                            <Text style={styles.label}>Otros récords / nivel</Text>
                                                            <TextInput
                                                                style={styles.input}
                                                                value={recordsExtra}
                                                                onChangeText={setRecordsExtra}
                                                                placeholder="Ej. Nivel 3.5 pádel"
                                                                placeholderTextColor="#52525B"
                                                            />
                                                        </View>
                                                    </View>
                                                )}

                                                <View style={styles.inputGroupLast}>
                                                    <Text style={styles.label}>Lesiones o molestias físicas (opcional)</Text>
                                                    <TextInput
                                                        style={styles.input}
                                                        value={lesiones}
                                                        onChangeText={setLesiones}
                                                        placeholder="Ninguna, o ej. molestia en hombro derecho..."
                                                        placeholderTextColor="#52525B"
                                                    />
                                                </View>
                                            </View>
                                        )}
                                    </View>
                                )}

                                {/* Botones del Wizard */}
                                <View style={styles.wizardFooter}>
                                    {step > 1 && (
                                        <TouchableOpacity
                                            style={styles.secondaryBtn}
                                            onPress={() => {
                                                animateExpand();
                                                setErrorMsg('');
                                                setStep(step - 1);
                                            }}
                                            disabled={loading}
                                        >
                                            <Text style={styles.secondaryBtnText}>← Anterior</Text>
                                        </TouchableOpacity>
                                    )}

                                    {step === 2 && (
                                        <TouchableOpacity
                                            style={styles.skipBtn}
                                            onPress={() => {
                                                animateExpand();
                                                setErrorMsg('');
                                                setStep(3);
                                            }}
                                            disabled={loading}
                                        >
                                            <Text style={styles.skipBtnText}>Saltar</Text>
                                        </TouchableOpacity>
                                    )}

                                    {step < 4 ? (
                                        <TouchableOpacity
                                            style={[styles.primaryBtn, { flex: 1.5, marginTop: 0 }]}
                                            onPress={handleNextOnboardingStep}
                                            disabled={loading}
                                            activeOpacity={0.85}
                                        >
                                            {loading ? (
                                                <ActivityIndicator color="#000000" />
                                            ) : (
                                                <Text style={styles.primaryBtnText}>Siguiente ({step}/4) →</Text>
                                            )}
                                        </TouchableOpacity>
                                    ) : (
                                        <TouchableOpacity
                                            style={[styles.primaryBtn, { flex: 1.6, marginTop: 0, backgroundColor: '#34D399' }]}
                                            onPress={handleFinishOnboarding}
                                            disabled={loading}
                                            activeOpacity={0.85}
                                        >
                                            {loading ? (
                                                <ActivityIndicator color="#000000" />
                                            ) : (
                                                <Text style={styles.primaryBtnText}>Guardar y entrar ✨</Text>
                                            )}
                                        </TouchableOpacity>
                                    )}
                                </View>
                            </View>
                        </View>
                    )}
                </View>
            </ScrollView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#000000',
    },
    scrollContent: {
        paddingHorizontal: 18,
        paddingTop: 28,
        paddingBottom: 48,
    },
    innerWrap: {
        width: '100%',
        maxWidth: 520,
        alignSelf: 'center',
    },
    brandHeader: {
        alignItems: 'center',
        marginBottom: 20,
    },
    logoBadge: {
        width: 52,
        height: 52,
        borderRadius: 16,
        backgroundColor: '#111114',
        borderWidth: 1,
        borderColor: '#27272E',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 10,
    },
    logoIcon: {
        fontSize: 24,
    },
    brandTitle: {
        color: '#FAFAFA',
        fontSize: 28,
        fontWeight: '800',
        letterSpacing: -0.6,
    },
    brandSub: {
        color: '#A1A1AA',
        fontSize: 13,
        textAlign: 'center',
        marginTop: 4,
        lineHeight: 18,
    },
    modeSwitch: {
        flexDirection: 'row',
        backgroundColor: '#111114',
        borderRadius: 14,
        padding: 4,
        borderWidth: 1,
        borderColor: '#232329',
        marginBottom: 16,
    },
    modeBtn: {
        flex: 1,
        paddingVertical: 10,
        borderRadius: 10,
        alignItems: 'center',
    },
    modeBtnActive: {
        backgroundColor: '#FAFAFA',
    },
    modeBtnText: {
        color: '#A1A1AA',
        fontSize: 14,
        fontWeight: '600',
    },
    modeBtnTextActive: {
        color: '#000000',
        fontWeight: '700',
    },
    errorBanner: {
        backgroundColor: 'rgba(251, 113, 133, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(251, 113, 133, 0.35)',
        borderRadius: 12,
        padding: 12,
        marginBottom: 14,
    },
    errorText: {
        color: '#FDA4AF',
        fontSize: 13,
        fontWeight: '600',
    },
    stepperCard: {
        backgroundColor: '#111114',
        borderRadius: 18,
        padding: 14,
        borderWidth: 1,
        borderColor: '#232329',
        marginBottom: 14,
    },
    stepperTop: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
    },
    stepCounter: {
        color: '#FAFAFA',
        fontSize: 13,
        fontWeight: '700',
    },
    laterLink: {
        color: '#38BDF8',
        fontSize: 12,
        fontWeight: '600',
    },
    progressTrack: {
        flexDirection: 'row',
        gap: 6,
        marginBottom: 10,
    },
    progressSegment: {
        flex: 1,
        height: 5,
        borderRadius: 4,
        backgroundColor: '#27272E',
    },
    progressSegmentActive: {
        backgroundColor: '#38BDF8',
    },
    stepTabsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    stepTab: {
        paddingVertical: 2,
    },
    stepTabText: {
        color: '#52525B',
        fontSize: 11,
        fontWeight: '600',
    },
    stepTabTextActive: {
        color: '#38BDF8',
        fontWeight: '700',
    },
    stepTabTextDone: {
        color: '#34D399',
    },
    card: {
        backgroundColor: '#111114',
        borderRadius: 20,
        padding: 18,
        borderWidth: 1,
        borderColor: '#232329',
        marginBottom: 18,
    },
    cardTitle: {
        color: '#FAFAFA',
        fontSize: 19,
        fontWeight: '700',
        marginBottom: 4,
    },
    cardSub: {
        color: '#A1A1AA',
        fontSize: 12.5,
        lineHeight: 18,
        marginBottom: 16,
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    matchHint: {
        fontSize: 11.5,
        fontWeight: '700',
        marginBottom: 5,
    },
    inputGroup: {
        marginBottom: 12,
    },
    inputGroupLast: {
        marginBottom: 6,
    },
    label: {
        color: '#A1A1AA',
        fontSize: 12.5,
        marginBottom: 5,
        fontWeight: '500',
    },
    input: {
        backgroundColor: '#18181C',
        color: '#FAFAFA',
        borderRadius: 12,
        paddingHorizontal: 13,
        paddingVertical: 11,
        fontSize: 14.5,
        borderWidth: 1,
        borderColor: '#27272E',
    },
    inputError: {
        borderColor: 'rgba(251, 113, 133, 0.55)',
    },
    row2: {
        flexDirection: 'row',
        gap: 10,
    },
    colHalf: {
        flex: 1,
    },
    row3: {
        flexDirection: 'row',
        gap: 8,
    },
    colThird: {
        flex: 1,
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 7,
    },
    chip: {
        backgroundColor: '#18181C',
        borderRadius: 10,
        paddingHorizontal: 11,
        paddingVertical: 8,
        borderWidth: 1,
        borderColor: '#27272E',
    },
    chipActive: {
        backgroundColor: 'rgba(56, 189, 248, 0.16)',
        borderColor: '#38BDF8',
    },
    chipText: {
        color: '#A1A1AA',
        fontSize: 12.5,
        fontWeight: '600',
    },
    chipTextActive: {
        color: '#38BDF8',
        fontWeight: '700',
    },
    revealBtn: {
        backgroundColor: '#18181C',
        borderRadius: 12,
        borderWidth: 1,
        borderColor: '#27272E',
        borderStyle: 'dashed',
        paddingVertical: 12,
        paddingHorizontal: 14,
        alignItems: 'center',
        marginTop: 4,
        marginBottom: 4,
    },
    revealBtnText: {
        color: '#38BDF8',
        fontSize: 12.5,
        fontWeight: '600',
        textAlign: 'center',
    },
    dynamicBlock: {
        marginTop: 8,
        paddingTop: 14,
        borderTopWidth: 1,
        borderTopColor: '#232329',
    },
    dynamicBadge: {
        color: '#34D399',
        fontSize: 12,
        fontWeight: '700',
        marginBottom: 12,
    },
    toggleRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#18181C',
        borderWidth: 1,
        borderColor: '#27272E',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        marginBottom: 12,
    },
    toggleRowActive: {
        borderColor: '#38BDF8',
    },
    toggleText: {
        color: '#E4E4E7',
        fontSize: 13.5,
        fontWeight: '600',
    },
    toggleState: {
        color: '#71717A',
        fontSize: 13,
        fontWeight: '700',
    },
    aiPreviewCard: {
        backgroundColor: '#18181C',
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: 'rgba(52, 211, 153, 0.3)',
        marginTop: 4,
    },
    aiPreviewTitle: {
        color: '#34D399',
        fontSize: 13,
        fontWeight: '700',
        marginBottom: 3,
    },
    aiPreviewSub: {
        color: '#A1A1AA',
        fontSize: 11.5,
        marginBottom: 10,
    },
    macroGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        gap: 6,
    },
    macroCell: {
        flex: 1,
        backgroundColor: '#111114',
        borderRadius: 10,
        paddingVertical: 8,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#232329',
    },
    macroVal: {
        fontSize: 15,
        fontWeight: '800',
    },
    macroLbl: {
        color: '#71717A',
        fontSize: 10.5,
        marginTop: 2,
    },
    primaryBtn: {
        backgroundColor: '#FAFAFA',
        borderRadius: 13,
        paddingVertical: 14,
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 8,
    },
    primaryBtnText: {
        color: '#000000',
        fontSize: 14.5,
        fontWeight: '700',
    },
    secondaryBtn: {
        backgroundColor: '#18181C',
        borderRadius: 13,
        paddingVertical: 14,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#27272E',
    },
    secondaryBtnText: {
        color: '#E4E4E7',
        fontSize: 13.5,
        fontWeight: '600',
    },
    skipBtn: {
        backgroundColor: '#18181C',
        borderRadius: 13,
        paddingVertical: 14,
        paddingHorizontal: 14,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#27272E',
    },
    skipBtnText: {
        color: '#A1A1AA',
        fontSize: 13.5,
        fontWeight: '600',
    },
    wizardFooter: {
        flexDirection: 'row',
        gap: 8,
        marginTop: 14,
    },
    switchHintBtn: {
        marginTop: 16,
        alignItems: 'center',
    },
    switchHintText: {
        color: '#71717A',
        fontSize: 13,
    },
    switchHintHighlight: {
        color: '#38BDF8',
        fontWeight: '700',
    },
});
