import { Ionicons, MaterialIcons } from "@expo/vector-icons";
import { useVideoPlayer, VideoView } from "expo-video";
import { useRouter } from "expo-router";
import { getStorage, ref, getDownloadURL } from "firebase/storage";
import * as Speech from "expo-speech";
import React, { useState, useEffect } from "react";
import {
  Dimensions,
  Modal,
  Image as RNImage,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
  Alert
} from "react-native";
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAccessibility } from "../../components/AccessibilityContext";
import { GoBagVoiceControl } from "../../components/GoBagVoiceControl";
import ScaledText from "../ScaledText";
import { LoadingScreen } from "../../components/LoadingScreen";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

// ─── Firebase Video URL Helper ────────────────────────────────────────────


// ─── Text-to-Speech Manager ───────────────────────────────────────────────
class SpeechManager {
  private isSpeaking = false;

  async speak(text: string, rate: number = 1.0): Promise<void> {
    try {
      if (this.isSpeaking) {
        await this.stop();
        return;
      }

      this.isSpeaking = true;
      await Speech.speak(text, {
        language: "en",
        pitch: 1.0,
        rate: rate,
        onDone: () => {
          this.isSpeaking = false;
        },
        onError: (error) => {
          console.error("Speech error:", error);
          this.isSpeaking = false;
        },
      });
    } catch (error) {
      console.error("Failed to speak:", error);
      this.isSpeaking = false;
    }
  }

  async stop(): Promise<void> {
    try {
      await Speech.stop();
      this.isSpeaking = false;
    } catch (error) {
      console.error("Failed to stop speech:", error);
    }
  }

  getIsSpeaking(): boolean {
    return this.isSpeaking;
  }
}

const speechManager = new SpeechManager();

// ─── Go-Bag Data ─────────────────────────────────────────────────────────────
const FAMILY_CHECKLISTS = {
  parent: [
    {
      id: "parent_water",
      icon: "water-outline",
      name: "Water & Food",
      items: ["3-day water supply (1 liter/person/day)", "Non-perishable food (3-day supply)", "Manual can opener & utensils"],
    },
    {
      id: "parent_docs",
      icon: "document-text-outline",
      name: "Documents & Cash",
      items: ["Government IDs & birth certificates (copies)", "Insurance documents", "Emergency contact list", "Cash (small bills)"],
    },
    {
      id: "parent_meds",
      icon: "medkit-outline",
      name: "Medical & Health",
      items: ["First aid kit", "Face masks & alcohol wipes", "Personal hygiene items"],
    },
    {
      id: "parent_tools",
      icon: "flashlight-outline",
      name: "Safety & Tools",
      items: ["Flashlight with extra batteries", "Battery-powered radio", "Whistle & multi-tool", "Waterproof bags"],
    },
    {
      id: "parent_power",
      icon: "battery-charging-outline",
      name: "Power & Comms",
      items: ["Fully charged power bank", "Phone charger & cables", "Written emergency numbers"],
    },
  ],
  elderly: [
    {
      id: "elderly_meds",
      icon: "medkit-outline",
      name: "Critical Medical",
      items: ["7-day maintenance medications", "Medical history & contact list", "Prescription copies", "Extra hearing aid batteries"],
    },
    {
      id: "elderly_comfort",
      icon: "bed-outline",
      name: "Aid & Comfort",
      items: ["Extra warm blanket", "Mobility device accessories", "Easy-to-digest food & snacks", "Reading glasses"],
    },
    {
      id: "elderly_safety",
      icon: "card-outline",
      name: "Identification",
      items: ["Medical ID bracelet", "Emergency contact card in pocket"],
    },
  ],
  child: [
    {
      id: "child_health",
      icon: "bandage-outline",
      name: "Pediatric Needs",
      items: ["Pediatric medicines (paracetamol, etc.)", "Diapers & baby wipes", "Baby powder & lotion"],
    },
    {
      id: "child_nutrition",
      icon: "nutrition-outline",
      name: "Food & Comfort",
      items: ["Formula or specific snacks", "Favorite comfort toy or blanket", "Bottles & cleaning tools"],
    },
    {
      id: "child_safety",
      icon: "people-outline",
      name: "Safe ID",
      items: ["Child identification tag", "Current photo in bag", "Extra change of simple clothes"],
    },
  ],
};

