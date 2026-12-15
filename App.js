import './webAlert';
import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    SafeAreaView,
    StatusBar,
    Platform,
    ActivityIndicator,
    ScrollView,
} from 'react-native';
import DashboardScreen from './DashboardScreen';
import AnalyticsScreen from './AnalyticsScreen';
import WorkScreen from './WorkScreen';
import FinanceScreen from './FinanceScreen';
import AddMealScreen from './AddMealScreen';
import WorkoutScreen from './WorkoutScreen';
import CalendarScreen from './CalendarScreen';
import ProfileScreen from './ProfileScreen';
import AuthOnboardingScreen from './AuthOnboardingScreen';
import CelebrationOverlay from './CelebrationOverlay';
import ProgressToast from './ProgressToast';
import { themeFor } from './theme';
import {
    subscribeGoalCelebration,
    subscribeGoalProgress,
    getAuthSession,
    subscribeAuth,
    getStoreState,
    logoutUser,
} from './dataStore';

const BOTTOM_TABS = [
    { id: 'dashboard', label: 'Inicio', icon: '🏠' },
    { id: 'analytics', label: 'Análisis', icon: '📊' },
    { id: 'calendar', label: 'Agenda', icon: '📅' },
    { id: 'profile', label: 'Ajustes', icon: '⚙️' },
];

