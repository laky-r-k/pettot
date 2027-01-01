import React, { useCallback, useState } from 'react';
import { View, Text, FlatList, ScrollView, ActivityIndicator, StyleSheet } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import useResource from '../hooks/useResource';
import AppModal from '../components/AppModal';
import StatusUpdatesTimelineModal from '../components/StatusUpdatesTimelineModal';
import { Avatar, Brand, Button, EmptyState, IconButton, Notice, SectionHeading } from '../ui/components';
import { colors, ui } from '../ui/theme';

export default function DoctorDashboard() {
  const { userProfile, logout, getIdToken } = useAuth();
  const load = useCallback(async () => api.get('/doctors/me/subscriptions/', await getIdToken()), [getIdToken]);
  const { data: owners, loading, error, refresh } = useResource(load, []);
  const [pet, setPet] = useState(null);
  const [account, setAccount] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  async function copyId() {
    try { await Clipboard.setStringAsync(String(userProfile.id)); setCopied(true); setCopyError(''); }
    catch { setCopyError('Couldn’t copy. You can select and copy the ID below.'); }
  }
  const count = owners.reduce((total, owner) => total + (owner.pets?.length || 0), 0);
  return <View style={ui.screen}>
    <FlatList data={owners} keyExtractor={owner => String(owner.subscription_id)} refreshing={loading} onRefresh={refresh} contentContainerStyle={ui.page}
      ListHeaderComponent={<View style={ui.stack}>
        <View style={[ui.row, { justifyContent: 'space-between', marginBottom: 12 }]}><Brand small /><IconButton icon="user" label="Your account" onPress={() => setAccount(true)} /></View>
        <Text style={ui.eyebrow}>YOUR PRACTICE, CONNECTED</Text><Text style={ui.title}>Hello, Dr. {userProfile?.name?.replace(/^Dr\.?\s*/i, '').split(' ')[0]}.</Text><Text style={ui.body}>A closer look at recovery, beyond the clinic.</Text>
        <View style={[ui.card, styles.idCard]}><Text style={ui.eyebrow}>YOUR DOCTOR ID</Text><View style={ui.wrap}><Text selectable style={[ui.title, ui.grow]}>#{userProfile?.id}</Text><Button title={copied ? 'Copied' : 'Copy ID'} icon={copied ? 'check' : 'copy'} variant="secondary" onPress={copyId} /></View><Text style={ui.body}>Share this ID with owners so they can link you to their pets.</Text>{copyError ? <Notice error>{copyError}</Notice> : null}</View>
        <SectionHeading title="Your patients" detail={`${count} pets · ${owners.length} linked owners`} action={<IconButton icon="refresh" label="Refresh patients" onPress={refresh} />} />
        {error ? <Notice error>{error}</Notice> : null}
      </View>}
      ListEmptyComponent={loading ? <ActivityIndicator color={colors.primary} style={{ padding: 32 }} /> : !error ? <EmptyState icon="medical" title="Your care circle starts here" message="When an owner links your ID, their pets and recovery reports will appear here." /> : null}
      renderItem={({ item }) => <View style={ui.card}>
        <View style={ui.row}><Avatar name={item.owner_name} size={42} /><View style={ui.grow}><Text style={styles.owner}>{item.owner_name}</Text><Text style={ui.small}>Pet owner · {item.pets?.length || 0} pets</Text></View></View><View style={ui.divider} />
        {item.pets?.length ? item.pets.map(patient => <View key={patient.id} style={styles.patient}><View style={ui.row}><Avatar pet size={44} /><View style={ui.grow}><Text style={styles.owner}>{patient.name}</Text><Text style={ui.small}>{patient.species} · {patient.age} years old</Text></View></View><Button title="View recovery reports" icon="file" variant="secondary" onPress={() => setPet(patient)} /></View>) : <Text style={ui.body}>This owner hasn’t added a pet yet.</Text>}
      </View>}
    />
    <AppModal visible={account} onClose={() => setAccount(false)}><ScrollView style={ui.modalCard} contentContainerStyle={ui.modalBody}><View style={ui.row}><Text style={[ui.heading, ui.grow]}>Your account</Text><IconButton icon="close" label="Close account" onPress={() => setAccount(false)} /></View><Avatar name={userProfile?.name} /><Text style={ui.heading}>{userProfile?.name}</Text><Text style={ui.body}>{userProfile?.email}</Text>{userProfile?.license_number ? <Text style={ui.small}>License: {userProfile.license_number}</Text> : null}<Button title="Sign out" variant="secondary" icon="logout" onPress={logout} /></ScrollView></AppModal>
    {pet ? <StatusUpdatesTimelineModal visible pet={pet} onClose={() => setPet(null)} /> : null}
  </View>;
}
const styles = StyleSheet.create({
  idCard: { backgroundColor: colors.soft, marginVertical: 12 },
  owner: { color: colors.ink, fontWeight: '600', fontSize: 16 },
  patient: { gap: 12, paddingTop: 4, paddingBottom: 8 },
});