const MEMBER_TYPES = [
  { id: 'parent', label: 'Parent', icon: 'person-outline' },
  { id: 'elderly', label: 'Elderly', icon: 'medical-outline' },
  { id: 'child', label: 'Child', icon: 'happy-outline' },
];

// ─── Disaster Data ───────────────────────────────────────────────────────────────
const DISASTERS = [
  {
    id: "typhoon",
    label: "Typhoon",
    color: "#1565C0",
    iconColor: "#1565C0",
    image: require("../../assets/images/typhoon.png"),
    bg: "#E3F2FD",
    videos: {
      BEFORE: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/Before%20a%20Typhoon.mp4?alt=media&token=150a1aa9-eb8e-42a0-b9d5-8065c01eae38",
      DURING: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/During%20a%20Typhoon.mp4?alt=media&token=7f79f9c5-2673-425a-bb63-6c4a1eb59bc4",
      AFTER: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/After%20a%20Typhoon.mp4?alt=media&token=f429735b-0efa-40eb-858d-ba350cbe6d24",
    },
    steps: [
      {
        phase: "BEFORE",
        items: [
          "Monitor PAGASA weather bulletins regularly.",
          "Secure or bring indoors loose outdoor items.",
          "Prepare a go-bag: water, food, medicines, documents.",
          "Know your evacuation route and nearest evacuation center.",
          "Charge all devices and power banks.",
        ],
      },
      {
        phase: "DURING",
        items: [
          "Stay indoors and away from windows.",
          "Do not cross flooded roads or bridges.",
          "Turn off electrical appliances if flooding starts.",
          "Keep listening to emergency broadcasts.",
          "If told to evacuate, leave immediately.",
        ],
      },
      {
        phase: "AFTER",
        items: [
          "Do not go outside until authorities say it's safe.",
          "Check for structural damage before re-entering.",
          "Boil water before drinking — water may be contaminated.",
          "Document damage for insurance or relief claims.",
          "Help neighbors, especially elderly and children.",
        ],
      },
    ],
  },
  {
    id: "flood",
    label: "Flood",
    color: "#0277BD",
    iconColor: "#0277BD",
    image: require("../../assets/images/flood.png"),
    bg: "#E1F5FE",
    videos: {
      BEFORE: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/Before%20a%20Flood.mp4?alt=media&token=9f5436b4-e06e-419e-8d6a-7b30d393d930",
      DURING: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/During%20a%20Flood.mp4?alt=media&token=d08d2119-5d8e-4255-97e6-db10b97e8ff8",
      AFTER: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/After%20a%20Flood.mp4?alt=media&token=eefa4000-d02b-4976-a435-fad3d8b6c6e2",
    },
    steps: [
      {
        phase: "BEFORE",
        items: [
          "Know if your area is in a flood-prone zone.",
          "Elevate important documents and valuables.",
          "Prepare emergency kit with 3-day supply of food and water.",
          "Know the location of the nearest evacuation center.",
          "Have an emergency communication plan with family.",
        ],
      },
      {
        phase: "DURING",
        items: [
          "Move to higher ground immediately.",
          "Never walk or drive through floodwater.",
          "Stay off bridges over fast-moving water.",
          "Disconnect electrical appliances if water is rising.",
          "Call for help if trapped — do not attempt to swim in flood currents.",
        ],
      },
      {
        phase: "AFTER",
        items: [
          "Return home only when authorities declare it safe.",
          "Avoid floodwater — it may be contaminated with sewage.",
          "Clean and disinfect everything that got wet.",
          "Watch for signs of waterborne illness: diarrhea, vomiting.",
          "Report damaged infrastructure to local government.",
        ],
      },
    ],
  },
  {
    id: "earthquake",
    label: "Earthquake",
    color: "#4E342E",
    iconColor: "#4E342E",
    image: require("../../assets/images/earthquake.png"),
    bg: "#EFEBE9",
    videos: {
      BEFORE: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/Before%20an%20Earthquake.mp4?alt=media&token=d6862e57-613d-41d0-ae33-ca03c6591706",
      DURING: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/During%20an%20Earthquake.mp4?alt=media&token=8fa9b133-d375-4a41-b6a8-cd660a08b8f8",
      AFTER: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/After%20an%20Earthquake.mp4?alt=media&token=0736e304-a4db-469c-b5ae-3eb7c0608e43",
    },
    steps: [
      {
        phase: "BEFORE",
        items: [
          "Secure heavy furniture and appliances to walls.",
          "Know the Drop, Cover, and Hold On technique.",
          "Keep emergency kit: water, food, first aid, flashlight.",
          "Identify safe spots in each room: under sturdy tables.",
          "Know how to shut off gas, water, and electricity.",
        ],
      },
      {
        phase: "DURING",
        items: [
          "DROP to hands and knees immediately.",
          "Take COVER under a sturdy table or against an interior wall.",
          "HOLD ON and protect your head and neck.",
          "Stay away from windows, exterior walls, and heavy furniture.",
          "If outdoors, move away from buildings, trees, and power lines.",
        ],
      },
      {
        phase: "AFTER",
        items: [
          "Expect aftershocks — stay alert.",
          "Check for gas leaks: if you smell gas, open windows and leave.",
          "Inspect your home for structural damage before staying.",
          "Do not use elevators.",
          "Listen to emergency radio for official updates.",
        ],
      },
    ],
  },
  {
    id: "fire",
    label: "Fire",
    color: "#BF360C",
    iconColor: "#BF360C",
    image: require("../../assets/images/fire.png"),
    bg: "#FBE9E7",
    videos: {
      BEFORE: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/Before%20a%20Fire.mp4?alt=media&token=1aae7443-a4fe-4105-9515-caa86253ce6f",
      DURING: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/During%20a%20Fire.mp4?alt=media&token=9702e44b-1681-4910-b411-a8bcc62ba5e6",
      AFTER: "https://firebasestorage.googleapis.com/v0/b/alerto-videos.firebasestorage.app/o/After%20a%20Fire.mp4?alt=media&token=b78f27a3-46c0-43de-bca9-fa1943353f30",
    },
    steps: [
      {
        phase: "BEFORE",
        items: [
          "Install smoke detectors on every floor.",
          "Plan and practice a home fire escape route.",
          "Keep fire extinguisher accessible and know how to use it.",
          "Never leave cooking unattended.",
          "Store flammable materials away from heat sources.",
        ],
      },
      {
        phase: "DURING",
        items: [
          "Get out immediately — do not grab belongings.",
          "Crawl low under smoke to exit.",
          "Feel doors before opening — if hot, use another exit.",
          "Close doors behind you to slow fire spread.",
          "Call 911 once you are safely outside.",
        ],
      },
      {
        phase: "AFTER",
        items: [
          "Do not re-enter until firefighters say it's safe.",
          "Contact your insurance company immediately.",
          "Seek temporary shelter through local DSWD or Red Cross.",
          "Watch for signs of shock or smoke inhalation.",
          "Document losses with photos for insurance claims.",
        ],
      },
    ],
  },
];

