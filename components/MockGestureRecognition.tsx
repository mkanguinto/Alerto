import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  ActivityIndicator
} from "react-native";

// ─────────────────────────────────────────────────────────────────────────
// Gesture → disaster mapping (Matched to your original feature)
// ─────────────────────────────────────────────────────────────────────────
const GESTURES = [
  {
    id: "peace",
    emoji: "✌️",
    label: "Peace Sign",
    query: "typhoon",
    disaster: "Typhoon",
    color: "#1565C0",
    description: "Detects Typhoon Alerts",
  },
  {
    id: "fist",
    emoji: "✊",
    label: "Closed Fist",
    query: "earthquake",
    disaster: "Earthquake",
    color: "#6D4C41",
    description: "Detects Earthquake Alerts",
  },
  {
    id: "palm",
    emoji: "🖐️",
    label: "Open Palm",
    query: "flood",
    disaster: "Flood",
    color: "#0277BD",
    description: "Detects Flood Alerts",
  },
  {
    id: "thumbsup",
    emoji: "👍",
    label: "Thumbs Up",
    query: "fire",
    disaster: "Fire",
    color: "#BF360C",
    description: "Detects Fire Alerts",
  },
];

interface MockGestureRecognitionProps {
  onResult: (query: string) => void;
  isEnabled: boolean;
}

