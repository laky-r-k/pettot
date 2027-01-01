import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { api, API_BASE_URL } from '../api/client';
import { useAuth } from '../context/AuthContext';
import useResource from '../hooks/useResource';
import AppModal from '../components/AppModal';
import { Avatar, Button, EmptyState, Field, IconButton, Notice } from '../ui/components';
import Icon from '../ui/Icon';
import { colors, ui } from '../ui/theme';

function SocialPhoto({ mediaId, url, style }) {
  const { getIdToken } = useAuth();
  const [token, setToken] = useState(null);
  React.useEffect(() => { getIdToken().then(setToken).catch(() => {}); }, [getIdToken]);
  if (!url && !mediaId) return <View style={[styles.photoPlaceholder, style]}><Icon name="camera" color={colors.muted} /></View>;
  const uri = url ? `${API_BASE_URL}${url}` : `${API_BASE_URL}/social/media/${mediaId}`;
  return <Image source={{ uri, headers: token ? { Authorization: `Bearer ${token}` } : {} }} style={style} resizeMode="cover" />;
}

function PostCard({ post, onDelete }) {
  return <View style={styles.postCard}>
    <View style={ui.row}><Avatar pet size={38} /><View style={ui.grow}><Text style={styles.postTitle}>{post.pet_name}</Text><Text style={ui.small}>@{post.author_username}</Text></View>{onDelete ? <IconButton icon="trash" label="Delete post" onPress={onDelete} /> : null}</View>
    {post.media_files?.length ? <View style={styles.photoGrid}>{post.media_files.map(media => <SocialPhoto key={media.id} mediaId={media.id} style={styles.postPhoto} />)}</View> : null}
    {post.caption ? <Text style={ui.body}><Text style={styles.postTitle}>@{post.author_username} </Text>{post.caption}</Text> : null}
  </View>;
}

