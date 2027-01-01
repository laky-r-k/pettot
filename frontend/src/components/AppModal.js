import React from "react";
import { colors } from "../ui/theme";
import { KeyboardAvoidingView, Modal, Platform, StyleSheet } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

// Native modals have their own window and need their own safe-area measurements.
export default function AppModal({ visible, onClose, children, fullScreen = false }) {
  return (
    <Modal visible={visible} transparent={!fullScreen} animationType="slide" onRequestClose={onClose}>
      <SafeAreaProvider>
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <SafeAreaView style={[styles.overlay, fullScreen && styles.fullScreen]}>{children}</SafeAreaView>
        </KeyboardAvoidingView>
      </SafeAreaProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  fullScreen: { padding: 0, backgroundColor: colors.background, alignItems: "stretch" },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.8)",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
  },
});