export function MockGestureRecognition({ onResult, isEnabled }: MockGestureRecognitionProps) {
  const [phase, setPhase] = useState<"idle" | "detecting" | "result">("idle");
  const [detectedGesture, setDetectedGesture] = useState<(typeof GESTURES)[0] | null>(null);
  const [statusMessage, setStatusMessage] = useState("Tap a gesture below to simulate detection");

  const scanAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (phase === "detecting") {
      // Scanning animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanAnim, { toValue: 1, duration: 1500, useNativeDriver: true }),
          Animated.timing(scanAnim, { toValue: 0, duration: 0, useNativeDriver: true }),
        ])
      ).start();

      // Viewfinder pulse
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.05, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
        ])
      ).start();
    } else {
      scanAnim.stopAnimation();
      pulseAnim.stopAnimation();
    }
  }, [phase]);

  function handleSimulateGesture(gesture: typeof GESTURES[0]) {
    setPhase("detecting");
    setStatusMessage(`Analyzing ${gesture.label}...`);
    
    // Simulate a 2-second AI processing time
    setTimeout(() => {
      setPhase("result");
      setDetectedGesture(gesture);
      setStatusMessage(`Detected: ${gesture.disaster}!`);
      
      // Auto-trigger the search result after a brief pause
      setTimeout(() => {
        onResult(gesture.query);
      }, 1500);
    }, 2000);
  }

  function reset() {
    setPhase("idle");
    setDetectedGesture(null);
    setStatusMessage("Tap a gesture below to simulate detection");
  }

  if (!isEnabled) {
    return (
      <View style={s.center}>
        <Text style={s.disabledText}>Gesture Recognition is disabled</Text>
        <Text style={s.disabledSub}>Enable it in Profile → Accessibility</Text>
      </View>
    );
  }

  return (
    <View style={s.wrap}>
      {/* Simulation Info Badge */}
      <View style={s.simulationBadge}>
        <Text style={s.simulationBadgeText}>SIMULATION MODE</Text>
      </View>

      {/* Gesture Selection Grid (Simulation Controls) */}
      <Text style={s.sectionTitle}>Simulate Hand Signal:</Text>
      <ScrollView 
        horizontal 
        showsHorizontalScrollIndicator={false} 
        style={s.guideScroll}
        contentContainerStyle={s.guideContent}
      >
        {GESTURES.map((g) => (
          <TouchableOpacity
            key={g.id}
            disabled={phase !== "idle"}
            onPress={() => handleSimulateGesture(g)}
            style={[
              s.guideChip,
              { borderColor: g.color },
              detectedGesture?.id === g.id && { backgroundColor: g.color + "22" },
              phase !== "idle" && { opacity: 0.5 }
            ]}
          >
            <Text style={s.guideEmoji}>{g.emoji}</Text>
            <View>
              <Text style={s.guideDisaster}>{g.disaster}</Text>
              <Text style={s.guideDesc}>{g.description}</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Mock Viewfinder */}
      <View style={s.cameraWrap}>
        <Animated.View style={[s.viewfinder, { transform: [{ scale: pulseAnim }] }]}>
           <Text style={s.viewfinderPlaceholder}>📷 CAMERA SIMULATION</Text>
           
           {/* Scanning Line */}
           {phase === "detecting" && (
             <Animated.View 
               style={[
                 s.scanLine, 
                 { 
                   transform: [{ 
                     translateY: scanAnim.interpolate({
                       inputRange: [0, 1],
                       outputRange: [0, 200]
                     }) 
                   }] 
                 }
               ]} 
             />
           )}

           {/* Results Overlay */}
           {phase === "result" && detectedGesture && (
             <View style={[s.resultOverlay, { backgroundColor: detectedGesture.color + "E0" }]}>
               <Text style={s.resultEmoji}>{detectedGesture.emoji}</Text>
               <Text style={s.resultLabel}>{detectedGesture.label}</Text>
               <Text style={s.resultSub}>{detectedGesture.disaster}</Text>
             </View>
           )}
        </Animated.View>

        <View style={s.frameOverlay}>
          <View style={[s.corner, s.tl]} />
          <View style={[s.corner, s.tr]} />
          <View style={[s.corner, s.bl]} />
          <View style={[s.corner, s.br]} />
          
          {phase === "detecting" && (
            <View style={s.processingBadge}>
               <ActivityIndicator size="small" color="#FFF" />
               <Text style={s.processingText}>Analyzing Mock Signal...</Text>
            </View>
          )}
        </View>
      </View>

      {/* Status */}
      <Text style={s.hint}>{statusMessage}</Text>

      {/* Action (Reset) */}
      {phase === "result" && (
        <TouchableOpacity style={s.resetBtn} onPress={reset}>
           <Text style={s.resetBtnTxt}>🔄 Start New Simulation</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { width: "100%", paddingVertical: 10 },
  center: { alignItems: "center", paddingVertical: 32 },
  simulationBadge: { 
    backgroundColor: "#FFECB3", 
    paddingHorizontal: 8, 
    paddingVertical: 4, 
    borderRadius: 6, 
    alignSelf: "flex-start",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#FFE082"
  },
  simulationBadgeText: { fontSize: 10, fontWeight: "800", color: "#F57C00" },
  sectionTitle: { fontSize: 12, fontWeight: "700", color: "#666", marginBottom: 10 },
  disabledText: { fontSize: 14, fontWeight: "600", color: "#0D0D0D", marginBottom: 4 },
  disabledSub: { fontSize: 12, color: "#888" },
  guideScroll: { marginBottom: 20 },
  guideContent: { gap: 8 },
  guideChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1.5,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: "#FAFAFA",
  },
  guideEmoji: { fontSize: 24 },
  guideDisaster: { fontSize: 13, fontWeight: "800", color: "#0D0D0D" },
  guideDesc: { fontSize: 11, color: "#888" },
  cameraWrap: {
    width: "100%",
    height: 200,
    borderRadius: 16,
    backgroundColor: "#F0F0F0",
    overflow: "hidden",
    position: "relative",
    borderWidth: 2,
    borderColor: "#E0E0E0"
  },
  viewfinder: { flex: 1, alignItems: "center", justifyContent: "center" },
  viewfinderPlaceholder: { fontSize: 12, color: "#AAA", fontWeight: "700", letterSpacing: 1 },
  scanLine: { 
    position: "absolute", 
    top: 0, 
    left: 0, 
    right: 0, 
    height: 3, 
    backgroundColor: "#D62828", 
    shadowColor: "#D62828",
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 5
  },
  frameOverlay: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  corner: { position: "absolute", width: 24, height: 24, borderColor: "#CCC", borderWidth: 2 },
  tl: { top: 10, left: 10, borderRightWidth: 0, borderBottomWidth: 0 },
  tr: { top: 10, right: 10, borderLeftWidth: 0, borderBottomWidth: 0 },
  bl: { bottom: 10, left: 10, borderRightWidth: 0, borderTopWidth: 0 },
  br: { bottom: 10, right: 10, borderLeftWidth: 0, borderTopWidth: 0 },
  processingBadge: {
    backgroundColor: "rgba(0,0,0,0.7)",
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: "row",
    gap: 8,
    alignItems: "center"
  },
  processingText: { color: "#FFF", fontWeight: "700", fontSize: 12 },
  resultOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
  },
  resultEmoji: { fontSize: 48, marginBottom: 8 },
  resultLabel: { fontSize: 18, fontWeight: "800", color: "#FFF" },
  resultSub: { fontSize: 12, color: "rgba(255,255,255,0.8)", fontWeight: "600" },
  hint: { fontSize: 12, color: "#888", textAlign: "center", marginTop: 12 },
  resetBtn: { marginTop: 16, alignSelf: "center", paddingVertical: 8, paddingHorizontal: 16 },
  resetBtnTxt: { color: "#1565C0", fontWeight: "700", fontSize: 13 }
});
