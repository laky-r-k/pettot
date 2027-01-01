import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, ScrollView, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import useResource from '../hooks/useResource';
import AppModal from '../components/AppModal';
import UploadStatusUpdateModal from '../components/UploadStatusUpdateModal';
import StatusUpdatesTimelineModal from '../components/StatusUpdatesTimelineModal';
import SocialProfileScreen from './SocialProfileScreen';
import { Avatar, Brand, Button, EmptyState, Field, IconButton, Notice, SectionHeading, StatusBadge } from '../ui/components';
import Icon from '../ui/Icon';
import { colors, ui } from '../ui/theme';

function PetCard({ pet, onCheckup, onReports, onMenu }) {
  const { getIdToken } = useAuth();
  const load = useCallback(async () => api.get(`/pets/${pet.id}/status-updates/`, await getIdToken()), [getIdToken, pet.id]);
  const { data: updates, loading, error } = useResource(load, []);
  const latest = updates[0];
  return <View style={ui.card}>
    <View style={ui.row}><Avatar pet size={60} /><View style={ui.grow}><Text style={ui.heading}>{pet.name}</Text><Text style={ui.body}>{pet.species} · {pet.age} {pet.age === 1 ? 'year' : 'years'} old</Text></View><IconButton icon="more" label={`Options for ${pet.name}`} onPress={onMenu} /></View>
    <View style={ui.divider} />
    <View style={ui.wrap}><View style={[ui.grow, { flexBasis: 120 }]}><Text style={ui.small}>LATEST CHECKUP</Text><Text style={styles.latest}>{loading ? 'Loading…' : error ? 'Status unavailable' : latest ? `Day ${latest.day_number} · ${latest.update_date}` : 'Ready when you are'}</Text></View>{!loading && !error ? <StatusBadge status={latest?.processing_status} /> : null}</View>
    <Button title="Daily checkup" icon="plus" onPress={onCheckup} />
    <Button title="View reports" icon="file" variant="ghost" onPress={onReports} />
  </View>;
}

