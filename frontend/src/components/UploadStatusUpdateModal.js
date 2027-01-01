// frontend/src/components/UploadStatusUpdateModal.js
import React, { useState } from "react";
import { View, Text, Image, StyleSheet, ScrollView, Alert, Platform } from 'react-native';
import { Button, Field, IconButton, Notice } from '../ui/components';
import Icon from '../ui/Icon';
import { colors, ui } from '../ui/theme';
import * as ImagePicker from "expo-image-picker";
import AppModal from "./AppModal";
import { useAuth } from "../context/AuthContext";
import { API_BASE_URL } from "../api/client";

export default function UploadStatusUpdateModal({ visible, pet, onClose, onSuccess }) {
  const { getIdToken } = useAuth();

  const [faceAsset, setFaceAsset] = useState(null);
  const [incisionAsset, setIncisionAsset] = useState(null);
  const [videoAsset, setVideoAsset] = useState(null);
  const [notes, setNotes] = useState("");
  const [uploading, setUploading] = useState(false);

  function resetForm() {
    setFaceAsset(null);
    setIncisionAsset(null);
    setVideoAsset(null);
    setNotes("");
  }

  function alertMsg(title, message) {
    if (Platform.OS === "web") {
      window.alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  }

  async function pickImage(setter) {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      alertMsg("Permission Denied", "Camera roll permissions are required to select photos.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.8,
      allowsEditing: true,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      setter(result.assets[0]);
    }
  }

  async function pickVideo() {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      alertMsg("Permission Denied", "Camera roll permissions are required to select videos.");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["videos"],
      videoMaxDuration: 10,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      const asset = result.assets[0];
      const durationSec = (asset.duration || 0) / 1000;
      if (durationSec > 10.5) {
        alertMsg("Video Exceeds Limit", `The selected video is ${durationSec.toFixed(1)}s. Maximum allowed is 10.0 seconds.`);
        return;
      }
      setVideoAsset(asset);
    }
  }

  async function handleUpload() {
    if (!faceAsset) {
      alertMsg("Missing Photo", "Please select a Pet Face Photo.");
      return;
    }
    if (!incisionAsset) {
      alertMsg("Missing Photo", "Please select a Surgical Incision Photo.");
      return;
    }
    if (!videoAsset) {
      alertMsg("Missing Video", "Please select a 10-second Walking Video.");
      return;
    }

    setUploading(true);
    try {
      const token = await getIdToken();
      const formData = new FormData();

      // Helper to append file for cross-platform FormData
      const appendFile = async (key, asset, defaultName, defaultMime) => {
        const uri = asset.uri;
        const name = asset.fileName || defaultName;
        const type = asset.mimeType || defaultMime;

        if (Platform.OS === "web") {
          // On Web, fetch the blob from object URL
          const res = await fetch(uri);
          const blob = await res.blob();
          formData.append(key, blob, name);
        } else {
          // On React Native Mobile
          formData.append(key, {
            uri,
            name,
            type,
          });
        }
      };

      await appendFile("face_file", faceAsset, "face.jpg", "image/jpeg");
      await appendFile("incision_file", incisionAsset, "incision.jpg", "image/jpeg");
      await appendFile("video_file", videoAsset, "walking.mp4", "video/mp4");

      if (notes.trim()) {
        formData.append("notes", notes.trim());
      }

      const response = await fetch(`${API_BASE_URL}/pets/${pet.id}/status-updates/`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        body: formData,
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.detail || `Upload failed with status ${response.status}`);
      }

      alertMsg("Check-In Saved!", "Your check-in was uploaded and queued for analysis.");
      resetForm();
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      alertMsg("Upload Error", err.message || "Failed to upload daily status update.");
    } finally {
      setUploading(false);
    }
  }

  const attached = [faceAsset, incisionAsset, videoAsset].filter(Boolean).length;
  return <AppModal visible={visible} fullScreen onClose={() => { if (!uploading) onClose(); }}>
    <View style={ui.screen}>
      <View style={styles.header}><IconButton icon="back" label="Back to pets" disabled={uploading} onPress={onClose} /><View style={ui.grow}><Text style={ui.heading}>Daily checkup</Text><Text style={ui.small}>{pet?.name} · {pet?.species}</Text></View><Text style={ui.eyebrow}>{attached}/3 FILES</Text></View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={ui.page}>
        <View style={ui.stack}><Text style={ui.title}>How are they today?</Text><Text style={ui.body}>A few photos and observations help keep your vet in the picture.</Text><View style={styles.progress}>{[faceAsset, incisionAsset, videoAsset].map((asset, i) => <View key={i} style={[styles.progressSegment, asset && { backgroundColor: colors.primary }]} />)}</View></View>
        {[{ number: '01', title: 'Face photo', hint: 'A clear, front-facing photo showing the eyes, ears, and muzzle.', asset: faceAsset, setter: setFaceAsset }, { number: '02', title: 'Incision photo', hint: 'A clear close-up of the incision, in good lighting.', asset: incisionAsset, setter: setIncisionAsset }].map(section => <View key={section.number} style={ui.card}>
          <View style={ui.row}><Text style={styles.number}>{section.number}</Text><Text style={[ui.heading, ui.grow]}>{section.title}</Text>{section.asset ? <Icon name="check" /> : <Icon name="camera" />}</View><Text style={ui.body}>{section.hint}</Text>
          {section.asset ? <Image accessibilityLabel={`Selected ${section.title.toLowerCase()}`} source={{ uri: section.asset.uri }} style={styles.photo} resizeMode="cover" /> : <View style={styles.placeholder}><Icon name="camera" size={32} /><Text style={ui.small}>Choose from your gallery</Text></View>}
          <Button title={section.asset ? 'Replace photo' : 'Choose photo'} variant="secondary" icon={section.asset ? 'refresh' : 'plus'} disabled={uploading} onPress={() => pickImage(section.setter)} />
        </View>)}
        <View style={ui.card}><View style={ui.row}><Text style={styles.number}>03</Text><Text style={[ui.heading, ui.grow]}>Walking video</Text><Icon name={videoAsset ? 'check' : 'video'} /></View><Text style={ui.body}>Choose a clip of up to 10 seconds.</Text>{videoAsset ? <View style={styles.videoFile}><Icon name="video" /><View style={ui.grow}><Text numberOfLines={2} style={styles.fileName}>{videoAsset.fileName || 'Walking video'}</Text><Text style={ui.small}>{videoAsset.duration ? `${(videoAsset.duration / 1000).toFixed(1)} seconds` : 'Video selected'}</Text></View></View> : null}<Button title={videoAsset ? 'Replace video' : 'Choose video'} variant="secondary" icon="video" disabled={uploading} onPress={pickVideo} /><Text style={ui.small}>Saved for review. Automatic video analysis is not available yet.</Text></View>
        <View style={ui.card}><View style={ui.row}><Icon name="file" /><Text style={ui.heading}>Anything else?</Text></View><Field label="Daily observations · optional" placeholder="Appetite, energy, mood, or anything you’ve noticed…" value={notes} onChangeText={setNotes} multiline editable={!uploading} /></View>
        <Notice>Your report will appear in the recovery timeline after processing. It is for veterinarian review.</Notice>
      </ScrollView>
      <View style={styles.footer}><Button title={uploading ? 'Uploading checkup…' : 'Save daily checkup'} icon="arrow" loading={uploading} onPress={handleUpload} /><Text style={[ui.small, { textAlign: 'center' }]}>{uploading ? 'Keep this screen open while your files upload.' : '3 media files required · Notes are optional'}</Text></View>
    </View>
  </AppModal>;
}
const styles = StyleSheet.create({
  header: { ...ui.row, padding: 16, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  progress: { flexDirection: 'row', gap: 6, marginTop: 6 }, progressSegment: { flex: 1, height: 5, borderRadius: 4, backgroundColor: colors.border },
  number: { color: colors.primary, fontSize: 13, fontWeight: '700', backgroundColor: colors.soft, padding: 9, borderRadius: 10 },
  photo: { width: '100%', height: 180, borderRadius: 14 },
  placeholder: { backgroundColor: colors.background, padding: 25, gap: 10, alignItems: 'center', borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, borderRadius: 14 },
  videoFile: { ...ui.row, backgroundColor: colors.soft, padding: 14, borderRadius: 12 }, fileName: { color: colors.ink, fontWeight: '500' },
  footer: { padding: 16, gap: 8, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, width: '100%', maxWidth: 720, alignSelf: 'center' },
});