const PHASE_COLORS: Record<string, string> = {
  BEFORE: "#F57F17",
  DURING: "#D62828",
  AFTER: "#2E7D32",
};

// ─── Go-Bag Checklist Component ───────────────────────────────────────────────
function GoBagChecklist() {
  const { textSizeMultiplier } = useAccessibility();
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [isOpen, setIsOpen] = useState(false);
  const [activeProfile, setActiveProfile] = useState<keyof typeof FAMILY_CHECKLISTS>('parent');

  const currentSections = FAMILY_CHECKLISTS[activeProfile];
  const activeProfileTotalItems = currentSections.reduce((acc, s) => acc + s.items.length, 0);
  const activeProfileChecked = currentSections.reduce((acc, section) => {
    return acc + section.items.filter((_, i) => !!checked[`${section.id}_${i}`]).length;
  }, 0);
  const activeProfileProgress = activeProfileTotalItems > 0 ? activeProfileChecked / activeProfileTotalItems : 0;

  // Global Progress Logic
  const allProfiles = Object.keys(FAMILY_CHECKLISTS) as Array<keyof typeof FAMILY_CHECKLISTS>;
  let totalItemsAll = 0;
  let totalCheckedAll = 0;

  allProfiles.forEach(profile => {
    const sections = FAMILY_CHECKLISTS[profile];
    sections.forEach(section => {
      totalItemsAll += section.items.length;
      section.items.forEach((_, i) => {
        if (checked[`${section.id}_${i}`]) totalCheckedAll++;
      });
    });
  });

  const overallProgress = totalItemsAll > 0 ? totalCheckedAll / totalItemsAll : 0;

  const toggle = (key: string) =>
    setChecked((prev) => ({ ...prev, [key]: !prev[key] }));

  const getProgressMessage = () => {
    if (overallProgress === 1) return "Outstanding! All family go-bags are fully prepared.";
    if (overallProgress >= 0.7) return "Almost there - most items are packed!";
    if (overallProgress >= 0.3) return "Good progress - keep going!";
    return "Start packing your family emergency bags";
  };

  // Persistence
  useEffect(() => {
    const loadChecked = async () => {
      try {
        const saved = await AsyncStorage.getItem('alerto_gobag_checked');
        if (saved) setChecked(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to load go-bag state", e);
      }
    };
    loadChecked();
  }, []);

  useEffect(() => {
    const saveChecked = async () => {
      try {
        await AsyncStorage.setItem('alerto_gobag_checked', JSON.stringify(checked));
      } catch (e) {
        console.error("Failed to save go-bag state", e);
      }
    };
    if (Object.keys(checked).length > 0) saveChecked();
  }, [checked]);

  const toggleAll = (action: 'select' | 'deselect') => {
    const newChecked = { ...checked };
    currentSections.forEach(section => {
      section.items.forEach((_, i) => {
        newChecked[`${section.id}_${i}`] = action === 'select';
      });
    });
    setChecked(newChecked);

    // Voice feedback
    if (action === 'select') {
      Speech.speak(`Marking all items in ${activeProfile} bag as ready.`);
    } else {
      Speech.speak(`Cleared all items from ${activeProfile} bag.`);
    }
  };

  const handleVoiceCommand = (action: 'add' | 'remove', searchTerm: string) => {
    const term = searchTerm.toLowerCase();
    let foundKey = "";
    let foundTitle = "";

    // Search items in current profile
    for (const section of currentSections) {
      const idx = section.items.findIndex(item => item.toLowerCase().includes(term));
      if (idx !== -1) {
        foundKey = `${section.id}_${idx}`;
        foundTitle = section.items[idx];
        break;
      }
    }

    if (foundKey) {
      const isCurrentlyChecked = !!checked[foundKey];
      if (action === 'add' && isCurrentlyChecked) {
        Speech.speak(`${foundTitle} is already packed.`);
      } else if (action === 'remove' && !isCurrentlyChecked) {
        Speech.speak(`${foundTitle} is not in the bag.`);
      } else {
        setChecked(prev => ({ ...prev, [foundKey]: action === 'add' }));
        Speech.speak(`${action === 'add' ? 'Added' : 'Removed'} ${foundTitle} ${action === 'add' ? 'to' : 'from'} ${activeProfile} checklist.`);
      }
    } else {
      Speech.speak(`Sorry, I couldn't find ${searchTerm} in the ${activeProfile} list.`);
    }
  };

  return (
    <View style={gStyles.container}>
      <TouchableOpacity
        style={gStyles.header}
        onPress={() => setIsOpen((prev) => !prev)}
        activeOpacity={0.8}
      >
        <View style={gStyles.headerLeft}>
          <View style={gStyles.iconCircle}>
            <Ionicons name="briefcase-outline" size={24} color="#D62828" />
          </View>
          <View>
            <ScaledText variant="body" style={gStyles.title}>Emergency Go-Bag</ScaledText>
            <ScaledText variant="caption" style={gStyles.subtitle}>Personalized checklists for family</ScaledText>
          </View>
        </View>
        <View style={gStyles.headerRight}>
          <GoBagVoiceControl
            onCommand={handleVoiceCommand}
            activeProfile={activeProfile}
          />
          <View style={gStyles.progressCircle}>
            <ScaledText variant="button" style={gStyles.progressPercent}>{Math.round(overallProgress * 100)}%</ScaledText>
          </View>
        </View>
      </TouchableOpacity>

      <View style={gStyles.profileSwitcher}>
        {MEMBER_TYPES.map((type) => (
          <TouchableOpacity
            key={type.id}
            style={[
              gStyles.profileTab,
              activeProfile === type.id && gStyles.profileTabActive
            ]}
            onPress={() => setActiveProfile(type.id as any)}
          >
            <Ionicons
              name={type.icon as any}
              size={14}
              color={activeProfile === type.id ? "#FFF" : "#666"}
            />
            <ScaledText
              variant="label"
              style={[
                gStyles.profileTabText,
                activeProfile === type.id && gStyles.profileTabTextActive
              ]}
            >
              {type.label}
            </ScaledText>
          </TouchableOpacity>
        ))}
      </View>

      <View style={gStyles.progressSection}>
        <View style={gStyles.progressTrack}>
          <View style={[gStyles.progressFill, { width: `${overallProgress * 100}%` as any }]} />
        </View>
        <ScaledText variant="caption" style={gStyles.progressMessage}>{getProgressMessage()}</ScaledText>
      </View>

      {isOpen && (
        <View style={{ backgroundColor: "#F9F9F9" }}>
          {currentSections.map((section, sIdx) => (
            <View
              key={section.id}
              style={[
                gStyles.section,
                sIdx === currentSections.length - 1 && gStyles.sectionLast,
              ]}
            >
              <View style={gStyles.sectionHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name={section.icon as any} size={16} color="#D62828" />
                  <ScaledText variant="label" style={gStyles.sectionName}>{section.name}</ScaledText>
                </View>

                {/* Select All on the right side of the first section header */}
                {sIdx === 0 && (
                  <TouchableOpacity
                    onPress={() => toggleAll(activeProfileProgress === 1 ? 'deselect' : 'select')}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <ScaledText variant="caption" style={gStyles.selectAllTextSection}>
                      {activeProfileProgress === 1 ? "Deselect All" : "Select All"}
                    </ScaledText>
                  </TouchableOpacity>
                )}
              </View>

              {section.items.map((item, i) => {
                const key = `${section.id}_${i}`;
                const isChecked = !!checked[key];
                return (
                  <TouchableOpacity
                    key={key}
                    style={gStyles.item}
                    onPress={() => toggle(key)}
                    activeOpacity={0.7}
                  >
                    <View style={[gStyles.checkbox, isChecked && gStyles.checkboxChecked]}>
                      {isChecked && <Ionicons name="checkmark" size={14} color="#FFF" />}
                    </View>
                    <ScaledText
                      variant="label"
                      style={[gStyles.itemText, isChecked && gStyles.itemTextChecked]}
                    >
                      {item}
                    </ScaledText>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const gStyles = StyleSheet.create({
  container: {
    backgroundColor: "#FFFFFF",
    borderRadius: 24,
    marginBottom: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#F0F0F0",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 3,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#FFF0F0",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0D0D0D",
  },
  subtitle: {
    fontSize: 11,
    color: "#8E8E93",
    marginTop: 2,
  },
  progressCircle: {
    alignItems: "center",
  },
  progressPercent: {
    fontSize: 18,
    fontWeight: "800",
    color: "#D62828",
  },
  progressLabel: {
    fontSize: 9,
    color: "#8E8E93",
    marginTop: 1,
  },
  progressSection: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderTopWidth: 1,
    borderTopColor: "#F0F0F0",
    paddingTop: 14,
  },
  progressTrack: {
    backgroundColor: "#F0F0F0",
    borderRadius: 6,
    height: 6,
    overflow: "hidden",
  },
  progressFill: {
    backgroundColor: "#D62828",
    height: 6,
    borderRadius: 6,
  },
  progressMessage: { fontSize: 11, color: "#8E8E93" },
  selectAllText: {
    color: "#D62828",
    fontWeight: "700",
    fontSize: 11,
  },
  selectAllTextSection: {
    color: "#D62828",
    fontWeight: "800",
    fontSize: 10,
    textTransform: 'uppercase',
  },
  profileSwitcher: {
    flexDirection: "row",
    paddingHorizontal: 20,
    backgroundColor: "#F9F9F9",
    paddingBottom: 10,
    gap: 8,
  },
  profileTab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#EBEBEB",
    borderWidth: 1,
    borderColor: "#DDD",
  },
  profileTabActive: {
    backgroundColor: "#D62828",
    borderColor: "#D62828",
  },
  profileTabText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#666",
  },
  profileTabTextActive: {
    color: "#FFFFFF",
  },
  section: {
    borderTopWidth: 1,
    borderTopColor: "#E0E0E0",
    paddingBottom: 6,
  },
  sectionLast: {
    paddingBottom: 14,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 6,
  },
  sectionName: {
    fontSize: 12,
    fontWeight: "700",
    color: "#D62828",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 9,
    gap: 12,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: "#D1D1D6",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxChecked: {
    backgroundColor: "#D62828",
    borderColor: "#D62828",
  },
  itemText: {
    fontSize: 13,
    color: "#333",
    flex: 1,
    lineHeight: 18,
  },
  itemTextChecked: {
    color: "#C6C6C8",
    textDecorationLine: "line-through",
  },
});

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function PrepGuide() {
  const router = useRouter();
  const { textSizeMultiplier } = useAccessibility();
  const [selected, setSelected] = useState<(typeof DISASTERS)[0] | null>(null);
  const [selectedPhase, setSelectedPhase] = useState<"BEFORE" | "DURING" | "AFTER">("BEFORE");
  const [showVideo, setShowVideo] = useState(true);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isReady, setIsReady] = useState(false);

  React.useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), 600);
    return () => clearTimeout(timer);
  }, []);

  React.useEffect(() => {
    if (selected) {
      const url = selected.videos[selectedPhase];
      if (url) {
        setVideoUrl(url);
      }
    }
  }, [selected, selectedPhase]);

  const player = useVideoPlayer(videoUrl || "", (player) => {
    player.loop = false;
  });

  // Get current guide text for read aloud
  const getCurrentGuideText = (): string => {
    if (!selected) return "";

    const phaseSteps = selected.steps.find((s) => s.phase === selectedPhase);
    if (!phaseSteps) return "";

    const title = `${selected.label} - ${selectedPhase}`;
    const itemsText = phaseSteps.items.join(". ");
    return `${title}. ${itemsText}`;
  };

  const handleReadAloud = async () => {
    const guideText = getCurrentGuideText();
    if (!guideText) return;

    if (isSpeaking) {
      await speechManager.stop();
      setIsSpeaking(false);
    } else {
      setIsSpeaking(true);
      await speechManager.speak(guideText);
      setIsSpeaking(false);
    }
  };

  if (!isReady) {
    return <LoadingScreen
      message="Preparing Safety Guide..."
      subMessage="Loading emergency protocols"
    />;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <ScaledText variant="h1" style={styles.headerTitle}>Safety Guide</ScaledText>
        <ScaledText variant="caption" style={styles.headerSubtitle}>Be prepared, stay safe</ScaledText>
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        <GoBagChecklist />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tipsRow}
        >
          {["Stay Informed", "Pack Early", "Know Routes", "Help Others"].map(
            (tip) => (
              <View key={tip} style={styles.tipChip}>
                <ScaledText variant="caption" style={styles.tipText}>{tip}</ScaledText>
              </View>
            )
          )}
        </ScrollView>

        <ScaledText variant="h2" style={styles.sectionTitle}>Disaster Preparedness Guides</ScaledText>
        <View style={styles.grid}>
          {DISASTERS.map((d) => (
            <TouchableOpacity
              key={d.id}
              style={[styles.disasterCard, { backgroundColor: d.bg }]}
              onPress={() => {
                setSelected(d);
                setSelectedPhase("BEFORE");
                setShowVideo(true);
                setVideoUrl(null);
                setIsSpeaking(false);
              }}
              activeOpacity={0.8}
            >
              <View style={styles.iconContainer}>
                <RNImage
                  source={d.image}
                  style={styles.customIcon}
                  resizeMode="contain"
                />
              </View>
              <ScaledText variant="h4" style={[styles.disasterLabel, { color: d.color }]}>
                {d.label}
              </ScaledText>
              <View style={styles.disasterArrow}>
                <ScaledText variant="caption" style={[styles.disasterArrowText, { color: d.color }]}>
                  View Guide
                </ScaledText>
                <MaterialIcons name="arrow-forward" size={14} color={d.color} />
              </View>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Guide Modal */}
      <Modal
        visible={!!selected}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => {
          speechManager.stop();
          setSelected(null);
        }}
      >
        {selected && (
          <SafeAreaView style={styles.modalSafe}>
            <View style={[styles.modalHeader, { backgroundColor: selected.bg }]}>
              <View style={styles.modalIconContainer}>
                <RNImage
                  source={selected.image}
                  style={styles.modalCustomIcon}
                  resizeMode="contain"
                />
              </View>
              <View style={{ flex: 1 }}>
                <ScaledText variant="h3" style={[styles.modalTitle, { color: selected.color }]}>
                  {selected.label} Guide
                </ScaledText>
                <ScaledText variant="caption" style={styles.modalSubtitle}>What to do before, during & after</ScaledText>
              </View>
              <TouchableOpacity
                onPress={() => {
                  speechManager.stop();
                  setSelected(null);
                  setIsSpeaking(false);
                }}
                style={styles.closeBtn}
              >
                <MaterialIcons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalContent}>
              {/* Phase Selector Tabs */}
              <View style={styles.phaseTabsContainer}>
                {(["BEFORE", "DURING", "AFTER"] as const).map((phase) => (
                  <TouchableOpacity
                    key={phase}
                    style={[
                      styles.phaseTab,
                      selectedPhase === phase && [
                        styles.phaseTabActive,
                        { backgroundColor: PHASE_COLORS[phase] },
                      ],
                    ]}
                    onPress={() => {
                      setSelectedPhase(phase);
                      speechManager.stop();
                      setIsSpeaking(false);
                    }}
                  >
                    <ScaledText
                      variant="button"
                      style={[
                        styles.phaseTabText,
                        selectedPhase === phase && styles.phaseTabTextActive,
                      ]}
                    >
                      {phase}
                    </ScaledText>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Video Section */}
              <View style={styles.videoSection}>
                <View style={styles.videoHeader}>
                  <View style={styles.videoTitleRow}>
                    <RNImage
                      source={require("../../assets/images/video.png")}
                      style={styles.videoIcon}
                      resizeMode="contain"
                    />
                    <ScaledText variant="body" style={styles.videoTitle}>Video Tutorial</ScaledText>
                  </View>
                  <TouchableOpacity
                    style={styles.hideVideoBtn}
                    onPress={() => setShowVideo(!showVideo)}
                  >
                    <ScaledText variant="caption" style={styles.hideVideoBtnText}>
                      {showVideo ? "HIDE VIDEO" : "SHOW VIDEO"}
                    </ScaledText>
                  </TouchableOpacity>
                </View>

                {showVideo && (
                  <>
                    {videoUrl ? (
                      <VideoView
                        player={player}
                        style={styles.video}
                      />
                    ) : (
                      <View style={styles.videoPlaceholder}>
                        <Ionicons name="film-outline" size={48} color="#CCC" />
                        <ScaledText variant="body" style={styles.videoPlaceholderText}>Video Not Available</ScaledText>
                        <ScaledText variant="caption" style={styles.videoPlaceholderSubtext}>
                          Check your Firebase Storage configuration
                        </ScaledText>
                      </View>
                    )}
                  </>
                )}
              </View>

              {/* Guide Section */}
              <View style={styles.guideSection}>
                <View style={styles.guideHeader}>
                  <View style={styles.guideTitleRow}>
                    <RNImage
                      source={require("../../assets/images/written.png")}
                      style={styles.writtenIcon}
                      resizeMode="contain"
                    />
                    <ScaledText variant="body" style={styles.guideTitle}>Written Guide</ScaledText>
                  </View>
                  {/* Read Aloud Button */}
                  <TouchableOpacity
                    style={[
                      styles.readAloudBtn,
                      isSpeaking && styles.readAloudBtnActive
                    ]}
                    onPress={handleReadAloud}
                  >
                    <Ionicons
                      name={isSpeaking ? "pause-circle" : "play-circle"}
                      size={16}
                      color="#FFF"
                    />
                    <ScaledText variant="caption" style={styles.readAloudBtnText}>
                      {isSpeaking ? "STOP" : "READ ALOUD"}
                    </ScaledText>
                  </TouchableOpacity>
                </View>

                <ScrollView
                  contentContainerStyle={styles.modalScroll}
                  showsVerticalScrollIndicator={false}
                >
                  {selected.steps
                    .filter((s) => s.phase === selectedPhase)
                    .map((section) => (
                      <View key={section.phase} style={styles.phaseBlock}>
                        {section.items.map((item, i) => (
                          <View key={i} style={styles.stepRow}>
                            <View
                              style={[
                                styles.stepDot,
                                {
                                  backgroundColor: PHASE_COLORS[section.phase],
                                },
                              ]}
                            />
                            <ScaledText variant="body" style={styles.stepText}>{item}</ScaledText>
                          </View>
                        ))}
                      </View>
                    ))}
                </ScrollView>
              </View>
            </ScrollView>
          </SafeAreaView>
        )}
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: "#F8F9FA",
  },
  header: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#F0F0F0",
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "800",
    color: "#0D0D0D",
  },
  headerSubtitle: {
    fontSize: 13,
    color: "#8E8E93",
    marginTop: 2,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
  },
  tipsRow: {
    gap: 10,
    paddingBottom: 20,
  },
  tipChip: {
    backgroundColor: "#FFFFFF",
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: "#E5E5EA",
  },
  tipText: {
    fontSize: 12,
    fontWeight: "500",
    color: "#333",
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0D0D0D",
    marginBottom: 14,
    marginTop: 4,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  disasterCard: {
    width: "48%",
    borderRadius: 20,
    padding: 18,
    alignItems: "flex-start",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.04)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  iconContainer: {
    width: 60,
    height: 60,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  customIcon: {
    width: 48,
    height: 48,
  },
  disasterLabel: {
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 8,
  },
  disasterArrow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  disasterArrowText: {
    fontSize: 14,
    fontWeight: "700",
  },
  modalSafe: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 20,
    paddingVertical: 18,
    gap: 12,
  },
  modalIconContainer: {
    width: 50,
    height: 50,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCustomIcon: {
    width: 40,
    height: 40,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "900",
  },
  modalSubtitle: {
    fontSize: 12,
    color: "#999",
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(0,0,0,0.05)",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: "auto",
  },
  modalContent: {
    flex: 1,
    backgroundColor: "#FFFFFF",
  },
  phaseTabsContainer: {
    flexDirection: "row",
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#E9ECEF",
  },
  phaseTab: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: "#F0F0F0",
    alignItems: "center",
  },
  phaseTabActive: {
    backgroundColor: "#D62828",
  },
  phaseTabText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#666",
  },
  phaseTabTextActive: {
    color: "#FFFFFF",
  },
  videoSection: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E9ECEF",
  },
  videoHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  videoTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  videoIcon: {
    width: 20,
    height: 20,
  },
  videoTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0D0D0D",
  },
  hideVideoBtn: {
    backgroundColor: "#D62828",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  hideVideoBtnText: {
    color: "#FFF",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  videoWrapper: {
    marginBottom: 12,
  },
  videoLoadingOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: "100%",
    height: 200,
    borderRadius: 12,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    zIndex: 10,
  },
  videoLoadingText: {
    marginTop: 12,
    fontSize: 14,
    color: "#FFFFFF",
    fontWeight: "500",
  },
  video: {
    width: "100%",
    height: 200,
    borderRadius: 12,
    backgroundColor: "#000",
  },
  videoPlaceholder: {
    width: "100%",
    height: 200,
    borderRadius: 12,
    backgroundColor: "#F0F0F0",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  videoPlaceholderText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#666",
    marginTop: 12,
  },
  videoPlaceholderSubtext: {
    fontSize: 12,
    color: "#999",
    marginTop: 4,
  },
  guideSection: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  guideHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
    paddingHorizontal: 0,
    paddingTop: 0,
  },
  guideHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  guideTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  writtenIcon: {
    width: 20,
    height: 20,
  },
  guideTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0D0D0D",
  },
  guideBadge: {
    backgroundColor: "#E9ECEF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  guideBadgeText: {
    fontSize: 10,
    fontWeight: "600",
    color: "#6C757D",
  },
  readAloudBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#D62828",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  readAloudBtnActive: {
    backgroundColor: "#B71C1C",
  },
  readAloudBtnText: {
    color: "#FFF",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.5,
  },
  modalScroll: {
    paddingBottom: 40,
  },
  phaseBlock: {
    marginBottom: 28,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 10,
    gap: 10,
  },
  stepDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 5,
    flexShrink: 0,
  },
  stepText: {
    fontSize: 14,
    color: "#333333",
    lineHeight: 21,
    flex: 1,
  },
});