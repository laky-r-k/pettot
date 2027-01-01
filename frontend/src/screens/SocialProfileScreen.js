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

function PetCircle({ pet, onPress }) {
  return <Pressable style={styles.petCircle} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Open ${pet.name}'s profile`}>
    <View style={styles.petRing}><SocialPhoto url={pet.profile_photo_url} style={styles.petCirclePhoto} /></View>
    <Text style={styles.petCircleName} numberOfLines={1}>{pet.name}</Text>
  </Pressable>;
}

function PostDetail({ post, canDelete, onDelete }) {
  return <View style={styles.postDetail}>
    <View style={ui.row}><Avatar pet size={40} /><View style={ui.grow}><Text style={styles.strong}>{post.pet_name}</Text><Text style={ui.small}>@{post.author_username}</Text></View>{canDelete ? <IconButton icon="trash" label="Delete post" onPress={onDelete} /> : null}</View>
    {post.media_files?.map(media => <SocialPhoto key={media.id} mediaId={media.id} style={styles.detailPhoto} />)}
    {post.caption ? <Text style={ui.body}><Text style={styles.strong}>@{post.author_username} </Text>{post.caption}</Text> : null}
  </View>;
}

export default function SocialProfileScreen({ onBack }) {
  const { userProfile, getIdToken } = useAuth();
  const [petId, setPetId] = useState(null);
  const [selectedPost, setSelectedPost] = useState(null);
  const [modal, setModal] = useState(null);
  const [bio, setBio] = useState('');
  const [name, setName] = useState('');
  const [caption, setCaption] = useState('');
  const [photos, setPhotos] = useState([]);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');
  const [revision, setRevision] = useState(0);
  const [selectedPetId, setSelectedPetId] = useState(null);

  const load = useCallback(async () => {
    const token = await getIdToken();
    if (petId) {
      try { return await api.get(`/social/pets/${petId}`, token); }
      catch (err) {
        if (err.status !== 404) throw err;
        const pet = await api.get(`/pets/${petId}`, token);
        return { ...pet, owner_username: userProfile.username, posts: [], socialApiUnavailable: true };
      }
    }
    try { return await api.get(`/social/users/${encodeURIComponent(userProfile.username)}`, token); }
    catch (err) {
      if (err.status !== 404) throw err;
      const pets = await api.get('/pets/', token);
      return { ...userProfile, bio: null, avatar_url: null, pets: pets.map(pet => ({ ...pet, bio: null, profile_photo_url: null })), posts: [], socialApiUnavailable: true };
    }
  }, [getIdToken, petId, revision, userProfile]);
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
    if (data?.socialApiUnavailable) { setActionError('Profile photo uploads are waiting for the social backend update.'); return; }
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
    if (data?.socialApiUnavailable) { setActionError('Profile editing is waiting for the social backend update.'); return; }
    setSaving(true); setActionError('');
    try {
      const token = await getIdToken();
      await api.patch(petId ? `/social/pets/${petId}` : '/social/me', petId ? { bio } : { name, bio }, token);
      setModal(null); setRevision(value => value + 1);
    } catch (err) { setActionError(err.message); }
    finally { setSaving(false); }
  }
  async function createPost() {
    if (data?.socialApiUnavailable) { setActionError('Photo posting is waiting for the social backend update.'); return; }
    const targetId = petId || selectedPetId;
    if (!targetId) { setActionError('Choose a pet for this post.'); return; }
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
    try { await api.delete(`/social/posts/${postId}`, await getIdToken()); setSelectedPost(null); setRevision(value => value + 1); }
    catch (err) { setActionError(err.message); }
  }

  if (loading && !data) return <View style={[ui.screen, styles.center]}><ActivityIndicator color={colors.primary} /></View>;
  if (error && !data) return <View style={[ui.screen, ui.page]}><Button title="Back" icon="back" variant="ghost" onPress={onBack} /><Notice error>{error}</Notice><Button title="Try again" icon="refresh" onPress={refresh} /></View>;
  const isPet = !!petId;
  const posts = data.posts || [];
  const gridItems = posts.flatMap(post => (post.media_files || []).map(media => ({ id: `${post.id}-${media.id}`, mediaId: media.id, post })));
  const postCount = posts.length;

  return <View style={ui.screen}>
    <FlatList
      data={gridItems}
      key={isPet ? `pet-${petId}` : 'owner-profile'}
      keyExtractor={item => item.id}
      numColumns={3}
      columnWrapperStyle={styles.gridRow}
      contentContainerStyle={styles.profilePage}
      onRefresh={refresh}
      refreshing={loading}
      ListHeaderComponent={<View style={ui.stack}>
        <View style={styles.topBar}>
          <Button title={isPet ? 'Profile' : 'Care'} icon="back" variant="ghost" onPress={isPet ? () => { setPetId(null); setActionError(''); } : onBack} />
          <Text style={styles.username}>{isPet ? data.name : `@${data.username}`}</Text>
          {!isPet && !data.socialApiUnavailable ? <IconButton icon="plus" label="Create a pet post" onPress={() => { setSelectedPetId(data.pets?.[0]?.id || null); setPhotos([]); setCaption(''); setActionError(''); setModal('post'); }} /> : <View style={styles.topSpacer} />}
        </View>

        <View style={styles.profileSummary}>
          <Pressable onPress={chooseProfilePhoto} accessibilityRole="button" accessibilityLabel="Change profile photo">
            <SocialPhoto url={isPet ? data.profile_photo_url : data.avatar_url} style={styles.mainAvatar} />
          </Pressable>
          <View style={styles.stats}>
            <View style={styles.stat}><Text style={styles.statNumber}>{postCount}</Text><Text style={styles.statLabel}>posts</Text></View>
            {!isPet ? <Pressable style={styles.stat} onPress={() => {}}><Text style={styles.statNumber}>{data.pets?.length || 0}</Text><Text style={styles.statLabel}>pets</Text></Pressable> : <View style={styles.stat}><Text style={styles.statNumber}>{data.age}</Text><Text style={styles.statLabel}>years</Text></View>}
            {isPet ? <View style={styles.stat}><Text style={styles.statNumber}>{data.species}</Text><Text style={styles.statLabel}>species</Text></View> : null}
          </View>
        </View>
        <View style={styles.bioBlock}>
          <Text style={styles.profileName}>{isPet ? data.name : data.name}</Text>
          {isPet ? <Text style={ui.small}>Pet profile · @{data.owner_username}</Text> : <Text style={ui.small}>Pet parent · @{data.username}</Text>}
          {data.bio ? <Text style={[ui.body, { marginTop: 5 }]}>{data.bio}</Text> : null}
        </View>
        <View style={styles.actionRow}>
          <Button title="Edit profile" variant="secondary" onPress={openProfileEditor} disabled={data.socialApiUnavailable} style={styles.actionButton} />
          {isPet ? <Button title="Add post" icon="plus" onPress={() => { setPhotos([]); setCaption(''); setActionError(''); setModal('post'); }} disabled={data.socialApiUnavailable} style={styles.actionButton} /> : null}
        </View>

        {!isPet ? <View style={styles.petsSection}>
          <Text style={styles.sectionTitle}>Pets</Text>
          {data.pets?.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.petCircles}>{data.pets.map(pet => <PetCircle key={pet.id} pet={pet} onPress={() => setPetId(pet.id)} />)}</ScrollView> : <Text style={ui.small}>Add a pet in your care dashboard to create their profile.</Text>}
        </View> : <View style={styles.petInfo}><Text style={ui.small}>{data.species} · {data.age} {data.age === 1 ? 'year' : 'years'} old</Text></View>}

        <View style={styles.gridHeading}><Icon name="camera" size={19} /><Text style={styles.sectionTitle}>Posts</Text></View>
        {data.socialApiUnavailable ? <Notice>Profiles and pets are shown using your current backend. Photo posts and profile edits will work after the social API branch is deployed.</Notice> : null}
        {actionError ? <Notice error>{actionError}</Notice> : null}
      </View>}
      ListEmptyComponent={<EmptyState icon="camera" title="No posts yet" message={data.socialApiUnavailable ? 'This profile is ready. The social API update is needed to save and display photo posts.' : 'Photos shared for this pet will appear here.'} />}
      renderItem={({ item }) => <Pressable onPress={() => setSelectedPost(item.post)} style={styles.gridTile} accessibilityRole="button" accessibilityLabel={`Open post by ${item.post.author_username}`}><SocialPhoto mediaId={item.mediaId} style={styles.gridPhoto} /></Pressable>}
    />

    <AppModal visible={modal === 'profile'} onClose={() => !saving && setModal(null)}><ScrollView style={ui.modalCard} contentContainerStyle={ui.modalBody} keyboardShouldPersistTaps="handled"><View style={ui.row}><Text style={[ui.heading, ui.grow]}>Edit {isPet ? data.name : 'profile'}</Text><IconButton icon="close" label="Close" onPress={() => setModal(null)} /></View>{actionError ? <Notice error>{actionError}</Notice> : null}{!isPet ? <Field label="Name" value={name} onChangeText={setName} maxLength={120} /> : null}<Field label="Bio" value={bio} onChangeText={setBio} multiline maxLength={500} placeholder={isPet ? `Tell people about ${data.name}` : 'A little about you and your pets'} /><Button title="Save profile" loading={saving} onPress={saveProfile} /></ScrollView></AppModal>
    <AppModal visible={modal === 'post'} onClose={() => !saving && setModal(null)}><ScrollView style={ui.modalCard} contentContainerStyle={ui.modalBody} keyboardShouldPersistTaps="handled"><View style={ui.row}><Text style={[ui.heading, ui.grow]}>New post</Text><IconButton icon="close" label="Close" onPress={() => setModal(null)} /></View><Notice>Share a photo on your pet’s profile. Posts are visible to signed-in PetTot users.</Notice>{actionError ? <Notice error>{actionError}</Notice> : null}{!isPet ? <View style={ui.stack}><Text style={ui.small}>POST TO PET PROFILE</Text><View style={ui.wrap}>{data.pets?.map(pet => <Button key={pet.id} title={pet.name} variant={selectedPetId === pet.id ? 'primary' : 'secondary'} onPress={() => setSelectedPetId(pet.id)} />)}</View></View> : null}<Field label="Caption" value={caption} onChangeText={setCaption} multiline maxLength={2200} placeholder="Write a caption…" /><Button title={photos.length ? `Choose photos (${photos.length})` : 'Choose photos'} icon="camera" variant="secondary" onPress={choosePhotos} />{photos.length ? <View style={styles.previewGrid}>{photos.map((photo, index) => <Image key={`${photo.uri}-${index}`} source={{ uri: photo.uri }} style={styles.previewPhoto} />)}</View> : null}<Button title="Share post" icon="plus" loading={saving} onPress={createPost} /></ScrollView></AppModal>
    <AppModal visible={!!selectedPost} onClose={() => setSelectedPost(null)}><ScrollView style={ui.modalCard} contentContainerStyle={ui.modalBody}><View style={ui.row}><Text style={[ui.heading, ui.grow]}>Post</Text><IconButton icon="close" label="Close post" onPress={() => setSelectedPost(null)} /></View>{selectedPost ? <PostDetail post={selectedPost} canDelete={selectedPost.author_username === userProfile.username && !data.socialApiUnavailable} onDelete={() => deletePost(selectedPost.id)} /> : null}</ScrollView></AppModal>
  </View>;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  profilePage: { paddingHorizontal: 14, paddingBottom: 32, width: '100%', maxWidth: 650, alignSelf: 'center', gap: 0 },
  topBar: { minHeight: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderColor: colors.border },
  username: { fontSize: 17, fontWeight: '700', color: colors.ink },
  topSpacer: { width: 44, height: 44 },
  profileSummary: { flexDirection: 'row', alignItems: 'center', paddingVertical: 20, gap: 20 },
  mainAvatar: { width: 82, height: 82, borderRadius: 41, backgroundColor: colors.soft },
  photoPlaceholder: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.soft },
  stats: { flex: 1, flexDirection: 'row', justifyContent: 'space-around' },
  stat: { alignItems: 'center', minWidth: 58 },
  statNumber: { fontSize: 16, color: colors.ink, fontWeight: '700' },
  statLabel: { color: colors.muted, fontSize: 12, marginTop: 3 },
  bioBlock: { gap: 2 },
  profileName: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 14 },
  actionButton: { flex: 1, minHeight: 40, paddingVertical: 8 },
  petsSection: { paddingTop: 22, paddingBottom: 18, gap: 10 },
  sectionTitle: { color: colors.ink, fontSize: 15, fontWeight: '700' },
  petCircles: { gap: 14, paddingVertical: 4, paddingRight: 10 },
  petCircle: { alignItems: 'center', width: 74, gap: 5 },
  petRing: { width: 66, height: 66, borderRadius: 33, padding: 2, borderWidth: 1.5, borderColor: colors.primary },
  petCirclePhoto: { width: '100%', height: '100%', borderRadius: 31, backgroundColor: colors.peach },
  petCircleName: { maxWidth: 72, color: colors.ink, fontSize: 12 },
  petInfo: { paddingTop: 12, paddingBottom: 16 },
  gridHeading: { height: 45, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderTopWidth: 1, borderColor: colors.border },
  gridRow: { gap: 3, marginBottom: 3 },
  gridTile: { flex: 1, aspectRatio: 1, backgroundColor: colors.soft },
  gridPhoto: { width: '100%', height: '100%' },
  postDetail: { gap: 12 },
  strong: { color: colors.ink, fontWeight: '700' },
  detailPhoto: { width: '100%', aspectRatio: 1, borderRadius: 10, backgroundColor: colors.soft },
  previewGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  previewPhoto: { width: '32%', aspectRatio: 1, borderRadius: 8, backgroundColor: colors.soft },
});
