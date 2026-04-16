import { MaterialCommunityIcons, MaterialIcons } from "@expo/vector-icons";
import { collection, getDocs } from "firebase/firestore";
import { getDownloadURL, getStorage, ref } from "firebase/storage";
import React, { useContext, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Image,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";
import MapView, { Marker, Polygon, PROVIDER_GOOGLE } from "react-native-maps";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAccessibility } from "../../components/AccessibilityContext";
import { db } from "../../firebaseConfig";
import { LocationContext } from "../_layout";
import { ScaledText } from "../ScaledText";
import { LoadingScreen } from "../../components/LoadingScreen";

const { width, height } = Dimensions.get("window");

const COLORS = {
  primary: "#D62828",
  primaryDark: "#A02020",
  primaryLight: "#FF4444",
  background: "#F8F9FA",
  surface: "#FFFFFF",
  text: {
    primary: "#0D0D0D",
    secondary: "#666666",
    tertiary: "#999999",
  },
  hazard: {
    flood: "#2196F3",
    earthquake: "#F44336",
    volcano: "#FF9800",
    liquefaction: "#9C27B0",
  },
  status: {
    success: "#4CAF50",
    warning: "#FFC107",
    error: "#D62828",
  },
  border: "#EBEBEB",
};

type EvacuationCenter = {
  id: string;
  name: string;
  address: string;
  district: string;
  latitude: number;
  longitude: number;
  type: string;
  imageUrl?: string;
  capacity?: number;
  distance?: number;
};

const FLOOD_HAZARD_AREAS = [
  {
    id: "flood_mm",
    name: "Metro Manila Flood Zone",
    riskLevel: "High",
    coordinates: [
      { latitude: 14.65, longitude: 120.95 },
      { latitude: 14.66, longitude: 120.97 },
      { latitude: 14.64, longitude: 120.98 },
      { latitude: 14.63, longitude: 120.96 },
    ],
  },
  {
    id: "flood_pampanga",
    name: "Pampanga Flood Zone",
    riskLevel: "Medium",
    coordinates: [
      { latitude: 14.95, longitude: 120.65 },
      { latitude: 14.97, longitude: 120.67 },
      { latitude: 14.96, longitude: 120.69 },
      { latitude: 14.94, longitude: 120.67 },
    ],
  },
];

const EARTHQUAKE_FAULT_LINES = [
  {
    id: "fault_mv",
    name: "Marikina Valley Fault",
    magnitude: "6.7–7.2",
    coordinates: [
      { latitude: 14.75, longitude: 121.1 },
      { latitude: 14.7, longitude: 121.08 },
      { latitude: 14.65, longitude: 121.06 },
      { latitude: 14.6, longitude: 121.04 },
      { latitude: 14.55, longitude: 121.02 },
    ],
  },
];

const VOLCANOES = [
  {
    id: "volc_1",
    name: "Mayon Volcano",
    latitude: 13.2567,
    longitude: 123.6854,
    elevation: "2,463 m",
    status: "Active",
  },
  {
    id: "volc_2",
    name: "Taal Volcano",
    latitude: 14.0102,
    longitude: 120.9973,
    elevation: "311 m",
    status: "Restless",
  },
  {
    id: "volc_3",
    name: "Pinatubo",
    latitude: 15.1372,
    longitude: 120.3491,
    elevation: "1,486 m",
    status: "Dormant",
  },
];

const LIQUEFACTION_ZONES = [
  {
    id: "liq_mm",
    name: "Manila Bay Area",
    riskLevel: "High",
    coordinates: [
      { latitude: 14.58, longitude: 120.95 },
      { latitude: 14.59, longitude: 120.96 },
      { latitude: 14.585, longitude: 120.97 },
      { latitude: 14.575, longitude: 120.955 },
    ],
  },
];

function getDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLon / 2) *
    Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function HazardMap() {
  const { latitude, longitude } = useContext(LocationContext);
  const { isLocationEnabled } = useAccessibility();

  const hazardMapRef = useRef<MapView>(null);
  const centerMapRef = useRef<MapView>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideUpAnim = useRef(new Animated.Value(100)).current;
  const modalScaleAnim = useRef(new Animated.Value(0.8)).current;

  const [allCenters, setAllCenters] = useState<EvacuationCenter[]>([]);
  const [nearbyCenters, setNearbyCenters] = useState<EvacuationCenter[]>([]);
  const [selectedCenter, setSelectedCenter] = useState<EvacuationCenter | null>(null);
  const [loading, setLoading] = useState(true);
  const [infoModal, setInfoModal] = useState(false);
  const [mapType, setMapType] = useState<"standard" | "satellite">("standard");
  const [activeTab, setActiveTab] = useState<"hazards" | "centers">("centers");
  const [imageErrors, setImageErrors] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const animations = [
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 600,
        useNativeDriver: true,
      }),
      Animated.timing(slideUpAnim, {
        toValue: 0,
        duration: 500,
        useNativeDriver: true,
      }),
    ];
    Animated.parallel(animations).start();
    loadCenters();
  }, []);

  useEffect(() => {
    if (infoModal) {
      Animated.spring(modalScaleAnim, {
        toValue: 1,
        tension: 40,
        friction: 7,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(modalScaleAnim, {
        toValue: 0.8,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
  }, [infoModal]);

  // Handle image loading error
  const handleImageError = (centerId: string) => {
    setImageErrors(prev => ({ ...prev, [centerId]: true }));
  };

  async function loadCenters() {
    try {
      const snapshot = await getDocs(collection(db, "evacuation_centers"));
      const data = snapshot.docs.map((d) => ({
        id: d.id,
        ...d.data(),
      })) as EvacuationCenter[];

      // Generate storage URLs for images
      const centersWithImages = await Promise.all(
        data.map(async (center) => {
          if (!center.imageUrl) {
            const fileName = center.name.replace(/[^a-zA-Z0-9]/g, ' ')
              .trim()
              .replace(/\s+/g, '_') + '.jpg';
            const storagePath = `evacuation_centers/${fileName}`;

            try {
              const storage = getStorage();
              const url = await getDownloadURL(ref(storage, storagePath));
              return { ...center, imageUrl: url };
            } catch (error) {
              return center;
            }
          }
          return center;
        })
      );

      setAllCenters(centersWithImages);

      if (latitude && longitude) {
        const withDist = centersWithImages.map((c) => ({
          ...c,
          distance: getDistance(latitude, longitude, c.latitude, c.longitude),
        }));
        setNearbyCenters(
          withDist
            .filter((c) => (c.distance || 0) <= 10)
            .sort((a, b) => (a.distance || 0) - (b.distance || 0))
        );
      } else {
        setNearbyCenters(centersWithImages);
      }
    } catch (e) {
      console.error("❌ Error loading centers:", e);
    } finally {
      setLoading(false);
    }
  }

  // Update nearby centers when location changes
  useEffect(() => {
    if (latitude && longitude && allCenters.length > 0) {
      const withDist = allCenters.map((c) => ({
        ...c,
        distance: getDistance(latitude, longitude, c.latitude, c.longitude),
      }));
      const sorted = withDist
        .filter((c) => (c.distance || 0) <= 10)
        .sort((a, b) => (a.distance || 0) - (b.distance || 0));
      setNearbyCenters(sorted);
    }
  }, [latitude, longitude, allCenters]);

  function openDirections(center: EvacuationCenter) {
    const url = `https://www.google.com/maps/dir/?api=1&destination=${center.latitude},${center.longitude}&travelmode=walking`;
    Linking.openURL(url);
  }

  const closeInfoModal = () => {
    Animated.timing(modalScaleAnim, {
      toValue: 0.8,
      duration: 200,
      useNativeDriver: true,
    }).start(() => setInfoModal(false));
  };

  const mapRegion = {
    latitude: latitude || 14.62,
    longitude: longitude || 120.98,
    latitudeDelta: 0.15,
    longitudeDelta: 0.15,
  };

  const getFallbackIcon = (type: string) => {
    switch (type) {
      case "School": return "🏫";
      case "Covered Court": return "🏟️";
      default: return "🏛️";
    }
  };


  return (
    <SafeAreaView style={styles.safe}>
      <Animated.View style={[styles.container, { opacity: fadeAnim }]}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.headerContent}>
            <View style={styles.headerTop}>
              <ScaledText variant="h2" style={styles.headerTitle}>Disaster Watch</ScaledText>
            </View>
          </View>
          <View style={styles.headerControls}>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => setMapType(mapType === "standard" ? "satellite" : "standard")}
            >
              <MaterialIcons name={mapType === "standard" ? "map" : "satellite"} size={20} color={COLORS.primary} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.headerBtn} onPress={() => setInfoModal(true)}>
              <MaterialIcons name="info-outline" size={20} color={COLORS.primary} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Tab Selector */}
        <View style={styles.tabContainer}>
          <View style={styles.tabBackground} />
          <TouchableOpacity
            style={[styles.tab, activeTab === "centers" && styles.tabActive]}
            onPress={() => setActiveTab("centers")}
          >
            <MaterialIcons name="location-city" size={18} color={activeTab === "centers" ? "#FFF" : COLORS.text.secondary} />
            <ScaledText variant="label" style={[styles.tabText, activeTab === "centers" && styles.tabTextActive]}>Centers</ScaledText>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.tab, activeTab === "hazards" && styles.tabActive]}
            onPress={() => setActiveTab("hazards")}
          >
            <MaterialIcons name="warning" size={18} color={activeTab === "hazards" ? "#FFF" : COLORS.text.secondary} />
            <ScaledText variant="label" style={[styles.tabText, activeTab === "hazards" && styles.tabTextActive]}>Hazards</ScaledText>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          {activeTab === "centers" && (
            <Animated.View style={[styles.mapContainer, { transform: [{ translateY: slideUpAnim }] }]}>
              <View style={styles.mapWrap}>
                {loading ? (
                  <View style={{ flex: 1 }}>
                    <LoadingScreen 
                      message="Locating evacuation centers..." 
                      subMessage="Calculating nearest safe zones"
                    />
                  </View>
                ) : (
                    <MapView
                      ref={centerMapRef}
                      style={styles.map}
                      provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
                      initialRegion={mapRegion}
                      mapType={mapType}
                      showsUserLocation={isLocationEnabled}
                      showsCompass
                    >
                    {nearbyCenters.map((c) => (
                      <Marker
                        key={c.id}
                        coordinate={{ latitude: c.latitude, longitude: c.longitude }}
                        title={c.name}
                        description={c.type}
                        onPress={() => setSelectedCenter(c)}
                      >
                        <View style={[styles.centerMarker, selectedCenter?.id === c.id && styles.centerMarkerActive]}>
                          <MaterialIcons name="location-on" size={14} color="#FFF" />
                        </View>
                      </Marker>
                    ))}
                  </MapView>
                )}
              </View>

              {/* Selected Center Card */}
              {selectedCenter && (
                <View style={styles.card}>
                  <View style={styles.cardHeader}>
                    <View style={styles.cardIcon}>
                      <MaterialIcons name="location-city" size={20} color={COLORS.primary} />
                    </View>
                    <View style={styles.cardInfo}>
                      <ScaledText variant="h4" style={styles.cardName}>{selectedCenter.name}</ScaledText>
                      <ScaledText variant="label" style={styles.cardType}>{selectedCenter.type}</ScaledText>
                    </View>
                    <TouchableOpacity onPress={() => setSelectedCenter(null)}>
                      <MaterialIcons name="close" size={22} color={COLORS.text.tertiary} />
                    </TouchableOpacity>
                  </View>
                  <View style={styles.cardDetails}>
                    <ScaledText variant="body">{selectedCenter.address}</ScaledText>
                    {selectedCenter.distance && (
                      <ScaledText variant="caption" style={{ color: COLORS.primary, marginTop: 4 }}>
                        {isLocationEnabled ? (
                          <>📍 {selectedCenter.distance.toFixed(1)} km from you</>
                        ) : (
                          <MaterialIcons name="location-off" size={12} color={COLORS.primary} />
                        )}
                      </ScaledText>
                    )}
                  </View>
                  <TouchableOpacity style={styles.dirBtn} onPress={() => openDirections(selectedCenter)}>
                    <MaterialIcons name="directions" size={18} color="#FFF" />
                    <ScaledText variant="button" style={{ color: "#FFF" }}>Get Directions</ScaledText>
                  </TouchableOpacity>
                </View>
              )}

              {/* Nearby List */}
              <View style={styles.listSection}>
                <ScaledText variant="label" style={styles.listTitle}>
                  {isLocationEnabled && latitude && longitude ? "NEARBY CENTERS (WITHIN 10KM)" : "ALL CENTERS"}
                </ScaledText>
                {nearbyCenters.length === 0 && !loading ? (
                  <View style={styles.emptyState}>
                    <ScaledText variant="body">No centers found within 10km.</ScaledText>
                  </View>
                ) : (
                  nearbyCenters.map((center) => (
                    <TouchableOpacity
                      key={center.id}
                      style={styles.listItem}
                      onPress={() => {
                        setSelectedCenter(center);
                        centerMapRef.current?.animateToRegion({
                          latitude: center.latitude,
                          longitude: center.longitude,
                          latitudeDelta: 0.02,
                          longitudeDelta: 0.02,
                        });
                      }}
                    >
                      <View style={styles.listIconWrap}>
                        {center.imageUrl && !imageErrors[center.id] ? (
                          <Image
                            source={{ uri: center.imageUrl }}
                            style={styles.centerThumb}
                            onError={() => handleImageError(center.id)}
                          />
                        ) : (
                          <ScaledText style={{ fontSize: 18 }}>{getFallbackIcon(center.type)}</ScaledText>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <ScaledText variant="h4">{center.name}</ScaledText>
                        <ScaledText variant="caption" style={{ color: "#888" }}>{center.district}</ScaledText>
                        {center.distance && (
                          <ScaledText variant="caption" style={{ color: COLORS.primary, fontWeight: "600" }}>
                            {isLocationEnabled ? (
                              `${center.distance.toFixed(1)} km away`
                            ) : (
                              <MaterialIcons name="location-off" size={14} color={COLORS.primary} />
                            )}
                          </ScaledText>
                        )}
                      </View>
                      <MaterialIcons name="chevron-right" size={24} color="#CCC" />
                    </TouchableOpacity>
                  ))
                )}
              </View>
            </Animated.View>
          )}

          {activeTab === "hazards" && (
            <Animated.View style={[styles.mapContainer, { transform: [{ translateY: slideUpAnim }] }]}>
              <View style={styles.mapWrap}>
                <MapView
                  ref={hazardMapRef}
                  style={styles.map}
                  provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
                  initialRegion={mapRegion}
                  mapType={mapType}
                  showsUserLocation={isLocationEnabled}
                >
                  {FLOOD_HAZARD_AREAS.map((area) => (
                    <Polygon
                      key={area.id}
                      coordinates={area.coordinates}
                      fillColor="rgba(33,150,243,0.25)"
                      strokeColor={COLORS.hazard.flood}
                      strokeWidth={2}
                    />
                  ))}
                  {EARTHQUAKE_FAULT_LINES.map((fault) => (
                    <Polygon
                      key={fault.id}
                      coordinates={fault.coordinates}
                      fillColor="rgba(244,67,54,0.25)"
                      strokeColor={COLORS.hazard.earthquake}
                      strokeWidth={3}
                    />
                  ))}
                  {LIQUEFACTION_ZONES.map((zone) => (
                    <Polygon
                      key={zone.id}
                      coordinates={zone.coordinates}
                      fillColor="rgba(156,39,176,0.25)"
                      strokeColor={COLORS.hazard.liquefaction}
                      strokeWidth={2}
                    />
                  ))}
                  {VOLCANOES.map((v) => (
                    <Marker key={v.id} coordinate={{ latitude: v.latitude, longitude: v.longitude }} title={v.name}>
                      <View style={styles.volcMarker}>
                        <MaterialCommunityIcons name="volcano" size={18} color="#FFF" />
                      </View>
                    </Marker>
                  ))}
                </MapView>

                {/* Legend */}
                <View style={styles.legend}>
                  <ScaledText variant="caption" style={styles.legendTitle}>Hazard Types</ScaledText>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendIndicator, { backgroundColor: COLORS.hazard.flood }]} />
                    <ScaledText variant="caption">Flood Zones</ScaledText>
                  </View>
                  <View style={styles.legendItem}>
                    <View style={[styles.legendIndicator, { backgroundColor: COLORS.hazard.earthquake }]} />
                    <ScaledText variant="caption">Fault Lines</ScaledText>
                  </View>
                </View>
              </View>
            </Animated.View>
          )}

          <View style={styles.footerWrap}>
            <ScaledText variant="caption" style={styles.footer}>
              Monitoring Active • Last updated {new Date().toLocaleTimeString()}
            </ScaledText>
          </View>
        </ScrollView>
      </Animated.View>

      <Modal visible={infoModal} transparent animationType="fade" onRequestClose={closeInfoModal}>
        <View style={styles.modalOverlay}>
          <Animated.View style={[styles.modalBox, { transform: [{ scale: modalScaleAnim }] }]}>
            <View style={styles.modalHead}>
              <ScaledText variant="h3">About Disaster Watch</ScaledText>
              <TouchableOpacity onPress={closeInfoModal}>
                <MaterialIcons name="close" size={24} color="#888" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <ScaledText variant="body">
                This map identifies natural hazards in Luzon and helps you locate the nearest evacuation centers within a 10km radius.
              </ScaledText>
            </ScrollView>
            <TouchableOpacity style={styles.modalCloseBtn} onPress={closeInfoModal}>
              <ScaledText variant="button" style={{ color: "#FFF" }}>Understood</ScaledText>
            </TouchableOpacity>
          </Animated.View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerContent: { flex: 1 },
  headerTop: { flexDirection: "row", alignItems: "center" },
  headerTitle: { color: COLORS.text.primary, fontWeight: "900", letterSpacing: 0.5 },
  headerControls: { flexDirection: "row", gap: 10 },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.background,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  tabContainer: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginVertical: 12,
    backgroundColor: "#EEE",
    borderRadius: 24,
    height: 48,
    padding: 4,
  },
  tabBackground: { position: "absolute", borderRadius: 24 },
  tab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 20 },
  tabActive: { backgroundColor: COLORS.primary },
  tabText: { color: COLORS.text.secondary },
  tabTextActive: { color: "#FFF", fontWeight: "700" },
  scrollContainer: { flex: 1 },
  mapContainer: { paddingBottom: 20 },
  mapWrap: {
    height: height * 0.4,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: "#EEE",
  },
  map: { flex: 1 },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  centerMarker: {
    backgroundColor: COLORS.primary,
    borderRadius: 16,
    padding: 6,
    borderWidth: 2,
    borderColor: "#FFF",
  },
  centerMarkerActive: { backgroundColor: "#000", transform: [{ scale: 1.2 }] },
  card: {
    marginHorizontal: 16,
    marginTop: 14,
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  cardIcon: { width: 40, height: 40, backgroundColor: "#FFF0F0", borderRadius: 10, alignItems: "center", justifyContent: "center" },
  cardInfo: { flex: 1 },
  cardName: { fontSize: 16, fontWeight: "800" },
  cardType: { fontSize: 12, color: "#888" },
  cardDetails: { marginBottom: 14 },
  dirBtn: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  listSection: { marginTop: 20, paddingHorizontal: 16 },
  listTitle: { fontSize: 10, fontWeight: "800", color: "#AAA", letterSpacing: 1, marginBottom: 10 },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFF",
    marginBottom: 8,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  listIconWrap: { width: 50, height: 50, backgroundColor: "#FFF0F0", borderRadius: 25, alignItems: "center", justifyContent: "center", marginRight: 12, overflow: "hidden" },
  centerThumb: { width: 50, height: 50, borderRadius: 25 },
  emptyState: { padding: 40, alignItems: "center" },
  volcMarker: { backgroundColor: COLORS.hazard.volcano, borderRadius: 15, padding: 6, borderWidth: 2, borderColor: "#FFF" },
  legend: { position: "absolute", bottom: 10, left: 10, backgroundColor: "#FFF", padding: 8, borderRadius: 10, borderWidth: 1, borderColor: "#EEE" },
  legendTitle: { fontWeight: "800", marginBottom: 4 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 2 },
  legendIndicator: { width: 10, height: 10, borderRadius: 2 },
  footerWrap: { paddingVertical: 20, alignItems: "center" },
  footer: { color: "#AAA" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: 20 },
  modalBox: { backgroundColor: "#FFF", borderRadius: 24, padding: 20, width: "100%", maxWidth: 400 },
  modalHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  modalCloseBtn: { backgroundColor: COLORS.primary, borderRadius: 12, height: 48, alignItems: "center", justifyContent: "center", marginTop: 20 },
  locationDisabledContainer: { flex: 1, alignItems: "center", justifyContent: "center", padding: 40 },
  locationDisabledIconWrap: { width: 80, height: 80, borderRadius: 40, backgroundColor: "#EEE", alignItems: "center", justifyContent: "center", marginBottom: 20 },
  locationDisabledTitle: { fontWeight: "800", marginBottom: 10 },
  locationDisabledBody: { color: "#888", textAlign: "center" },
});