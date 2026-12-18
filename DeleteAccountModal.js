import React, { useState, useEffect } from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native';
import { TextInput } from './DecimalTextInput';

/** Doble confirmación: 1) aviso de irreversibilidad, 2) escribir ELIMINAR. */
export default function DeleteAccountModal({ visible, onCancel, onConfirm }) {
    const [step, setStep] = useState(1);
    const [word, setWord] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');

    useEffect(() => { if (visible) { setStep(1); setWord(''); setErr(''); setBusy(false); } }, [visible]);

    const confirm = async () => {
        setBusy(true); setErr('');
        try { await onConfirm(); } catch (e) { setErr(e.message || 'No se pudo eliminar la cuenta.'); setBusy(false); }
    };

    return (
        <Modal transparent visible={visible} animationType="fade" onRequestClose={busy ? undefined : onCancel}>
            <View style={styles.backdrop}>
                <View style={styles.card}>
                    <Text style={styles.icon}>⚠️</Text>
                    {step === 1 ? (
                        <>
                            <Text style={styles.title}>¿Eliminar tu cuenta?</Text>
                            <Text style={styles.text}>Se borrarán de forma permanente tu perfil, comidas, entrenamientos, fotos, jornadas, economía y agenda. Esta acción es irreversible y no se puede deshacer.</Text>
                            <TouchableOpacity style={styles.danger} onPress={() => setStep(2)}><Text style={styles.dangerTxt}>Continuar</Text></TouchableOpacity>
                        </>
                    ) : (
                        <>
                            <Text style={styles.title}>Confirmación final</Text>
                            <Text style={styles.text}>Escribe ELIMINAR para borrar tu cuenta definitivamente.</Text>
                            <TextInput style={styles.input} value={word} onChangeText={setWord} autoCapitalize="characters" autoCorrect={false} placeholder="ELIMINAR" placeholderTextColor="#52525B" />
                            {err ? <Text style={styles.err}>{err}</Text> : null}
                            <TouchableOpacity style={[styles.danger, (word.trim().toUpperCase() !== 'ELIMINAR' || busy) && { opacity: 0.4 }]} disabled={word.trim().toUpperCase() !== 'ELIMINAR' || busy} onPress={confirm}>
                                {busy ? <ActivityIndicator color="#fff" /> : <Text style={styles.dangerTxt}>Eliminar mi cuenta para siempre</Text>}
                            </TouchableOpacity>
                        </>
                    )}
                    <TouchableOpacity style={styles.cancel} onPress={onCancel} disabled={busy}><Text style={styles.cancelTxt}>Cancelar</Text></TouchableOpacity>
                </View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', padding: 24 },
    card: { backgroundColor: '#0F0F12', borderRadius: 20, borderWidth: 1, borderColor: '#7F1D1D', padding: 22, alignItems: 'center', maxWidth: 440, width: '100%', alignSelf: 'center' },
    icon: { fontSize: 38, marginBottom: 8 },
    title: { color: '#FAFAFA', fontSize: 20, fontWeight: '800', marginBottom: 10 },
    text: { color: '#A1A1AA', fontSize: 14.5, lineHeight: 21, textAlign: 'center', marginBottom: 16 },
    input: { alignSelf: 'stretch', backgroundColor: '#18181B', borderRadius: 12, borderWidth: 1, borderColor: '#27272A', color: '#FAFAFA', padding: 12, marginBottom: 12, textAlign: 'center' },
    err: { color: '#FCA5A5', marginBottom: 10, textAlign: 'center' },
    danger: { alignSelf: 'stretch', backgroundColor: '#DC2626', borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
    dangerTxt: { color: '#fff', fontWeight: '700' },
    cancel: { paddingVertical: 14 },
    cancelTxt: { color: '#A1A1AA', fontWeight: '600' },
});
