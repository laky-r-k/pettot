import React, { useState } from 'react';
import { View, Text, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Brand, Button, Field, Notice } from '../ui/components';
import { ui } from '../ui/theme';

export default function OnboardingScreen() {
  const { registerProfile, logout, currentUser } = useAuth();
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState('owner');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function submit() {
    if (!name.trim() || !username.trim()) { setError('Enter your name and username.'); return; }
    if (role === 'doctor' && !licenseNumber.trim()) { setError('Enter your veterinary license number.'); return; }
    setSaving(true); setError('');
    try { await registerProfile({ name: name.trim(), username: username.trim(), role, license_number: role === 'doctor' ? licenseNumber.trim() : null }); }
    catch (err) { setError(err.message || 'We couldn’t save your profile. Try again.'); }
    finally { setSaving(false); }
  }
  return <KeyboardAvoidingView style={ui.screen} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[ui.page, { maxWidth: 520 }]}>
      <Brand small /><View style={ui.stack}><Text style={ui.eyebrow}>LET’S GET ACQUAINTED</Text><Text style={ui.title}>A little about you.</Text><Text style={ui.body}>We’ll tailor your space to the way you care.</Text><Text style={ui.small}>{currentUser?.email}</Text></View>
      {error ? <Notice error>{error}</Notice> : null}
      <View style={ui.wrap}><Button title="Pet owner" icon="paw" variant={role === 'owner' ? 'primary' : 'secondary'} style={{ flexGrow: 1 }} disabled={saving} onPress={() => setRole('owner')} /><Button title="Veterinarian" icon="medical" variant={role === 'doctor' ? 'primary' : 'secondary'} style={{ flexGrow: 1 }} disabled={saving} onPress={() => setRole('doctor')} /></View>
      <View style={ui.card}><Field label="Full name" placeholder="Your name" value={name} onChangeText={setName} editable={!saving} /><Field label="Username" placeholder="Choose a username" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} editable={!saving} />{role === 'doctor' ? <Field label="Veterinary license number" placeholder="Your registration number" value={licenseNumber} onChangeText={setLicenseNumber} editable={!saving} /> : null}<Button title="Complete profile" icon="arrow" loading={saving} onPress={submit} /></View>
      <Button title="Use a different account" variant="ghost" disabled={saving} onPress={logout} />
    </ScrollView>
  </KeyboardAvoidingView>;
}
