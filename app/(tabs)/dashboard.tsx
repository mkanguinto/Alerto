import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from "expo-router";
import { collection, getDocs } from "firebase/firestore";
import React, { useContext, useEffect, useState } from "react";
import {
  Alert,
  Dimensions,
  Image,
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  RefreshControl
} from "react-native";
import AsyncStorage from '@react-native-async-storage/async-storage';
import AlertDetailModal from "../AlertDetailModal";
import { GlobalSearchModal } from '../../components/GlobalSearchModal';
import { useGlobalSearch } from '../../components/useGlobalSearch';
import { VoiceResult } from '../../components/VoiceRecognition';
import { auth, db } from '../../firebaseConfig';
import { LocationContext } from '../_layout';
import { useAlerts } from '../AlertsContext';
import { ScaledText } from "../ScaledText";
import { LoadingScreen } from '../../components/LoadingScreen';
import { useAccessibility } from '../../components/AccessibilityContext';

const QUICK_ACCESS = [
  { id: 1, icon: "siren1.png", label: "Alerts", isImage: true },
  { id: 2, icon: "location-city", label: "Evacuation Centers", isImage: false, isMaterialIcon: true },
  { id: 3, icon: "hotlines.png", label: "Emergency Hotlines", isImage: true },
  { id: 4, icon: "checklist.png", label: "Go-Bag Checklist", isImage: true },
];

