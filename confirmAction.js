import { Alert, Platform } from 'react-native';

/** Confirmation helper with working browser dialogs and native alert actions. */
export function confirmDestructiveAction(title, message, action) {
    const run = async () => {
        try {
            await action();
        } catch (error) {
            if (Platform.OS === 'web' && typeof window !== 'undefined') {
                window.alert(error?.message || 'No se pudo completar la acción.');
            } else {
                Alert.alert('No se pudo completar', error?.message || 'Inténtalo de nuevo.');
            }
        }
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
        if (window.confirm(`${title}\n\n${message}`)) void run();
        return;
    }

    Alert.alert(title, message, [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Eliminar', style: 'destructive', onPress: () => { void run(); } },
    ]);
}