export default function OwnerDashboard() {
  const { userProfile, logout, getIdToken } = useAuth();
  const load = useCallback(async () => {
    const token = await getIdToken();
    const [pets, doctors] = await Promise.all([api.get('/pets/', token), api.get('/subscriptions/me/', token)]);
    return { pets, doctors };
  }, [getIdToken]);
  const { data, loading, error: loadError, refresh } = useResource(load, { pets: [], doctors: [] });
  const [dialog, setDialog] = useState(null);
  const [petMenu, setPetMenu] = useState(null);
  const [checkup, setCheckup] = useState(null);
  const [timeline, setTimeline] = useState(null);
  const [reportRevision, setReportRevision] = useState(0);
  const [name, setName] = useState('');
  const [species, setSpecies] = useState('Dog');
  const [age, setAge] = useState('');
  const [adopted, setAdopted] = useState(false);
  const [doctorId, setDoctorId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [unlink, setUnlink] = useState(null);
  const [socialOpen, setSocialOpen] = useState(false);
  function open(value) { setError(''); setDialog(value); }
  function close() { if (!saving) { setDialog(null); setPetMenu(null); setUnlink(null); setError(''); } }
  async function perform(action) {
    setSaving(true); setError('');
    try { await action(await getIdToken()); setDialog(null); setPetMenu(null); setUnlink(null); refresh(); }
    catch (err) { setError(err.message); }
    finally { setSaving(false); }
  }
  function addPet() {
    if (!name.trim() || !/^\d+$/.test(age.trim())) { setError('Enter a name and age in whole years.'); return; }
    perform(async token => { await api.post('/pets/', { name: name.trim(), species, age: Number(age), is_adopted: adopted }, token); setName(''); setAge(''); setAdopted(false); });
  }
  function linkDoctor() {
    if (!/^\d+$/.test(doctorId) || Number(doctorId) < 1) { setError('Enter the numeric ID shared by your doctor.'); return; }
    if (data.doctors.some(d => d.doctor_id === Number(doctorId))) { setError('This doctor is already linked.'); return; }
    perform(async token => { await api.post('/subscriptions/', { doctor_id: Number(doctorId) }, token); setDoctorId(''); });
  }
  if (socialOpen) return <SocialProfileScreen onBack={() => setSocialOpen(false)} />;
  return <View style={ui.screen}>
    <FlatList data={data.pets} keyExtractor={pet => `${pet.id}-${reportRevision}`} refreshing={loading} onRefresh={refresh} contentContainerStyle={ui.page}
      ListHeaderComponent={<View style={ui.stack}>
        <View style={[ui.row, { justifyContent: 'space-between', marginBottom: 12 }]}><Brand small /><View style={ui.row}><Button title="Pet social" icon="camera" variant="ghost" onPress={() => setSocialOpen(true)} /><IconButton icon="user" label="Your account" onPress={() => open('account')} /></View></View>
        <Text style={ui.eyebrow}>YOUR PET’S RECOVERY COMPANION</Text>
        <Text style={ui.title}>Hello, {userProfile?.name?.split(' ')[0] || 'there'}.</Text>
        <Text style={ui.body}>A little care. Every day.</Text>
        <View style={styles.hero}><View style={styles.heroText}><Text style={styles.heroTitle}>Small check-ins.{ '\n' }A clearer picture.</Text><Text style={styles.heroBody}>Keep daily observations together for you and your vet.</Text></View><View style={styles.heroPaw}><Icon name="paw" size={62} color="#C8DDC6" /></View></View>
        {loadError ? <><Notice error>{loadError}</Notice><Button title="Try again" icon="refresh" variant="secondary" onPress={refresh} /></> : null}
        <SectionHeading title="Your pets" detail={`${data.pets.length} ${data.pets.length === 1 ? 'companion' : 'companions'}`} action={<Button title="Add pet" icon="plus" variant="ghost" onPress={() => open('add')} />} />
      </View>}
      ListEmptyComponent={loading ? <ActivityIndicator color={colors.primary} style={{ padding: 32 }} /> : !loadError ? <EmptyState title="Meet your first companion" message="Add your pet to start keeping daily recovery notes and photos together."><Button title="Add your pet" icon="plus" onPress={() => open('add')} /></EmptyState> : null}
      renderItem={({ item }) => <PetCard pet={item} onCheckup={() => setCheckup(item)} onReports={() => setTimeline(item)} onMenu={() => { setPetMenu(item); open('pet'); }} />}
      ListFooterComponent={<View style={[ui.stack, { marginTop: 8 }]}>
        <SectionHeading title="Your care team" action={<Button title="Link doctor" icon="link" variant="ghost" onPress={() => open('doctor')} />} />
        {data.doctors.length ? data.doctors.map(doctor => <View key={doctor.subscription_id} style={ui.card}><View style={ui.row}><Avatar name={doctor.doctor_name} /><View style={ui.grow}><Text style={styles.doctorName}>Dr. {doctor.doctor_name}</Text><Text style={ui.small}>{doctor.license_number ? `License ${doctor.license_number}` : `Doctor ID ${doctor.doctor_id}`}</Text></View><IconButton icon="more" label={`Options for Dr. ${doctor.doctor_name}`} onPress={() => { setUnlink(doctor); open('unlink'); }} /></View></View>) : <View style={ui.card}><View style={ui.row}><Icon name="medical" /><Text style={styles.doctorName}>Care is better together</Text></View><Text style={ui.body}>Link a doctor using their ID to share your pets’ checkups and reports.</Text></View>}
        <Text style={[ui.small, { textAlign: 'center', marginTop: 12 }]}>Made for the ones who mean everything.</Text>
      </View>}
    />
    <AppModal visible={!!dialog} onClose={close}>
      <ScrollView style={ui.modalCard} contentContainerStyle={ui.modalBody} keyboardShouldPersistTaps="handled">
        <View style={ui.row}><Text style={[ui.heading, ui.grow]}>{({ add: 'A new companion', doctor: 'Link your doctor', account: 'Your account', pet: petMenu?.name, remove: 'Remove this pet?', unlink: 'Unlink this doctor?' })[dialog]}</Text><IconButton icon="close" label="Close dialog" onPress={close} disabled={saving} /></View>
        {error ? <Notice error>{error}</Notice> : null}
        {dialog === 'add' ? <>
          <Field label="Pet name" placeholder="e.g. Luna" value={name} onChangeText={setName} />
          <Text style={styles.label}>Species</Text><View style={ui.wrap}>{['Dog', 'Cat', 'Other'].map(value => <Button key={value} title={value} variant={species === value ? 'primary' : 'secondary'} onPress={() => setSpecies(value)} />)}</View>
          <Field label="Age in years" placeholder="e.g. 3" value={age} onChangeText={setAge} keyboardType="number-pad" />
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: adopted }} onPress={() => setAdopted(!adopted)} style={[ui.row, { minHeight: 44 }]}><View style={[styles.checkbox, adopted && { backgroundColor: colors.primary }]}>{adopted ? <Icon name="check" color="white" size={16} /> : null}</View><Text style={ui.body}>Adopted or rescued</Text></Pressable>
          <Button title="Add pet" icon="plus" loading={saving} onPress={addPet} />
        </> : null}
        {dialog === 'doctor' ? <><Text style={ui.body}>Ask your veterinarian for their PetTot ID. Linking gives them access to your pets’ checkups and media.</Text><Field label="Doctor ID" placeholder="e.g. 12" value={doctorId} onChangeText={setDoctorId} keyboardType="number-pad" /><Button title="Link doctor" icon="link" loading={saving} onPress={linkDoctor} /></> : null}
        {dialog === 'account' ? <><Avatar name={userProfile?.name} /><Text style={ui.heading}>{userProfile?.name}</Text><Text style={ui.body}>{userProfile?.email}</Text><Text style={ui.small}>Pet owner account</Text><Button title="Sign out" variant="secondary" icon="logout" onPress={logout} /></> : null}
        {dialog === 'pet' ? <><Button title="View reports" icon="file" variant="secondary" onPress={() => { setTimeline(petMenu); close(); }} /><Button title="Remove pet" icon="trash" variant="danger" onPress={() => open('remove')} /></> : null}
        {dialog === 'remove' ? <><Text style={ui.body}>Remove {petMenu?.name} and their recovery history? This cannot be undone.</Text><Button title="Keep pet" variant="secondary" onPress={close} disabled={saving} /><Button title="Remove pet" icon="trash" variant="danger" loading={saving} onPress={() => perform(token => api.delete(`/pets/${petMenu.id}`, token))} /></> : null}
        {dialog === 'unlink' ? <><Text style={ui.body}>Dr. {unlink?.doctor_name} will no longer have access to your pets’ records through this link.</Text><Button title="Keep doctor linked" variant="secondary" onPress={close} disabled={saving} /><Button title="Unlink doctor" variant="danger" loading={saving} onPress={() => perform(token => api.delete(`/subscriptions/${unlink.subscription_id}`, token))} /></> : null}
      </ScrollView>
    </AppModal>
    {checkup ? <UploadStatusUpdateModal visible pet={checkup} onClose={() => setCheckup(null)} onSuccess={() => setReportRevision(value => value + 1)} /> : null}
    {timeline ? <StatusUpdatesTimelineModal visible pet={timeline} onClose={() => { setTimeline(null); setReportRevision(value => value + 1); }} /> : null}
  </View>;
}
const styles = StyleSheet.create({
  hero: { backgroundColor: colors.primaryDark, borderRadius: 24, padding: 22, marginVertical: 12, flexDirection: 'row', alignItems: 'center', overflow: 'hidden', gap: 12 },
  heroText: { flex: 1, minWidth: 0 }, heroTitle: { color: colors.white, fontSize: 23, lineHeight: 29, fontWeight: '600', letterSpacing: -0.5 },
  heroBody: { color: '#D6E7DF', fontSize: 13, lineHeight: 20, marginTop: 10 },
  heroPaw: { backgroundColor: '#235C4E', width: 78, height: 98, borderRadius: 44, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '12deg' }] },
  latest: { color: colors.ink, fontSize: 13, lineHeight: 20, marginTop: 4 },
  doctorName: { color: colors.ink, fontSize: 16, fontWeight: '600', flexShrink: 1 },
  label: { color: colors.ink, fontWeight: '600', fontSize: 13 },
  checkbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 1, borderColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
});