export default function SocialProfileScreen({ onBack }) {
  const { userProfile, getIdToken } = useAuth();
  const [petId, setPetId] = useState(null);
  const [modal, setModal] = useState(null);
  const [bio, setBio] = useState('');
  const [name, setName] = useState('');
  const [caption, setCaption] = useState('');
  const [photos, setPhotos] = useState([]);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [revision, setRevision] = useState(0);
  const load = useCallback(async () => {
    const token = await getIdToken();
    const endpoint = petId ? `/social/pets/${petId}` : `/social/users/${encodeURIComponent(userProfile.username)}`;
    return api.get(endpoint, token);
  }, [getIdToken, petId, userProfile.username, revision]);
  const { data, loading, error, refresh } = useResource(load, null);

  function openProfileEditor() {
    setName(petId ? '' : data?.name || '');
    setBio(data?.bio || ''); setActionError(''); setModal('profile');
  }
  async function choosePhotos() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setActionError('Allow photo access to choose pictures.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 10, quality: 0.85 });
    if (!result.canceled) setPhotos(result.assets.slice(0, 10));
  }
  async function chooseProfilePhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { setActionError('Allow photo access to choose a profile picture.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.85 });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    const body = new FormData();
    if (Platform.OS === 'web') {
      const response = await fetch(asset.uri); body.append('photo', await response.blob(), asset.fileName || 'profile.jpg');
    } else body.append('photo', { uri: asset.uri, name: asset.fileName || 'profile.jpg', type: asset.mimeType || 'image/jpeg' });
    setSaving(true); setActionError('');
    try {
      const token = await getIdToken();
      const endpoint = petId ? `/social/pets/${petId}/profile-photo` : '/social/me/avatar';
      const response = await fetch(`${API_BASE_URL}${endpoint}`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, body });
      if (!response.ok) { const err = await response.json(); throw new Error(err.detail || 'Could not update profile photo'); }
      setRevision(value => value + 1);
    } catch (err) { setActionError(err.message); }
    finally { setSaving(false); }
  }
  async function saveProfile() {
    setSaving(true); setActionError('');
    try {
      const token = await getIdToken();
      await api.patch(petId ? `/social/pets/${petId}` : '/social/me', petId ? { bio } : { name, bio }, token);
      setModal(null); setRevision(value => value + 1);
    } catch (err) { setActionError(err.message); }
    finally { setSaving(false); }
  }
  async function createPost() {
    if (!petId && !selectedPetId) { setActionError('Choose a pet for this post.'); return; }
    const targetId = petId || selectedPetId;
    if (!photos.length) { setActionError('Choose at least one photo.'); return; }
    setSaving(true); setActionError('');
    try {
      const body = new FormData(); body.append('caption', caption.trim());
      for (const asset of photos) {
        if (Platform.OS === 'web') {
          const response = await fetch(asset.uri); body.append('photos', await response.blob(), asset.fileName || 'pet-photo.jpg');
        } else body.append('photos', { uri: asset.uri, name: asset.fileName || 'pet-photo.jpg', type: asset.mimeType || 'image/jpeg' });
      }
      const token = await getIdToken();
      const response = await fetch(`${API_BASE_URL}/social/pets/${targetId}/posts`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, body });
      if (!response.ok) { const err = await response.json(); throw new Error(err.detail || 'Could not create post'); }
      setCaption(''); setPhotos([]); setModal(null); setRevision(value => value + 1);
    } catch (err) { setActionError(err.message); }
    finally { setSaving(false); }
  }
  async function deletePost(postId) {
    try { await api.delete(`/social/posts/${postId}`, await getIdToken()); setRevision(value => value + 1); }
    catch (err) { setActionError(err.message); }
  }

  const [selectedPetId, setSelectedPetId] = useState(null);
  if (loading && !data) return <View style={[ui.screen, styles.center]}><ActivityIndicator color={colors.primary} /></View>;
  if (error && !data) return <View style={[ui.screen, ui.page]}><Button title="Back" icon="back" variant="ghost" onPress={onBack} /><Notice error>{error}</Notice><Button title="Try again" icon="refresh" onPress={refresh} /></View>;
  const petProfile = !!petId;
  const displayName = data.name;
  const avatarUrl = petProfile ? data.profile_photo_url : data.avatar_url;
  const posts = data.posts;
  return <View style={ui.screen}>
    <FlatList data={posts || []} keyExtractor={post => String(post.id)} contentContainerStyle={ui.page} onRefresh={refresh} refreshing={loading}
      ListHeaderComponent={<View style={ui.stack}>
        <View style={[ui.row, { justifyContent: 'space-between' }]}><Button title="Care dashboard" icon="back" variant="ghost" onPress={petProfile ? () => setPetId(null) : onBack} /><Text style={ui.eyebrow}>PETTOT SOCIAL</Text></View>
        <View style={styles.profileHead}>
          <Pressable onPress={chooseProfilePhoto} accessibilityRole="button" accessibilityLabel="Change profile photo"><SocialPhoto url={avatarUrl} style={styles.profilePhoto} /></Pressable>
          <View style={ui.grow}><Text style={ui.title}>{displayName}</Text><Text style={ui.small}>@{petProfile ? data.owner_username : data.username}</Text>{petProfile ? <Text style={ui.body}>{data.species} · {data.age} years</Text> : null}</View>
        </View>
        {data.bio ? <Text style={ui.body}>{data.bio}</Text> : <Text style={ui.small}>Add a little about {petProfile ? data.name : 'yourself'}.</Text>}
        <View style={ui.wrap}>
          <Button title="Edit profile" icon="user" variant="secondary" onPress={openProfileEditor} />
          {!petProfile && data.pets?.length ? <Button title="New post" icon="plus" onPress={() => { setSelectedPetId(data.pets[0].id); setPhotos([]); setCaption(''); setActionError(''); setModal('post'); }} /> : null}
          {petProfile ? <Button title="Post a photo" icon="plus" onPress={() => { setSelectedPetId(petId); setPhotos([]); setCaption(''); setActionError(''); setModal('post'); }} /> : null}
        </View>
        {!petProfile && !data.pets?.length ? <Notice>Add a pet from your care dashboard before posting a photo.</Notice> : null}
        {!petProfile && data.pets?.length ? <View style={ui.stack}><Text style={ui.heading}>Pets</Text><View style={styles.petRow}>{data.pets.map(pet => <Pressable key={pet.id} style={styles.petChip} onPress={() => setPetId(pet.id)}><SocialPhoto url={pet.profile_photo_url} style={styles.petChipPhoto} /><Text style={styles.petName}>{pet.name}</Text><Text style={ui.small}>{pet.species}</Text></Pressable>)}</View></View> : null}
        <Text style={ui.heading}>{petProfile ? `${data.name}’s photos` : 'Your posts'}</Text>
        {actionError ? <Notice error>{actionError}</Notice> : null}
      </View>}
      ListEmptyComponent={<EmptyState icon="camera" title="No posts yet" message="Share a favorite photo of your pet to start this profile’s gallery." />}
      renderItem={({ item }) => <PostCard post={item} onDelete={item.author_username === userProfile.username ? () => deletePost(item.id) : null} />}
    />
    <AppModal visible={modal === 'profile'} onClose={() => !saving && setModal(null)}><ScrollView style={ui.modalCard} contentContainerStyle={ui.modalBody} keyboardShouldPersistTaps="handled"><View style={ui.row}><Text style={[ui.heading, ui.grow]}>Edit {petProfile ? data.name : 'profile'}</Text><IconButton icon="close" label="Close" onPress={() => setModal(null)} /></View>{actionError ? <Notice error>{actionError}</Notice> : null}{!petProfile ? <Field label="Name" value={name} onChangeText={setName} maxLength={120} /> : null}<Field label="Bio" value={bio} onChangeText={setBio} multiline maxLength={500} placeholder={petProfile ? `Tell people about ${data.name}` : 'A little about you and your pets'} /><Button title="Save profile" loading={saving} onPress={saveProfile} /></ScrollView></AppModal>
    <AppModal visible={modal === 'post'} onClose={() => !saving && setModal(null)}><ScrollView style={ui.modalCard} contentContainerStyle={ui.modalBody} keyboardShouldPersistTaps="handled"><View style={ui.row}><Text style={[ui.heading, ui.grow]}>New pet post</Text><IconButton icon="close" label="Close" onPress={() => setModal(null)} /></View><Notice>Posts are visible to signed-in PetTot users.</Notice>{actionError ? <Notice error>{actionError}</Notice> : null}{!petProfile ? <View style={ui.stack}><Text style={ui.small}>POSTING AS</Text><View style={ui.wrap}>{data.pets?.map(pet => <Button key={pet.id} title={pet.name} variant={selectedPetId === pet.id ? 'primary' : 'secondary'} onPress={() => setSelectedPetId(pet.id)} />)}</View></View> : null}<Field label="Caption" value={caption} onChangeText={setCaption} multiline maxLength={2200} placeholder="Write a caption…" /><Button title={photos.length ? `Choose photos (${photos.length})` : 'Choose photos'} icon="camera" variant="secondary" onPress={choosePhotos} />{photos.length ? <View style={styles.photoGrid}>{photos.map((photo, index) => <Image key={`${photo.uri}-${index}`} source={{ uri: photo.uri }} style={styles.postPhoto} />)}</View> : null}<Button title="Share post" icon="plus" loading={saving} onPress={createPost} /></ScrollView></AppModal>
  </View>;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  profileHead: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 10 },
  profilePhoto: { width: 92, height: 92, borderRadius: 46, backgroundColor: colors.soft },
  photoPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  petRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  petChip: { width: 94, alignItems: 'center', gap: 4 },
  petChipPhoto: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.peach },
  petName: { color: colors.ink, fontSize: 14, fontWeight: '700' },
  postCard: { backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 12 },
  postTitle: { color: colors.ink, fontWeight: '700' },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  postPhoto: { width: '48%', aspectRatio: 1, borderRadius: 12, backgroundColor: colors.soft },
});
