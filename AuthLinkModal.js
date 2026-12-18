import React, { useState } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { TextInput } from './DecimalTextInput';
import { resendVerificationEmail, updatePassword } from './authLinks';

/** Resultado de abrir un enlace del correo: verificado, caducado o recuperación. */
export default function AuthLinkModal({ result, onClose }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [info, setInfo] = useState('');
    const [err, setErr] = useState('');
    if (!result) return null;

    const run = async (fn, okMsg, closeAfter = false) => {
        setBusy(true); setErr(''); setInfo('');
        try { await fn(); setInfo(okMsg); if (closeAfter) setTimeout(onClose, 1200); }
        catch (e) { setErr(e.message); } finally { setBusy(false); }
    };
    const icon = result.kind === 'error' ? '⏳' : result.kind === 'recovery' ? '🔑' : '✅';

    return (
        <Modal transparent visible animationType="fade" onRequestClose={onClose}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Text style={styles.icon}>{icon}</Text>
                    <Text style={styles.msg}>{result.message}</Text>
                    {result.kind === 'error' && (
                        <>
                            <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="tu@correo.com" placeholderTextColor="#52525B" keyboardType="email-address" autoCapitalize="none" />
                            <TouchableOpacity style={styles.btn} disabled={busy} onPress={() => run(() => resendVerificationEmail(email), 'Te hemos enviado un nuevo correo de verificación.')}>
                                {busy ? <ActivityIndicator color="#000" /> : <Text style={styles.btnTxt}>Reenviar correo de verificación</Text>}
                            </TouchableOpacity>
                        </>
                    )}
                    {result.kind === 'recovery' && (
                        <>
                            <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Nueva contraseña (mín. 6)" placeholderTextColor="#52525B" secureTextEntry />
                            <TouchableOpacity style={styles.btn} disabled={busy} onPress={() => run(() => updatePassword(password), 'Contraseña actualizada.', true)}>
                                {busy ? <ActivityIndicator color="#000" /> : <Text style={styles.btnTxt}>Guardar contraseña</Text>}
                            </TouchableOpacity>
                        </>
                    )}
                    {info ? <Text style={styles.info}>{info}</Text> : null}
                    {err ? <Text style={styles.err}>{err}</Text> : null}
                    <TouchableOpacity onPress={onClose} style={styles.close}><Text style={styles.closeTxt}>{result.kind === 'verified' ? 'Continuar' : 'Cerrar'}</Text></TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', padding: 24 },
    card: { backgroundColor: '#0F0F12', borderRadius: 20, borderWidth: 1, borderColor: '#27272A', padding: 22, alignItems: 'center', maxWidth: 440, width: '100%', alignSelf: 'center' },
    icon: { fontSize: 40, marginBottom: 10 },
    msg: { color: '#FAFAFA', fontSize: 15.5, textAlign: 'center', lineHeight: 22, marginBottom: 14 },
    input: { alignSelf: 'stretch', backgroundColor: '#18181B', borderRadius: 12, borderWidth: 1, borderColor: '#27272A', color: '#FAFAFA', padding: 12, marginBottom: 12 },
    btn: { alignSelf: 'stretch', backgroundColor: '#38BDF8', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
    btnTxt: { color: '#082F49', fontWeight: '700' },
    info: { color: '#34D399', marginTop: 12, textAlign: 'center' },
    err: { color: '#FCA5A5', marginTop: 12, textAlign: 'center' },
    close: { paddingVertical: 12, marginTop: 4 },
    closeTxt: { color: '#A1A1AA', fontWeight: '600' },
});
