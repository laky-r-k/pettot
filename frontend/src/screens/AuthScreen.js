import React, { useState } from 'react';
import { View, Text, KeyboardAvoidingView, Platform, ScrollView, StyleSheet } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Brand, Button, Field, Notice } from '../ui/components';
import Icon from '../ui/Icon';
import { colors, ui } from '../ui/theme';

export default function AuthScreen() {
  const [isLogin, setIsLogin] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const { login, signup } = useAuth();
  async function submit() {
    if (!email.trim() || !password) { setError('Enter your email address and password.'); return; }
    setError(''); setSubmitting(true);
    try { await (isLogin ? login : signup)(email.trim(), password); }
    catch (err) {
      const messages = { 'auth/invalid-credential': 'That email or password doesn’t match. Try again.', 'auth/email-already-in-use': 'An account already exists for this email.', 'auth/weak-password': 'Use a password with at least 6 characters.', 'auth/invalid-email': 'Enter a valid email address.' };
      setError(messages[err.code] || 'We couldn’t sign you in. Check your connection and try again.');
    } finally { setSubmitting(false); }
  }
  return <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <Brand />
      <View style={styles.art}><View style={styles.ring}><Icon name="paw" size={76} color={colors.primary} /></View><View style={styles.heart}><Icon name="heart" color="#9A6445" size={26} /></View><Text style={styles.artCaption}>A little care goes a long way.</Text></View>
      <View style={ui.stack}><Text style={ui.eyebrow}>CARE, CONNECTED</Text><Text style={ui.title}>{isLogin ? 'Welcome back.' : 'Their care starts here.'}</Text><Text style={ui.body}>{isLogin ? 'Keep close to their recovery, one checkup at a time.' : 'Keep daily checkups together and share them with your veterinarian.'}</Text></View>
      <View style={ui.card}>
        {error ? <Notice error>{error}</Notice> : null}
        <Field label="Email address" placeholder="you@example.com" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" editable={!submitting} />
        <Field label="Password" placeholder={isLogin ? 'Your password' : 'At least 6 characters'} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete={isLogin ? 'current-password' : 'new-password'} editable={!submitting} onSubmitEditing={submit} />
        <Button title={isLogin ? 'Sign in' : 'Create account'} icon="arrow" loading={submitting} onPress={submit} />
      </View>
      <Button title={isLogin ? 'New to PetTot? Create an account' : 'Already have an account? Sign in'} variant="ghost" disabled={submitting} onPress={() => { setIsLogin(!isLogin); setError(''); }} />
      <Text style={[ui.small, { textAlign: 'center' }]}>For pet owners and the vets who care for them.</Text>
    </ScrollView>
  </KeyboardAvoidingView>;
}
const styles = StyleSheet.create({
  page: { ...ui.page, maxWidth: 480, flexGrow: 1, paddingTop: 28, gap: 24 },
  art: { alignItems: 'center', paddingVertical: 18, borderRadius: 28, backgroundColor: '#EBEEE4', marginTop: 8 },
  ring: { width: 130, height: 130, borderRadius: 65, backgroundColor: '#DCE7D7', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-12deg' }] },
  heart: { position: 'absolute', top: 16, right: '22%', width: 48, height: 48, borderRadius: 24, backgroundColor: colors.peach, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '12deg' }] },
  artCaption: { color: colors.primaryDark, fontSize: 13, marginTop: 16, fontWeight: '500' },
});
