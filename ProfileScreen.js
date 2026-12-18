import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    Alert,
    ActivityIndicator,
} from 'react-native';
import { TextInput } from './DecimalTextInput';
import { getStoreState, updateProfileAndGoals, logoutUser, getAuthSession, deleteAccount } from './dataStore';
import NotificationSettings from './NotificationSettings';
import DeleteAccountModal from './DeleteAccountModal';
import { clearNotificationData } from './notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import DateTimePickerField from './DateTimePickerField';
import WeeklyScheduleEditor, { getWeeklySchedule, isWeeklyScheduleValid, WEEKDAYS } from './WeeklyScheduleEditor';
import PrimaryGoalPicker from './PrimaryGoalPicker';
import { THEME } from './theme';

export default function ProfileScreen({ onNavigate, onShowTutorial }) {
    const [deleteVisible, setDeleteVisible] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [savedBanner, setSavedBanner] = useState(false);

    // 1/4 Generales
    const [nombre, setNombre] = useState('');
    const [apellidos, setApellidos] = useState('');
    const [fechaNacimiento, setFechaNacimiento] = useState('');
    const [telefono, setTelefono] = useState('');
    const [provincia, setProvincia] = useState('');
    const [ciudad, setCiudad] = useState('');
    const [direccion, setDireccion] = useState('');

    // Objetivos anillos
    const [objetivoCalorico, setObjetivoCalorico] = useState('2400');
    const [objetivoHoras, setObjetivoHoras] = useState('40');
    const [objetivoAhorro, setObjetivoAhorro] = useState('1500');
    const [objetivoEntrenos, setObjetivoEntrenos] = useState('4');
    const [avisoEntreno, setAvisoEntreno] = useState('30');

    // 2/4 Economía y jornada
    const [ingresosFijos, setIngresosFijos] = useState('0');
    const [gastosFijos, setGastosFijos] = useState('0');
    const [saldoDisponible, setSaldoDisponible] = useState('0');
    const [cobroJornada, setCobroJornada] = useState('nomina');
    const [cicloBalance, setCicloBalance] = useState('mes');
    const [diaNomina, setDiaNomina] = useState('25');
    const [precioHora, setPrecioHora] = useState('0');
    const [horarioInicio, setHorarioInicio] = useState('');
    const [horarioFin, setHorarioFin] = useState('');
    const [diasLaborables, setDiasLaborables] = useState('');
    const [horarioConfirmado, setHorarioConfirmado] = useState(false);
    const [weeklySchedule, setWeeklySchedule] = useState({});

    // 3/4 Dieta y biometría
    const [pesoActual, setPesoActual] = useState('0');
    const [alturaCm, setAlturaCm] = useState('0');
    const [pesoObjetivo, setPesoObjetivo] = useState('0');
    const [comidasAlDia, setComidasAlDia] = useState('4');
    const [alergias, setAlergias] = useState('');

    // 4/4 Entrenamiento
    const [rutinaTipo, setRutinaTipo] = useState('');
    const [rutinaDetalle, setRutinaDetalle] = useState('');
    const [recordsPersonales, setRecordsPersonales] = useState('');
    const [lesiones, setLesiones] = useState('');

    // Estado de sesión
    const [userEmail, setUserEmail] = useState(null);
    const [profileSnapshot, setProfileSnapshot] = useState({});

    useEffect(() => {
        async function load() {
            const state = await getStoreState();
            const p = state.profile || {};
            setProfileSnapshot(p);
            setNombre(p.nombre || '');
            setApellidos(p.apellidos || '');
            setFechaNacimiento(p.fecha_nacimiento || '');
            setTelefono(p.telefono || '');
            setProvincia(p.provincia || '');
            setCiudad(p.ciudad || '');
            setDireccion(p.direccion || '');

            setObjetivoCalorico(String(p.objetivo_calorico_diario ?? '2400'));
            setObjetivoHoras(String(p.objetivo_horas_semanales ?? '40'));
            setObjetivoAhorro(String(p.objetivo_ahorro_mensual ?? '1500'));
            setObjetivoEntrenos(String(p.objetivo_entrenos_semanales ?? '4'));
            setAvisoEntreno(String(p.aviso_entreno_minutos ?? '30'));

            setIngresosFijos(String(p.ingresos_fijos ?? '0'));
            setGastosFijos(String(p.gastos_fijos ?? '0'));
            setSaldoDisponible(String(p.saldo_disponible ?? '0'));
            setCobroJornada(p.cobro_jornada === 'inmediato' ? 'inmediato' : 'nomina');
            setCicloBalance(p.ciclo_balance === 'nomina' ? 'nomina' : 'mes');
            setDiaNomina(String(p.dia_nomina ?? '25'));
            setPrecioHora(String(p.precio_hora ?? '0'));
            setHorarioInicio(p.horario_laboral_inicio || '');
            setHorarioFin(p.horario_laboral_fin || '');
            setDiasLaborables(p.dias_laborables || '');
            const loadedSchedule = getWeeklySchedule(p);
            setWeeklySchedule(loadedSchedule);
            setHorarioConfirmado(!!p.horario_laboral_confirmado && isWeeklyScheduleValid(loadedSchedule));

            setPesoActual(String(p.peso_actual ?? '0'));
            setAlturaCm(String(p.altura_cm ?? '0'));
            setPesoObjetivo(String(p.peso_objetivo ?? '0'));
            setComidasAlDia(String(p.comidas_al_dia ?? '4'));
            setAlergias(p.alergias_intolerancias || '');

            setRutinaTipo(p.rutina_tipo || '');
            setRutinaDetalle(p.rutina_detalle || '');
            setRecordsPersonales(p.records_personales || '');
            setLesiones(p.lesiones_limitaciones || '');

            const session = await getAuthSession();
            if (session?.email || p.correo) {
                setUserEmail(session?.email || p.correo);
            }
            setLoading(false);
        }
        load();
    }, []);

    const handleSave = async () => {
        try {
            setSaving(true);
            await updateProfileAndGoals({
                nombre: nombre.trim(),
                apellidos: apellidos.trim(),
                fecha_nacimiento: fechaNacimiento.trim(),
                telefono: telefono.trim(),
                provincia: provincia.trim(),
                ciudad: ciudad.trim(),
                direccion: direccion.trim(),

                objetivo_calorico_diario: parseFloat(objetivoCalorico) || 0,
                objetivo_horas_semanales: parseFloat(objetivoHoras) || 0,
                objetivo_ahorro_mensual: parseFloat(objetivoAhorro) || 0,
                objetivo_entrenos_semanales: parseInt(objetivoEntrenos, 10) || 0,
                aviso_entreno_minutos: parseInt(avisoEntreno, 10) || 30,

                ingresos_fijos: parseFloat(ingresosFijos) || 0,
                gastos_fijos: parseFloat(gastosFijos) || 0,
                saldo_disponible: parseFloat(saldoDisponible) || 0,
                cobro_jornada: cobroJornada,
                ciclo_balance: cicloBalance,
                dia_nomina: Math.min(28, Math.max(1, parseInt(diaNomina, 10) || 25)),
                precio_hora: parseFloat(precioHora) || 0,
                horario_laboral_inicio: Object.values(weeklySchedule).flat()[0]?.inicio || horarioInicio.trim(),
                horario_laboral_fin: Object.values(weeklySchedule).flat()[0]?.fin || horarioFin.trim(),
                dias_laborables: WEEKDAYS.filter(([day]) => (weeklySchedule[day] || []).length).map(([, label]) => label).join(', ') || diasLaborables.trim(),
                horario_semanal: weeklySchedule,
                horario_laboral_confirmado: horarioConfirmado && isWeeklyScheduleValid(weeklySchedule),
                jornada_partida: Object.values(weeklySchedule).some((ranges) => ranges.length > 1),
                horario_turno2_inicio: Object.values(weeklySchedule).find((ranges) => ranges.length > 1)?.[1]?.inicio || '',
                horario_turno2_fin: Object.values(weeklySchedule).find((ranges) => ranges.length > 1)?.[1]?.fin || '',

                peso_actual: parseFloat(pesoActual) || 0,
                altura_cm: parseFloat(alturaCm) || 0,
                peso_objetivo: parseFloat(pesoObjetivo) || 0,
                comidas_al_dia: parseInt(comidasAlDia, 10) || 4,
                alergias_intolerancias: alergias.trim(),

                rutina_tipo: rutinaTipo.trim(),
                rutina_detalle: rutinaDetalle.trim(),
                records_personales: recordsPersonales.trim(),
                lesiones_limitaciones: lesiones.trim(),

            });
            setSavedBanner(true);
            setTimeout(() => setSavedBanner(false), 3000);
        } catch (err) {
            Alert.alert('No se pudo guardar', err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteAccount = async () => {
        const session = await getAuthSession();
        await deleteAccount(); // lanza si falla; el modal muestra el error
        if (session?.userId) {
            await clearNotificationData(session.userId);
            await AsyncStorage.removeItem(`@organizator_has_seen_tutorial_${session.userId}`).catch(() => {});
        }
        setDeleteVisible(false);
    };

    const handleSignOut = async () => {
        await logoutUser();
    };

    if (loading) {
        return (
            <View style={styles.loadingWrap}>
                <ActivityIndicator color="#34D399" />
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <ScrollView
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
            >
                <View style={styles.innerWrap}>
                    {/* Cabecera con botón volver */}
                    <View style={styles.topNav}>
                        {onNavigate && (
                            <TouchableOpacity
                                style={styles.backBtn}
                                onPress={() => onNavigate('dashboard')}
                            >
                                <Text style={styles.backBtnText}>← Inicio</Text>
                            </TouchableOpacity>
                        )}
                    </View>

                    <Text style={styles.title}>Configuración</Text>
                    <Text style={styles.subtitle}>
                        Ajusta tus objetivos para que los anillos y consejos se adapten a ti. Si dejas un objetivo en 0, se ocultará.
                    </Text>

                    {/* Tarjeta Perfil General */}
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Sobre ti</Text>
                        <View style={styles.row2}>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Nombre</Text>
                                <TextInput
                                    style={styles.input}
                                    value={nombre}
                                    onChangeText={setNombre}
                                    placeholder="Ej. Javier"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Apellidos</Text>
                                <TextInput
                                    style={styles.input}
                                    value={apellidos}
                                    onChangeText={setApellidos}
                                    placeholder="Tus apellidos"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                        </View>
                        <View style={styles.row2}>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Fecha de nacimiento</Text>
                                <DateTimePickerField style={styles.input} mode="date" value={fechaNacimiento} onChange={setFechaNacimiento} />
                            </View>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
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
                        </View>
                        <View style={styles.row2}>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Provincia</Text>
                                <TextInput
                                    style={styles.input}
                                    value={provincia}
                                    onChangeText={setProvincia}
                                    placeholder="Sevilla"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                            <Text style={styles.label}>Ciudad</Text>
                                <TextInput
                                    style={styles.input}
                                    value={ciudad}
                                    onChangeText={setCiudad}
                                    placeholder="Dos Hermanas"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                        </View>
                        <View style={styles.inputGroupLast}>
                            <Text style={styles.label}>Dirección</Text>
                            <TextInput
                                style={styles.input}
                                value={direccion}
                                onChangeText={setDireccion}
                                placeholder="Calle, número..."
                                placeholderTextColor="#52525B"
                            />
                        </View>
                    </View>

                    {/* Tarjeta Economía y Jornada */}
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Economía y jornada</Text>
                        <View style={styles.row2}>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Ingresos fijos (€/mes)</Text>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="decimal-pad"
                                    value={ingresosFijos}
                                    onChangeText={setIngresosFijos}
                                    placeholder="0"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Gastos fijos (€/mes)</Text>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="decimal-pad"
                                    value={gastosFijos}
                                    onChangeText={setGastosFijos}
                                    placeholder="0"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                        </View>
                        <View style={styles.row2}>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Saldo disponible (€)</Text>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="decimal-pad"
                                    value={saldoDisponible}
                                    onChangeText={setSaldoDisponible}
                                    placeholder="0"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Precio €/hora</Text>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="decimal-pad"
                                    value={precioHora}
                                    onChangeText={setPrecioHora}
                                    placeholder="0"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                        </View>
                        <Text style={styles.label}>Cobro de jornadas</Text>
                        <View style={styles.row2}>
                            {[['inmediato', 'Al día'], ['nomina', 'Acumulado en nómina']].map(([id, label]) => (
                                <TouchableOpacity key={id} style={[styles.input, { flex: 1, alignItems: 'center', borderColor: cobroJornada === id ? '#34D399' : undefined }]} onPress={() => setCobroJornada(id)}>
                                    <Text style={{ color: cobroJornada === id ? '#34D399' : '#A1A1AA', fontWeight: '600' }}>{label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        <Text style={styles.label}>Ciclo del balance neto</Text>
                        <View style={styles.row2}>
                            {[['mes', 'Mes natural'], ['nomina', 'Ciclo de nómina']].map(([id, label]) => (
                                <TouchableOpacity key={id} style={[styles.input, { flex: 1, alignItems: 'center', borderColor: cicloBalance === id ? '#34D399' : undefined }]} onPress={() => setCicloBalance(id)}>
                                    <Text style={{ color: cicloBalance === id ? '#34D399' : '#A1A1AA', fontWeight: '600' }}>{label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                        {cicloBalance === 'nomina' && (
                            <View style={styles.inputGroup}>
                                <Text style={styles.label}>Día de cobro de la nómina (1-28)</Text>
                                <TextInput style={styles.input} keyboardType="decimal-pad" value={diaNomina} onChangeText={setDiaNomina} placeholder="25" placeholderTextColor="#52525B" />
                            </View>
                        )}
                        <Text style={styles.label}>Horario laboral semanal</Text>
                        <WeeklyScheduleEditor value={weeklySchedule} onChange={(value) => { setWeeklySchedule(value); setHorarioConfirmado(false); }} inputStyle={styles.input} />
                        <TouchableOpacity style={styles.confirmScheduleBtn} disabled={!isWeeklyScheduleValid(weeklySchedule)} onPress={() => setHorarioConfirmado((value) => !value)}>
                            <Text style={styles.confirmScheduleText}>{horarioConfirmado ? '✓ Horario confirmado como real' : isWeeklyScheduleValid(weeklySchedule) ? 'Confirmar que este horario es real' : 'Completa los tramos para confirmar'}</Text>
                        </TouchableOpacity>
                    </View>

                    {/* Tarjeta Biometría, Dieta y Entreno */}
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Dieta y Entrenamiento</Text>
                        <View style={styles.row2}>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Peso actual (kg)</Text>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="decimal-pad"
                                    value={pesoActual}
                                    onChangeText={setPesoActual}
                                    placeholder="75"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Altura (cm)</Text>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="decimal-pad"
                                    value={alturaCm}
                                    onChangeText={setAlturaCm}
                                    placeholder="178"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                        </View>
                        <View style={styles.row2}>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Peso objetivo (kg)</Text>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="decimal-pad"
                                    value={pesoObjetivo}
                                    onChangeText={setPesoObjetivo}
                                    placeholder="72"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                            <View style={[styles.inputGroup, { flex: 1 }]}>
                                <Text style={styles.label}>Comidas al día</Text>
                                <TextInput
                                    style={styles.input}
                                    keyboardType="decimal-pad"
                                    value={comidasAlDia}
                                    onChangeText={setComidasAlDia}
                                    placeholder="4"
                                    placeholderTextColor="#52525B"
                                />
                            </View>
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Alergias o alimentos evitados</Text>
                            <TextInput
                                style={styles.input}
                                value={alergias}
                                onChangeText={setAlergias}
                                placeholder="Ninguna"
                                placeholderTextColor="#52525B"
                            />
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Rutina habitual</Text>
                            <TextInput
                                style={styles.input}
                                value={rutinaTipo}
                                onChangeText={setRutinaTipo}
                                placeholder="Torso / Pierna, PPL..."
                                placeholderTextColor="#52525B"
                            />
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Detalle de ejercicios / días</Text>
                            <TextInput
                                style={styles.input}
                                value={rutinaDetalle}
                                onChangeText={setRutinaDetalle}
                                placeholder="Lunes torso, miércoles pierna..."
                                placeholderTextColor="#52525B"
                            />
                        </View>
                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Récords personales (PRs)</Text>
                            <TextInput
                                style={styles.input}
                                value={recordsPersonales}
                                onChangeText={setRecordsPersonales}
                                placeholder="Press Banca 85kg | Sentadilla 110kg..."
                                placeholderTextColor="#52525B"
                            />
                        </View>
                        <View style={styles.inputGroupLast}>
                            <Text style={styles.label}>Lesiones o molestias</Text>
                            <TextInput
                                style={styles.input}
                                value={lesiones}
                                onChangeText={setLesiones}
                                placeholder="Ninguna"
                                placeholderTextColor="#52525B"
                            />
                        </View>
                    </View>

                    {/* Tarjeta Objetivos */}
                    <View style={styles.card}>
                        <Text style={styles.cardTitle}>Tus objetivos</Text>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Objetivo físico principal</Text>
                            <PrimaryGoalPicker
                                profile={profileSnapshot}
                                onChanged={(p) => {
                                    setProfileSnapshot(p);
                                    setObjetivoCalorico(String(p.objetivo_calorico_diario ?? 0));
                                }}
                            />
                            <Text style={styles.helpText}>
                                Al cambiarlo se recalculan tus calorías y macros recomendados (puedes ajustarlos después).
                            </Text>
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Calorías diarias (kcal)</Text>
                            <TextInput
                                style={styles.input}
                                keyboardType="decimal-pad"
                                value={objetivoCalorico}
                                onChangeText={setObjetivoCalorico}
                                placeholder="2400"
                                placeholderTextColor="#52525B"
                            />
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Horas de trabajo semanales (h)</Text>
                            <TextInput
                                style={styles.input}
                                keyboardType="decimal-pad"
                                value={objetivoHoras}
                                onChangeText={setObjetivoHoras}
                                placeholder="40"
                                placeholderTextColor="#52525B"
                            />
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Ahorro neto mensual (€)</Text>
                            <TextInput
                                style={styles.input}
                                keyboardType="decimal-pad"
                                value={objetivoAhorro}
                                onChangeText={setObjetivoAhorro}
                                placeholder="1500"
                                placeholderTextColor="#52525B"
                            />
                        </View>

                        <View style={styles.inputGroup}>
                            <Text style={styles.label}>Entrenamientos por semana (sesiones)</Text>
                            <TextInput
                                style={styles.input}
                                keyboardType="decimal-pad"
                                value={objetivoEntrenos}
                                onChangeText={setObjetivoEntrenos}
                                placeholder="4"
                                placeholderTextColor="#52525B"
                            />
                        </View>

                        <View style={styles.inputGroupLast}>
                            <Text style={styles.label}>Aviso antes de entrenar (minutos)</Text>
                            <TextInput
                                style={styles.input}
                                keyboardType="decimal-pad"
                                value={avisoEntreno}
                                onChangeText={setAvisoEntreno}
                                placeholder="30"
                                placeholderTextColor="#52525B"
                            />
                        </View>
                    </View>

                    {savedBanner && (
                        <View style={styles.savedBanner}>
                            <Text style={styles.savedBannerText}>✓ Cambios guardados correctamente</Text>
                        </View>
                    )}

                    <TouchableOpacity
                        style={styles.saveBtn}
                        onPress={handleSave}
                        disabled={saving}
                        activeOpacity={0.8}
                    >
                        {saving ? (
                            <ActivityIndicator color="#000000" />
                        ) : (
                            <Text style={styles.saveBtnText}>Guardar perfil y objetivos</Text>
                        )}
                    </TouchableOpacity>

                    <NotificationSettings />

                    {/* Cuenta y sesión */}
                    <View style={styles.cloudCard}>
                        <View style={styles.cloudHeader}>
                            <View>
                                <Text style={styles.cardTitle}>Tu cuenta</Text>
                                <Text style={styles.cloudSub}>
                                    {userEmail
                                        ? `Sesión iniciada como ${userEmail}`
                                        : 'Sesión activa'}
                                </Text>
                            </View>
                        </View>

                        <TouchableOpacity style={styles.logoutBtn} onPress={handleSignOut}>
                            <Text style={styles.logoutBtnText}>Cerrar sesión</Text>
                        </TouchableOpacity>

                        {onShowTutorial && (
                            <TouchableOpacity style={styles.logoutBtn} onPress={onShowTutorial}>
                                <Text style={styles.logoutBtnText}>Ver tutorial de la app</Text>
                            </TouchableOpacity>
                        )}

                        <TouchableOpacity style={[styles.logoutBtn, { borderColor: '#7F1D1D' }]} onPress={() => setDeleteVisible(true)}>
                            <Text style={[styles.logoutBtnText, { color: '#F87171' }]}>Eliminar cuenta</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </ScrollView>
            <DeleteAccountModal visible={deleteVisible} onCancel={() => setDeleteVisible(false)} onConfirm={handleDeleteAccount} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: THEME.profile.bg,
    },
    loadingWrap: {
        flex: 1,
        backgroundColor: THEME.profile.bg,
        justifyContent: 'center',
        alignItems: 'center',
    },
    scrollContent: {
        paddingHorizontal: 20,
        paddingTop: 14,
        paddingBottom: 40,
    },
    innerWrap: {
        width: '100%',
        maxWidth: 520,
        alignSelf: 'center',
    },
    topNav: {
        marginBottom: 10,
    },
    backBtn: {
        alignSelf: 'flex-start',
        paddingVertical: 6,
        paddingRight: 12,
    },
    backBtnText: {
        color: '#A1A1AA',
        fontSize: 14,
        fontWeight: '600',
    },
    title: {
        color: THEME.profile.accent,
        fontSize: 26,
        fontWeight: '700',
        letterSpacing: -0.5,
    },
    subtitle: {
        color: '#A1A1AA',
        fontSize: 13,
        lineHeight: 19,
        marginTop: 4,
        marginBottom: 20,
    },
    card: {
        backgroundColor: THEME.profile.card,
        borderRadius: 20,
        padding: 18,
        borderWidth: 1,
        borderColor: THEME.profile.border,
        marginBottom: 16,
    },
    cardTitle: {
        color: '#FAFAFA',
        fontSize: 16,
        fontWeight: '700',
        marginBottom: 12,
    },
    cardSub: {
        color: '#71717A',
        fontSize: 12,
        lineHeight: 17,
        marginTop: -6,
        marginBottom: 14,
    },
    prefRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    prefPill: {
        flex: 1,
        backgroundColor: '#18181C',
        borderRadius: 10,
        paddingVertical: 9,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#27272E',
    },
    prefPillActive: {
        backgroundColor: '#38BDF8',
        borderColor: '#38BDF8',
    },
    prefPillText: {
        color: '#A1A1AA',
        fontSize: 12,
        fontWeight: '600',
    },
    prefPillTextActive: {
        color: '#000000',
        fontWeight: '700',
    },
    helpText: {
        color: '#71717A',
        fontSize: 11,
        lineHeight: 16,
        marginTop: 6,
    },
    inputGroup: {
        marginBottom: 14,
    },
    inputGroupLast: {
        marginBottom: 2,
    },
    label: {
        color: '#A1A1AA',
        fontSize: 13,
        marginBottom: 6,
        fontWeight: '500',
    },
    confirmScheduleBtn: { paddingVertical: 10, alignItems: 'flex-start' },
    confirmScheduleText: { color: '#34D399', fontSize: 12, fontWeight: '700' },
    input: {
        backgroundColor: '#18181C',
        color: '#FAFAFA',
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 15,
        borderWidth: 1,
        borderColor: '#27272E',
    },
    savedBanner: {
        backgroundColor: 'rgba(52, 211, 153, 0.12)',
        borderRadius: 12,
        paddingVertical: 10,
        paddingHorizontal: 14,
        marginBottom: 12,
        alignItems: 'center',
    },
    savedBannerText: {
        color: '#34D399',
        fontSize: 13,
        fontWeight: '600',
    },
    saveBtn: {
        backgroundColor: '#FAFAFA',
        borderRadius: 14,
        paddingVertical: 15,
        alignItems: 'center',
        marginBottom: 20,
    },
    saveBtnText: {
        color: '#000000',
        fontSize: 15,
        fontWeight: '700',
    },
    cloudCard: {
        backgroundColor: THEME.profile.card,
        borderRadius: 20,
        padding: 18,
        borderWidth: 1,
        borderColor: THEME.profile.border,
    },
    cloudHeader: {
        marginBottom: 12,
    },
    cloudSub: {
        color: '#71717A',
        fontSize: 12,
        lineHeight: 17,
        marginTop: -6,
    },
    secondaryBtn: {
        backgroundColor: '#18181C',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: '#27272E',
    },
    secondaryBtnText: {
        color: '#E4E4E7',
        fontSize: 13,
        fontWeight: '600',
    },
    authForm: {
        marginTop: 6,
    },
    authBtnsRow: {
        flexDirection: 'row',
        gap: 10,
    },
    row2: {
        flexDirection: 'row',
        gap: 10,
    },
    logoutBtn: {
        marginTop: 10,
        backgroundColor: 'rgba(251, 113, 133, 0.14)',
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: 'rgba(251, 113, 133, 0.35)',
    },
    logoutBtnText: {
        color: '#FDA4AF',
        fontSize: 13.5,
        fontWeight: '700',
    },
});
