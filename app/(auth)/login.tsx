import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Image,
  Animated,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
  ActivityIndicator,
} from "react-native";
import { useRouter } from "expo-router";
import { auth } from "../../firebaseConfig";
import { signInWithEmailAndPassword } from "firebase/auth";



const SIREN_IMAGE_1 = require("../../assets/images/siren1.png");

export default function Login() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailFocused, setEmailFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [loading, setLoading] = useState(false);

  const shakeAnim = useRef(new Animated.Value(0)).current;



  function shake() {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -6, duration: 60, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 60, useNativeDriver: true }),
    ]).start();
  }



  async function handleLogin() {
    if (!email || !password) {
      Alert.alert("Notice", "Please fill in all fields");
      shake();
      return;
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email, password);
      router.replace("/(tabs)/dashboard");
    } catch (error: any) {
      shake();
      console.error("Login error:", error);
      
      if (error.code === "auth/user-not-found") {
        Alert.alert("Login Failed", "No account found with this email.");
      } else if (error.code === "auth/wrong-password") {
        Alert.alert("Login Failed", "Incorrect password.");
      } else if (error.code === "auth/invalid-email") {
        Alert.alert("Login Failed", "Please enter a valid email address.");
      } else if (error.code === "auth/too-many-requests") {
        Alert.alert("Login Failed", "Too many failed attempts. Please try again later.");
      } else {
        Alert.alert("Login Failed", "Something went wrong. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.logoRow}>
            <Text style={styles.logoText}>ALERT</Text>
            <Image source={SIREN_IMAGE_1} style={styles.sirenIcon} resizeMode="contain" />
          </View>

          <Animated.View style={[styles.card, { transform: [{ translateX: shakeAnim }] }]}>
            <Text style={styles.formTitle}>Login to your Account</Text>

            <TextInput
              style={[styles.input, emailFocused && styles.inputFocused]}
              placeholder="Email"
              placeholderTextColor="#AAAAAA"
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
              onFocus={() => setEmailFocused(true)}
              onBlur={() => setEmailFocused(false)}
              editable={!loading}
            />

            <TextInput
              style={[styles.input, passwordFocused && styles.inputFocused]}
              placeholder="Password"
              placeholderTextColor="#AAAAAA"
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              onFocus={() => setPasswordFocused(true)}
              onBlur={() => setPasswordFocused(false)}
              editable={!loading}
            />



            <TouchableOpacity
              style={[styles.primaryBtn, loading && styles.btnDisabled]}
              onPress={handleLogin}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? <ActivityIndicator color="#FFF" /> : <Text style={styles.primaryBtnText}>Login</Text>}
            </TouchableOpacity>
          </Animated.View>



          <View style={styles.termsContainer}>
            <Text style={styles.termsText}>By continuing, you agree to our </Text>
            <TouchableOpacity onPress={() => router.push('/terms')}>
              <Text style={styles.termsLink}>Terms and Conditions</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.switchRow}>
            <Text style={styles.switchText}>Don't have an account? </Text>
            <TouchableOpacity onPress={() => router.push("/(auth)/signup")}>
              <Text style={styles.switchLink}>Sign up</Text>
            </TouchableOpacity>
          </View>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#FFFFFF" },
  scroll: { flexGrow: 1, paddingHorizontal: 28, paddingTop: 48, paddingBottom: 32, alignItems: "center" },
  logoRow: { flexDirection: "row", alignItems: "center", marginBottom: 48 },
  logoText: { fontSize: 32, fontWeight: "900", letterSpacing: 6, color: "#0D0D0D" },
  sirenIcon: { width: 38, height: 38, marginLeft: 4 },
  card: { width: "100%", marginBottom: 28 },
  formTitle: { fontSize: 22, fontWeight: "600", color: "#0D0D0D", marginBottom: 22 },
  input: { width: "100%", height: 52, borderWidth: 1.5, borderColor: "#E0E0E0", borderRadius: 10, paddingHorizontal: 16, fontSize: 14, color: "#0D0D0D", backgroundColor: "#FAFAFA", marginBottom: 14 },
  inputFocused: { borderColor: "#D62828", backgroundColor: "#FFFFFF" },

  primaryBtn: { width: "100%", height: 52, backgroundColor: "#D62828", borderRadius: 12, alignItems: "center", justifyContent: "center" },
  primaryBtnText: { color: "#FFFFFF", fontWeight: "700", fontSize: 16, letterSpacing: 0.5 },
  btnDisabled: { opacity: 0.6 },

  switchRow: { flexDirection: "row", alignItems: "center" },
  switchText: { fontSize: 13, color: "#888888" },
  switchLink: { fontSize: 13, fontWeight: "700", color: "#D62828" },
  termsContainer: {
  flexDirection: 'row',
  flexWrap: 'wrap',
  justifyContent: 'center',
  alignItems: 'center',
  marginTop: 20,
  marginBottom: 10,
  paddingHorizontal: 20,
},
termsText: {
  fontSize: 12,
  color: '#888',
},
termsLink: {
  fontSize: 12,
  color: '#D62828',
  fontWeight: '600',
  textDecorationLine: 'underline',
},
});