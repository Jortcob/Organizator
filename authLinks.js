import { Platform } from 'react-native';
import { supabase } from './supabase';

/** URL a la que Supabase redirige tras pulsar el enlace del correo. */
export function getAuthRedirectUrl() {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) {
        return `${window.location.origin}/`;
    }
    return 'organizator://auth/callback';
}

/** Extrae tokens / código / error de una URL (query y fragmento). */
export function parseAuthUrl(url) {
    if (!url || typeof url !== 'string') return null;
    const [beforeHash, hash = ''] = url.split('#');
    const query = beforeHash.includes('?') ? beforeHash.split('?')[1] : '';
    const params = new URLSearchParams(query);
    new URLSearchParams(hash).forEach((v, k) => params.set(k, v));
    const out = {
        accessToken: params.get('access_token'),
        refreshToken: params.get('refresh_token'),
        code: params.get('code'),
        type: params.get('type'),
        error: params.get('error') || params.get('error_code'),
        errorCode: params.get('error_code'),
        errorDescription: params.get('error_description'),
    };
    const relevant = out.accessToken || out.code || out.error;
    return relevant ? out : null;
}

/**
 * Procesa un enlace de autenticación.
 * Devuelve null si la URL no es de auth; si no, { kind: 'verified'|'recovery'|'error', expired, message }.
 */
export async function handleAuthUrl(url) {
    const p = parseAuthUrl(url);
    if (!p) return null;

    if (p.error) {
        const expired = p.errorCode === 'otp_expired' || /expired|invalid/i.test(p.errorDescription || '');
        return {
            kind: 'error',
            expired,
            message: expired
                ? 'El enlace ha caducado o ya se usó. Solicita uno nuevo para continuar.'
                : 'No se pudo validar el enlace del correo.',
        };
    }

    try {
        if (p.code) {
            const { error } = await supabase.auth.exchangeCodeForSession(p.code);
            if (error) throw error;
        } else if (p.accessToken && p.refreshToken) {
            const { error } = await supabase.auth.setSession({
                access_token: p.accessToken,
                refresh_token: p.refreshToken,
            });
            if (error) throw error;
        } else {
            return null;
        }
    } catch {
        return { kind: 'error', expired: true, message: 'El enlace ha caducado o no es válido. Solicita uno nuevo.' };
    }

    // Limpia el fragmento con tokens de la barra de direcciones en web.
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.history?.replaceState) {
        window.history.replaceState(null, '', window.location.pathname);
    }
    return p.type === 'recovery'
        ? { kind: 'recovery', message: 'Elige tu nueva contraseña.' }
        : { kind: 'verified', message: '¡Correo verificado! Ya puedes usar Organizator.' };
}

export async function resendVerificationEmail(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean.includes('@')) throw new Error('Introduce un correo electrónico válido.');
    const { error } = await supabase.auth.resend({
        type: 'signup',
        email: clean,
        options: { emailRedirectTo: getAuthRedirectUrl() },
    });
    if (error) throw new Error('No se pudo reenviar el correo. Espera un minuto e inténtalo de nuevo.');
}

export async function sendPasswordReset(email) {
    const clean = String(email || '').trim().toLowerCase();
    if (!clean.includes('@')) throw new Error('Introduce un correo electrónico válido.');
    const { error } = await supabase.auth.resetPasswordForEmail(clean, { redirectTo: getAuthRedirectUrl() });
    if (error) throw new Error('No se pudo enviar el correo. Espera un minuto e inténtalo de nuevo.');
}

export async function updatePassword(newPassword) {
    if (!newPassword || newPassword.length < 6) throw new Error('La contraseña debe tener al menos 6 caracteres.');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error('No se pudo cambiar la contraseña. Solicita un nuevo enlace.');
}