export default function App() {
    const [checkingAuth, setCheckingAuth] = useState(true);
    const [authSession, setAuthSession] = useState(null);
    const [onboardingPending, setOnboardingPending] = useState(false);
    const [onboardingStep, setOnboardingStep] = useState(1);
    const [currentScreen, setCurrentScreen] = useState('dashboard');
    const [celebration, setCelebration] = useState({ visible: false, goalTitle: '', message: '' });
    const [progressToast, setProgressToast] = useState(null);
    const [databaseStartupError, setDatabaseStartupError] = useState('');

    const refreshAuthProfileState = async (session) => {
        if (!session) {
            setOnboardingPending(false);
            setOnboardingStep(1);
            return;
        }
        try {
            const st = await getStoreState(true);
            const p = st?.profile || {};
            setOnboardingPending(p.onboarding_completed === false);
            setOnboardingStep(p.onboarding_step || 1);
            setDatabaseStartupError('');
        } catch (error) {
            setOnboardingPending(false);
            setDatabaseStartupError(error?.message || 'No se pudieron cargar tus datos desde Supabase.');
        }
    };

    useEffect(() => {
        let mounted = true;
        getAuthSession().then(async (session) => {
            if (!mounted) return;
            await refreshAuthProfileState(session);
            setAuthSession(session);
            setCheckingAuth(false);
        });

        const unsubAuth = subscribeAuth(async (session) => {
            if (!mounted) return;
            setAuthSession(session);
            if (session) {
                await refreshAuthProfileState(session);
            } else {
                setOnboardingPending(false);
                setCurrentScreen('dashboard');
            }
        });

        const unsubCelebration = subscribeGoalCelebration((payload) => {
            if (payload) {
                setCelebration({
                    visible: true,
                    goalTitle: payload.goalTitle || 'Objetivo completado',
                    message: payload.message || '',
                });
            }
        });

        const unsubProgress = subscribeGoalProgress((payload) => payload && setProgressToast({ ...payload, key: Date.now() }));

        return () => {
            mounted = false;
            unsubProgress();
            unsubAuth();
            unsubCelebration();
        };
    }, []);

    const renderScreen = () => {
        switch (currentScreen) {
            case 'dashboard':
                return <DashboardScreen onNavigate={setCurrentScreen} />;
            case 'analytics':
                return <AnalyticsScreen onNavigate={setCurrentScreen} />;
            case 'work':
                return <WorkScreen onNavigate={setCurrentScreen} />;
            case 'finance':
                return <FinanceScreen onNavigate={setCurrentScreen} />;
            case 'meal':
                return <AddMealScreen onNavigate={setCurrentScreen} />;
            case 'workout':
                return <WorkoutScreen onNavigate={setCurrentScreen} />;
            case 'calendar':
                return <CalendarScreen onNavigate={setCurrentScreen} />;
            case 'profile':
                return <ProfileScreen onNavigate={setCurrentScreen} />;
            default:
                return <DashboardScreen onNavigate={setCurrentScreen} />;
        }
    };

    if (checkingAuth) {
        return (
            <SafeAreaView style={styles.safeContainer}>
                <StatusBar barStyle="light-content" backgroundColor="#000000" />
                <View style={styles.loadingAuthWrap}>
                    <ActivityIndicator color="#38BDF8" size="large" />
                </View>
            </SafeAreaView>
        );
    }

    if (authSession && databaseStartupError) {
        return (
            <SafeAreaView style={styles.safeContainer}>
                <StatusBar barStyle="light-content" backgroundColor="#000000" />
                <ScrollView contentContainerStyle={styles.databaseErrorWrap}>
                    <Text style={styles.databaseErrorIcon}>☁️</Text>
                    <Text style={styles.databaseErrorTitle}>No se pudieron cargar tus datos</Text>
                    <Text style={styles.databaseErrorText}>{databaseStartupError}</Text>
                    <Text style={styles.databaseErrorHint}>
                        Comprueba que ejecutaste la migración de Supabase y que la URL y la clave pública del proyecto están configuradas. Después, vuelve a intentarlo.
                    </Text>
                    <TouchableOpacity
                        style={styles.databaseRetryButton}
                        onPress={() => refreshAuthProfileState(authSession)}
                    >
                        <Text style={styles.databaseRetryText}>Reintentar conexión</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.databaseLogoutButton} onPress={logoutUser}>
                        <Text style={styles.databaseLogoutText}>Cerrar sesión</Text>
                    </TouchableOpacity>
                </ScrollView>
            </SafeAreaView>
        );
    }

    if (!authSession || onboardingPending || currentScreen === 'onboarding') {
        const isResumingOnboarding = !!authSession && (onboardingPending || currentScreen === 'onboarding');
        return (
            <SafeAreaView style={styles.safeContainer}>
                <StatusBar barStyle="light-content" backgroundColor="#000000" />
                <AuthOnboardingScreen
                    initialView={isResumingOnboarding ? 'onboarding' : 'auth'}
                    initialStep={onboardingStep}
                    onAuthenticated={async () => {
                        const s = await getAuthSession();
                        setAuthSession(s);
                        await refreshAuthProfileState(s);
                        setCurrentScreen('dashboard');
                    }}
                    onCompletedOnboarding={() => {
                        setOnboardingPending(false);
                        setCurrentScreen('dashboard');
                    }}
                />
            </SafeAreaView>
        );
    }

    const isModuleScreen = ['work', 'finance', 'meal', 'workout'].includes(currentScreen);

    return (
        <SafeAreaView style={styles.safeContainer}>
            <StatusBar barStyle="light-content" backgroundColor="#000000" />

            <View style={styles.content}>
                {renderScreen()}
            </View>

            {/* Barra de navegación inferior limpia y espaciosa */}
            <View style={[styles.navBarOuter, { backgroundColor: themeFor(currentScreen).bg, borderTopColor: themeFor(currentScreen).border }]}>
                <View style={styles.navBarInner}>
                    {BOTTOM_TABS.map((tab) => {
                        const active =
                            currentScreen === tab.id ||
                            (tab.id === 'dashboard' && isModuleScreen);
                        return (
                            <TouchableOpacity
                                key={tab.id}
                                style={styles.navItem}
                                activeOpacity={0.7}
                                onPress={() => setCurrentScreen(tab.id)}
                            >
                                <Text
                                    style={[
                                        styles.navIcon,
                                        active && styles.navIconActive,
                                    ]}
                                >
                                    {tab.icon}
                                </Text>
                                <Text
                                    style={[
                                        styles.navLabel,
                                        active && styles.navLabelActive,
                                        active && { color: themeFor(tab.id === 'dashboard' && isModuleScreen ? currentScreen : tab.id).accent },
                                    ]}
                                >
                                    {tab.label}
                                </Text>
                                <View style={{ height: 3, width: 22, borderRadius: 2, marginTop: 3, backgroundColor: active ? themeFor(tab.id === 'dashboard' && isModuleScreen ? currentScreen : tab.id).accent : 'transparent' }} />
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </View>

            <ProgressToast toast={progressToast} onHide={() => setProgressToast(null)} />

            <CelebrationOverlay
                visible={celebration.visible}
                goalTitle={celebration.goalTitle}
                message={celebration.message}
                onDismiss={() => setCelebration({ visible: false, goalTitle: '', message: '' })}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeContainer: {
        flex: 1,
        backgroundColor: '#000000',
        paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight || 0 : 0,
        height: '100%',
    },
    content: {
        flex: 1,
        width: '100%',
    },
    navBarOuter: {
        backgroundColor: '#09090B',
        borderTopWidth: 1,
        borderTopColor: '#1E1E24',
        paddingTop: 8,
        paddingBottom: Platform.OS === 'ios' ? 14 : 10,
        paddingHorizontal: 16,
    },
    navBarInner: {
        flexDirection: 'row',
        width: '100%',
        maxWidth: 520,
        alignSelf: 'center',
    },
    navItem: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 4,
    },
    navIcon: {
        fontSize: 19,
        opacity: 0.45,
        marginBottom: 3,
    },
    navIconActive: {
        opacity: 1,
    },
    navLabel: {
        color: '#71717A',
        fontSize: 11,
        fontWeight: '500',
    },
    navLabelActive: {
        color: '#FAFAFA',
        fontWeight: '700',
    },
    loadingAuthWrap: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: '#000000',
    },
    databaseErrorWrap: {
        flexGrow: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 28,
        backgroundColor: '#000000',
    },
    databaseErrorIcon: { fontSize: 42, marginBottom: 16 },
    databaseErrorTitle: { color: '#FAFAFA', fontSize: 22, fontWeight: '700', textAlign: 'center', marginBottom: 12 },
    databaseErrorText: { color: '#FCA5A5', fontSize: 14, lineHeight: 21, textAlign: 'center', marginBottom: 12 },
    databaseErrorHint: { color: '#A1A1AA', fontSize: 14, lineHeight: 21, textAlign: 'center', marginBottom: 24 },
    databaseRetryButton: { backgroundColor: '#38BDF8', borderRadius: 12, paddingVertical: 13, paddingHorizontal: 20, width: '100%', alignItems: 'center' },
    databaseRetryText: { color: '#082F49', fontSize: 15, fontWeight: '700' },
    databaseLogoutButton: { paddingVertical: 14, marginTop: 6 },
    databaseLogoutText: { color: '#A1A1AA', fontSize: 14 },
});
