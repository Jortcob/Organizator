import { Alert, Platform } from 'react-native';

// react-native-web no implementa Alert.alert: los avisos, errores y confirmaciones no se veían.
if (Platform.OS === 'web' && typeof window !== 'undefined') {
    Alert.alert = (title, message, buttons) => {
        const text = [title, message].filter(Boolean).join('\n\n');
        const list = Array.isArray(buttons) ? buttons : [];
        if (list.length <= 1) {
            window.alert(text);
            list[0]?.onPress?.();
            return;
        }
        const cancel = list.find((b) => b.style === 'cancel') || list[0];
        const action = [...list].reverse().find((b) => b !== cancel) || list[list.length - 1];
        if (window.confirm(text)) action.onPress?.();
        else cancel.onPress?.();
    };
}