export default function Dashboard() {
  const router = useRouter();
  const [modalVisible, setModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filteredAlerts, setFilteredAlerts] = useState<any[]>([]);
  const [voiceResults, setVoiceResults] = useState<VoiceResult[]>([]);
  const [voiceQuery, setVoiceQuery] = useState("");
  const { location, latitude, longitude } = useContext(LocationContext);
  const [userName, setUserName] = useState('User');
  const [nearestCenters, setNearestCenters] = useState<any[]>([]);
  const [currentDate, setCurrentDate] = useState(new Date());
  const [centersLoading, setCentersLoading] = useState(true);
  const [selectedAlert, setSelectedAlert] = useState<any | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);

  const { topAlerts, loading, refresh } = useAlerts();
  const { performGlobalSearch } = useGlobalSearch();
  const { isLocationEnabled } = useAccessibility();

  const onRefresh = async () => {
    setRefreshing(true);
    if (refresh) await refresh();
    setRefreshing(false);
  };

  useEffect(() => {
    const currentUser = auth.currentUser;
    if (currentUser) {
      if (currentUser.displayName) {
        setUserName(currentUser.displayName);
      } else if (currentUser.email) {
        setUserName(currentUser.email.split('@')[0]);
      }
    }
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentDate(new Date());
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  // Check if new user — show welcome modal once
  useEffect(() => {
    const checkFirstTime = async () => {
      try {
        const seen = await AsyncStorage.getItem('@alerto_welcome_seen');
        if (!seen) {
          setShowWelcome(true);
        }
      } catch (e) { }
    };
    checkFirstTime();
  }, []);

  const dismissWelcome = async () => {
    setShowWelcome(false);
    try {
      await AsyncStorage.setItem('@alerto_welcome_seen', 'true');
    } catch (e) { }
  };

  const formatDate = (date: Date) => {
    const options: Intl.DateTimeFormatOptions = {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    };
    return date.toLocaleDateString(undefined, options);
  };

  const formatTime = (date: Date) => {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  function getDistance(lat1: number, lon1: number, lat2: number, lon2: number) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  useEffect(() => {
    async function loadNearestCenters() {
      try {
        const snapshot = await getDocs(collection(db, "evacuation_centers"));
        const allCenters = snapshot.docs.map((d) => ({ id: d.id, ...d.data() })) as any[];

        if (latitude && longitude) {
          const withDistance = allCenters.map((center) => {
            const dist = getDistance(latitude, longitude, center.latitude, center.longitude);
            return { ...center, distance: dist };
          });
          withDistance.sort((a, b) => a.distance - b.distance);
          setNearestCenters(withDistance.slice(0, 3));
        } else {
          setNearestCenters(allCenters.slice(0, 3));
        }
      } catch (error) {
        console.log("❌ Error loading centers:", error);
      } finally {
        setCentersLoading(false);
      }
    }
    loadNearestCenters();
  }, [latitude, longitude]);

  const detectDisasterType = (query: string): string | null => {
    const lowerQuery = query.toLowerCase();
    if (lowerQuery.includes("flood")) return "flood";
    if (lowerQuery.includes("typhoon")) return "typhoon";
    if (lowerQuery.includes("fire")) return "fire";
    if (lowerQuery.includes("earthquake")) return "earthquake";
    return null;
  };

  const filterAlertsByDisasterType = (disasterType: string, alertsToFilter: any[]): any[] => {
    if (disasterType === "typhoon") {
      return alertsToFilter.filter(alert => alert.type === "typhoon");
    } else if (disasterType === "earthquake") {
      return alertsToFilter.filter(alert => alert.type === "earthquake");
    } else if (disasterType === "flood") {
      return alertsToFilter.filter(alert =>
        alert.title.toLowerCase().includes("flood") ||
        alert.desc.toLowerCase().includes("flood")
      );
    } else if (disasterType === "fire") {
      return alertsToFilter.filter(alert =>
        alert.title.toLowerCase().includes("fire") ||
        alert.desc.toLowerCase().includes("fire")
      );
    }
    return [];
  };

  const handleVoiceResults = (query: string, results: VoiceResult[] | undefined) => {
    setVoiceQuery(query);
    setSearchQuery(query);
    setModalVisible(false);

    // For voice search, we now show the results on the dashboard with links
    if (results && results.length > 0) {
      setVoiceResults(results);
      const disasterType = detectDisasterType(query);
      if (disasterType) {
        const filtered = filterAlertsByDisasterType(disasterType, topAlerts);
        setFilteredAlerts(filtered);
      }
      return;
    }

    // Fallback: try disaster type detection from query string
    const disasterType = detectDisasterType(query);
    if (disasterType) {
      const filtered = filterAlertsByDisasterType(disasterType, topAlerts);
      setFilteredAlerts(filtered);
      return;
    }

    // Generic fallback
    if (results && results.length > 0) {
      setVoiceResults(results);
    }
  };

  const performSearch = (query: string) => {
    const lowerQuery = query.toLowerCase();
    setSearchQuery(query);
    setVoiceResults([]);
    setVoiceQuery("");

    const disasterType = detectDisasterType(query);
    if (disasterType) {
      const filtered = filterAlertsByDisasterType(disasterType, topAlerts);
      setFilteredAlerts(filtered);
      setModalVisible(false);
      setTimeout(() => { router.push("/alerts"); }, 500);
      return;
    } else {
      const filtered = topAlerts.filter(alert =>
        alert.title.toLowerCase().includes(lowerQuery) ||
        alert.desc.toLowerCase().includes(lowerQuery) ||
        alert.type.toLowerCase().includes(lowerQuery)
      );
      setFilteredAlerts(filtered);
    }
    setModalVisible(false);
  };

  const clearSearch = () => {
    setSearchQuery("");
    setFilteredAlerts([]);
  };

  const clearVoiceResults = () => {
    setVoiceResults([]);
    setVoiceQuery("");
  };

  const handleVoiceResultTap = (result: VoiceResult) => {
    if (result.type === 'hotline') {
      router.push("/hotlines");
    } else if (result.type === 'checklist') {
      router.push("/prep-guide");
    } else if (result.type === 'center') {
      router.push("/hazard-map");
    } else if (result.type === 'alert') {
      const filtered = topAlerts.filter(a => a.id === result.id);
      setFilteredAlerts(filtered);
      setVoiceResults([]);
      setVoiceQuery("");
    }
  };

  const pageLoading = loading || centersLoading;

  if (pageLoading) {
    return <LoadingScreen
      message="Checking for active alerts..."
      subMessage="Fetching the latest updates for your safety"
    />;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#D62828" />
        }
      >
        <View style={styles.topRow}>
          <TouchableOpacity style={styles.searchBar} onPress={() => setModalVisible(true)}>
            <ScaledText style={[searchQuery ? styles.searchTxt : styles.searchPlaceholder, { fontSize: 14 }]}>
              {searchQuery || "Search alerts..."}
            </ScaledText>
          </TouchableOpacity>
          {searchQuery ? (
            <TouchableOpacity style={[styles.searchBtn, { backgroundColor: "#666" }]} onPress={clearSearch}>
              <ScaledText style={[styles.searchBtnIcon, { fontSize: 18 }]}>✕</ScaledText>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.searchBtn} onPress={() => setModalVisible(true)}>
              <Image
                source={require("../../assets/images/search.png")}
                style={styles.searchIcon}
              />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View>
              <ScaledText variant="h2" style={styles.userName}>Hello, {userName}</ScaledText>
              <View style={styles.locationRow}>
                <MaterialIcons 
                  name={isLocationEnabled ? "location-pin" : "location-off"} 
                  size={14} 
                  color="rgba(255,255,255,0.85)" 
                />
                <ScaledText variant="caption" style={styles.locationText}>
                  {isLocationEnabled ? location : "No location found"}
                </ScaledText>
              </View>
            </View>
            <View style={styles.profileCircle}>
              <ScaledText style={styles.profileInitial}>{userName.charAt(0).toUpperCase()}</ScaledText>
            </View>
          </View>

          <View style={styles.timeBanner}>
            <View style={styles.timeBlock}>
              <MaterialIcons name="event" size={14} color="#FFF" />
              <ScaledText variant="caption" style={styles.dateTimeText}>{formatDate(currentDate)}</ScaledText>
            </View>
            <View style={styles.timeBlock}>
              <MaterialIcons name="access-time" size={14} color="#FFF" />
              <ScaledText variant="caption" style={styles.dateTimeText}>{formatTime(currentDate)}</ScaledText>
            </View>
          </View>
        </View>

        <ScaledText variant="h3" style={styles.sectionTitle}>Quick access</ScaledText>
        <View style={styles.quickRow}>
          {QUICK_ACCESS.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={styles.quickTile}
              onPress={() => {
                if (item.label === "Evacuation Centers") router.push("/hazard-map");
                if (item.label === "Alerts") router.push("/alerts");
                if (item.label === "Go-Bag Checklist") router.push("/prep-guide");
                if (item.label === "Emergency Hotlines") router.push("/hotlines");
              }}
            >
              {item.isMaterialIcon ? (
                <MaterialIcons name={item.icon as any} size={28} color="#0D0D0D" style={styles.quickIconMaterial} />
              ) : (
                <Image
                  source={
                    item.icon === "siren1.png"
                      ? require("../../assets/images/siren1.png")
                      : item.icon === "hotlines.png"
                        ? require("../../assets/images/hotlines.png")
                        : require("../../assets/images/checklist.png")
                  }
                  style={styles.quickIconImage}
                />
              )}
              <ScaledText variant="caption" style={styles.quickLabel}>{item.label}</ScaledText>
            </TouchableOpacity>
          ))}
        </View>

        {/* Voice Results Section */}
        {voiceResults.length > 0 && (
          <View>
            <View style={styles.sectionHeader}>
              <ScaledText variant="h3" style={styles.sectionTitle}>
                Results for "{voiceQuery}"
              </ScaledText>
              <TouchableOpacity onPress={clearVoiceResults}>
                <ScaledText variant="label" style={styles.seeAll}>Clear</ScaledText>
              </TouchableOpacity>
            </View>

            {voiceResults.map((result, idx) => {
              let targetTab = "";
              let tabLabel = "";

              if (result.type === 'alert') { targetTab = "/alerts"; tabLabel = "See in Alerts"; }
              else if (result.type === 'center') { targetTab = "/hazard-map"; tabLabel = "View in Map"; }
              else if (result.type === 'hotline') { targetTab = "/hotlines"; tabLabel = "Go to Hotlines"; }
              else if (result.type === 'checklist') { targetTab = "/prep-guide"; tabLabel = "Open Prep Guide"; }

              if (result.type === 'alert') {
                return (
                  <View key={idx} style={[styles.alertCard, { backgroundColor: result.color || "#E8802F" }]}>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => handleVoiceResultTap(result)}
                    >
                      <View style={styles.alertTop}>
                        <View style={styles.levelBadge}>
                          <ScaledText variant="label" style={styles.levelTxt}>{result.source}</ScaledText>
                        </View>
                        <ScaledText variant="caption" style={styles.alertTime}>{result.icon}</ScaledText>
                      </View>
                      <ScaledText variant="h4" style={styles.alertTitle}>{result.title}</ScaledText>
                      <ScaledText variant="body" style={styles.alertDesc}>{result.desc}</ScaledText>
                    </TouchableOpacity>

                    {targetTab && (
                      <TouchableOpacity
                        style={styles.resultLinkBtn}
                        onPress={() => router.push(targetTab as any)}
                      >
                        <ScaledText variant="label" style={styles.resultLinkText}>{tabLabel} →</ScaledText>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              } else if (result.type === 'center') {
                return (
                  <View key={idx} style={styles.centerCard}>
                    <TouchableOpacity
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                      onPress={() => handleVoiceResultTap(result)}
                    >
                      <View style={styles.centerIconWrap}>
                        <MaterialIcons name="location-city" size={20} color="#D62828" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <ScaledText variant="body" style={styles.centerName}>{result.title}</ScaledText>
                        <ScaledText variant="caption" style={styles.centerType}>{result.desc}</ScaledText>
                      </View>
                      <ScaledText variant="h4" style={styles.centerDist}>›</ScaledText>
                    </TouchableOpacity>

                    {targetTab && (
                      <TouchableOpacity
                        style={styles.resultLinkBtnCenter}
                        onPress={() => router.push(targetTab as any)}
                      >
                        <ScaledText variant="label" style={styles.resultLinkTextCenter}>View in Map →</ScaledText>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              } else {
                return (
                  <View key={idx} style={[styles.actionCard]}>
                    <TouchableOpacity
                      style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                      onPress={() => handleVoiceResultTap(result)}
                    >
                      <ScaledText style={[styles.actionIcon, { fontSize: 28 }]}>{result.icon}</ScaledText>
                      <View style={{ flex: 1 }}>
                        <ScaledText variant="body" style={styles.actionTitle}>{result.title}</ScaledText>
                        <ScaledText variant="caption" style={styles.actionDesc}>{result.desc}</ScaledText>
                      </View>
                      <ScaledText variant="h4" style={styles.actionArrow}>›</ScaledText>
                    </TouchableOpacity>

                    {targetTab && (
                      <TouchableOpacity
                        style={styles.resultLinkBtnAction}
                        onPress={() => router.push(targetTab as any)}
                      >
                        <ScaledText variant="label" style={styles.resultLinkTextCenter}>{tabLabel} →</ScaledText>
                      </TouchableOpacity>
                    )}
                  </View>
                );
              }
            })}
          </View>
        )}

        <View style={styles.sectionHeader}>
          <ScaledText variant="h3" style={styles.sectionTitle}>
            {searchQuery ? `Results for "${searchQuery}"` : "Active alerts"}
          </ScaledText>
          {searchQuery ? (
            <TouchableOpacity onPress={clearSearch}>
              <ScaledText variant="label" style={styles.seeAll}>Clear</ScaledText>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={() => router.push("/alerts")}>
              <ScaledText variant="label" style={styles.seeAll}>View all</ScaledText>
            </TouchableOpacity>
          )}
        </View>

        {loading ? (
          <ScaledText variant="body" style={{ color: "#888", marginBottom: 12 }}>Loading alerts...</ScaledText>
        ) : filteredAlerts.length === 0 && searchQuery && voiceResults.length === 0 ? (
          <ScaledText variant="body" style={{ color: "#888", marginBottom: 12 }}>
            No alerts found for "{searchQuery}"
          </ScaledText>
        ) : topAlerts.length === 0 && !searchQuery ? (
          <ScaledText variant="body" style={{ color: "#888", marginBottom: 12 }}>No active alerts</ScaledText>
        ) : (
          (searchQuery ? filteredAlerts : topAlerts).map((a) => (
            <TouchableOpacity
              key={a.id}
              style={[styles.alertCard, { backgroundColor: a.color }]}
              onPress={() => setSelectedAlert(a)}
            >
              <View style={styles.alertTop}>
                <View style={styles.levelBadge}><ScaledText variant="label" style={styles.levelTxt}>{a.level}</ScaledText></View>
                <ScaledText variant="caption" style={styles.alertTime}>{a.time}</ScaledText>
              </View>
              <ScaledText variant="h4" style={styles.alertTitle} numberOfLines={1}>{a.title}</ScaledText>
              <ScaledText variant="body" style={styles.alertDesc} numberOfLines={2}>{a.desc}</ScaledText>
            </TouchableOpacity>
          ))
        )}

        <View style={styles.sectionHeader}>
          <ScaledText variant="h3" style={styles.sectionTitle}>Nearest Center</ScaledText>
          <TouchableOpacity onPress={() => router.push("/hazard-map")}>
            <ScaledText variant="label" style={styles.seeAll}>View all</ScaledText>
          </TouchableOpacity>
        </View>

        {nearestCenters.map((c) => (
          <TouchableOpacity key={c.id} style={styles.centerCard} onPress={() => router.push("/hazard-map")}>
            {/* location-city icon — same as hazard map markers */}
            <View style={styles.centerIconWrap}>
              <MaterialIcons name="location-city" size={20} color="#D62828" />
            </View>
            <View style={{ flex: 1 }}>
              <ScaledText variant="body" style={styles.centerName}>{c.name}</ScaledText>
              <ScaledText variant="caption" style={styles.centerType}>{c.type || "Evacuation Center"}</ScaledText>
            </View>
            <View style={{ alignItems: "flex-end" }}>
              {isLocationEnabled ? (
                <ScaledText variant="label" style={styles.centerDist}>{c.distance ? `${c.distance.toFixed(1)} km` : "—"}</ScaledText>
              ) : (
                <MaterialIcons name="location-off" size={16} color="#AAA" />
              )}
            </View>
          </TouchableOpacity>
        ))}

        <View style={{ height: 20 }} />
      </ScrollView>

      <GlobalSearchModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        onSearch={performSearch}
        onVoiceResults={handleVoiceResults}
        allAlerts={topAlerts}
        nearestCenters={nearestCenters}
      />

      {selectedAlert && (
        <Modal
          visible={true}
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => setSelectedAlert(null)}
        >
          <AlertDetailModal alert={selectedAlert} onClose={() => setSelectedAlert(null)} />
        </Modal>
      )}

      {/* Welcome Onboarding Modal */}
      <Modal
        visible={showWelcome}
        animationType="fade"
        transparent
        onRequestClose={dismissWelcome}
      >
        <View style={styles.welcomeOverlay}>
          <View style={styles.welcomeCard}>
            <ScrollView showsVerticalScrollIndicator={false}>
              {/* Logo / Brand */}
              <View style={styles.welcomeLogoWrap}>
                <View style={styles.welcomeLogoBg}>
                  <MaterialIcons name="notifications-active" size={32} color="#FFF" />
                </View>
              </View>
              <ScaledText variant="h2" style={styles.welcomeTitle}>Welcome to Alerto</ScaledText>
              <ScaledText variant="body" style={styles.welcomeSubtitle}>
                Your personal disaster preparedness companion. Here's what each section does:
              </ScaledText>

              {/* Tab Explanations */}
              <View style={styles.welcomeSection}>
                <View style={styles.welcomeItem}>
                  <View style={[styles.welcomeIconWrap, { backgroundColor: "rgba(214,40,40,0.1)" }]}>
                    <MaterialIcons name="dashboard" size={22} color="#D62828" />
                  </View>
                  <View style={styles.welcomeItemText}>
                    <ScaledText variant="label" style={styles.welcomeItemTitle}>Dashboard</ScaledText>
                    <ScaledText variant="caption" style={styles.welcomeItemDesc}>
                      Your overview — see active alerts, nearby evacuation centers, and quick access to all features.
                    </ScaledText>
                  </View>
                </View>

                <View style={styles.welcomeItem}>
                  <View style={[styles.welcomeIconWrap, { backgroundColor: "rgba(230,126,34,0.1)" }]}>
                    <MaterialIcons name="warning" size={22} color="#E67E22" />
                  </View>
                  <View style={styles.welcomeItemText}>
                    <ScaledText variant="label" style={styles.welcomeItemTitle}>Alerts</ScaledText>
                    <ScaledText variant="caption" style={styles.welcomeItemDesc}>
                      Real-time disaster alerts from PAGASA, PHIVOLCS & USGS. Switch between Live and Demo data.
                    </ScaledText>
                  </View>
                </View>

                <View style={styles.welcomeItem}>
                  <View style={[styles.welcomeIconWrap, { backgroundColor: "rgba(46,204,113,0.1)" }]}>
                    <MaterialIcons name="map" size={22} color="#2ECC71" />
                  </View>
                  <View style={styles.welcomeItemText}>
                    <ScaledText variant="label" style={styles.welcomeItemTitle}>Hazard Map</ScaledText>
                    <ScaledText variant="caption" style={styles.welcomeItemDesc}>
                      View hazard zones, evacuation centers near you, and plan safe routes during emergencies.
                    </ScaledText>
                  </View>
                </View>

                <View style={styles.welcomeItem}>
                  <View style={[styles.welcomeIconWrap, { backgroundColor: "rgba(52,152,219,0.1)" }]}>
                    <MaterialIcons name="menu-book" size={22} color="#3498DB" />
                  </View>
                  <View style={styles.welcomeItemText}>
                    <ScaledText variant="label" style={styles.welcomeItemTitle}>Prep Guide</ScaledText>
                    <ScaledText variant="caption" style={styles.welcomeItemDesc}>
                      Disaster preparedness guides and an emergency go-bag checklist to keep your family ready.
                    </ScaledText>
                  </View>
                </View>

                <View style={styles.welcomeItem}>
                  <View style={[styles.welcomeIconWrap, { backgroundColor: "rgba(155,89,182,0.1)" }]}>
                    <MaterialIcons name="person" size={22} color="#9B59B6" />
                  </View>
                  <View style={styles.welcomeItemText}>
                    <ScaledText variant="label" style={styles.welcomeItemTitle}>Profile</ScaledText>
                    <ScaledText variant="caption" style={styles.welcomeItemDesc}>
                      Manage your account, emergency contacts, and accessibility controls (text size, voice input & more).
                    </ScaledText>
                  </View>
                </View>
              </View>
            </ScrollView>

            <TouchableOpacity style={styles.welcomeBtn} onPress={dismissWelcome}>
              <ScaledText variant="button" style={styles.welcomeBtnText}>Get Started</ScaledText>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#F7F7F7" },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 18 },
  searchBar: { flex: 1, height: 46, backgroundColor: "#FFF", borderRadius: 12, paddingHorizontal: 16, justifyContent: "center", borderWidth: 1, borderColor: "#E8E8E8" },
  searchPlaceholder: { color: "#AAA" },
  searchTxt: { color: "#0D0D0D" },
  searchBtn: { width: 46, height: 46, borderRadius: 12, backgroundColor: "#FFF", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#E8E8E8" },
  searchIcon: { width: 22, height: 22, resizeMode: "contain", tintColor: "#0D0D0D" },
  searchBtnIcon: { color: "#FFF" },
  header: {
    backgroundColor: "#D62828",
    borderRadius: 24,
    padding: 20,
    marginBottom: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 6,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  userName: {
    color: "#FFF",
    fontWeight: "800",
    fontSize: 22,
    marginBottom: 4,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 13,
  },
  profileCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "rgba(255,255,255,0.2)",
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.4)",
  },
  profileInitial: {
    color: "#FFF",
    fontSize: 20,
    fontWeight: "800",
  },
  timeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.15)",
  },
  timeBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dateTimeText: {
    color: "rgba(255,255,255,0.85)",
    fontSize: 12,
  },
  sectionTitle: {
    color: "#0D0D0D",
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 16
  },

  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  seeAll: { color: "#D62828" },
  quickRow: { flexDirection: "row", gap: 10, marginBottom: 24 },
  quickTile: {
    flex: 1,
    aspectRatio: 1,
    backgroundColor: "#FFF",
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#F0F0F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.03,
    shadowRadius: 8,
    elevation: 2,
  },
  quickIconImage: { width: 28, height: 28, marginBottom: 6, resizeMode: "contain" },
  quickIconMaterial: { marginBottom: 6 },
  quickLabel: { color: "#555", textAlign: "center" },
  alertCard: {
    borderRadius: 16,
    padding: 18,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 3,
  },
  alertTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  levelBadge: { backgroundColor: "rgba(255,255,255,0.3)", borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 },
  levelTxt: { color: "#FFF", fontWeight: "700", fontSize: 10, textTransform: 'uppercase' },
  resultLinkLabel: { color: "rgba(255,255,255,0.8)", fontSize: 12 },

  // ── Welcome Modal ──────────────────────────────────────────────
  welcomeOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  welcomeCard: {
    backgroundColor: "#FFF",
    borderRadius: 24,
    padding: 28,
    width: "100%",
    maxHeight: Dimensions.get('window').height * 0.8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 24,
    elevation: 10,
  },
  welcomeLogoWrap: {
    alignItems: "center",
    marginBottom: 16,
  },
  welcomeLogoBg: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: "#D62828",
    alignItems: "center",
    justifyContent: "center",
  },
  welcomeTitle: {
    textAlign: "center",
    fontWeight: "800",
    color: "#0D0D0D",
    marginBottom: 8,
  },
  welcomeSubtitle: {
    textAlign: "center",
    color: "#888",
    marginBottom: 20,
    lineHeight: 20,
  },
  welcomeSection: {
    gap: 16,
    marginBottom: 20,
  },
  welcomeItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
  },
  welcomeIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  welcomeItemText: {
    flex: 1,
  },
  welcomeItemTitle: {
    fontWeight: "700",
    color: "#0D0D0D",
    marginBottom: 2,
  },
  welcomeItemDesc: {
    color: "#888",
    lineHeight: 16,
  },
  welcomeBtn: {
    backgroundColor: "#D62828",
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    marginTop: 4,
  },
  welcomeBtnText: {
    color: "#FFF",
    fontWeight: "800",
    fontSize: 16,
  },
  alertTime: { color: "rgba(255,255,255,0.9)", fontSize: 10, fontWeight: "600" },
  alertTitle: { color: "#FFF", fontSize: 17, fontWeight: "800", marginBottom: 6 },
  alertDesc: { color: "rgba(255,255,255,0.95)", lineHeight: 18, fontSize: 13 },
  centerCard: {
    backgroundColor: "#FFF",
    borderRadius: 20,
    padding: 16,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#F0F0F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  centerIconWrap: {
    width: 44,
    height: 44,
    backgroundColor: "rgba(214,40,40,0.08)",
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14
  },
  centerName: { color: "#0D0D0D", fontSize: 15, fontWeight: "700", marginBottom: 2 },
  centerType: { color: "#8E8E93", fontSize: 12 },
  centerDist: { color: "#D62828", fontWeight: "800", fontSize: 13 },
  centerDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: "#2ECC71", marginVertical: 2 },
  actionCard: { flexDirection: "row", alignItems: "center", backgroundColor: "#FFF", borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: "#E8E8E8" },
  actionIcon: { marginRight: 12 },
  actionTitle: { color: "#0D0D0D", marginBottom: 2 },
  actionDesc: { color: "#888" },
  actionArrow: { color: "#D62828" },
  resultLinkBtn: {
    marginTop: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.2)",
    paddingTop: 10,
    alignItems: 'flex-end'
  },
  resultLinkText: {
    color: "#FFF",
    fontWeight: "700"
  },
  resultLinkBtnCenter: {
    marginLeft: 12,
    paddingLeft: 12,
    borderLeftWidth: 1,
    borderLeftColor: "#E8E8E8"
  },
  resultLinkTextCenter: {
    color: "#D62828",
    fontWeight: "700"
  },
  resultLinkBtnAction: {
    marginLeft: 12,
    paddingLeft: 12,
    borderLeftWidth: 1,
    borderLeftColor: "#E8E8E8"
  }
});