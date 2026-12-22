import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  AppState,
  Image,
  ScrollView,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import VerseShareStudio from "../../components/VerseShareStudio";
import { AppColors } from "../../constants/theme";
import {
  HERO_BACKGROUNDS,
  BANNER_IMAGES,
  getDailyHeroBackground,
  BackgroundImageItem,
} from "../../constants/backgroundImages";
import { useDatabase } from "../../src/db";
import { useTheme } from "../../src/contexts/ThemeContext";
import {
  Book,
  DailyVerseResult,
  getBooks,
  getDailyVerse,
} from "../../src/db/queries";
import { useUserDatabase } from "../../src/db/UserDatabaseContext";
import {
  addBookmark,
  getActivePlans,
  getCustomPlan,
  getProgress,
} from "../../src/db/userDb";
import { READING_PLANS } from "../../constants/readingPlans";
import { getStreak, ReadingStreak } from "../../src/utils/streak";

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getDailySuggestedBookIds(): number[] {
  const today = new Date();
  const seed = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
  const ids = Array.from({ length: 66 }, (_, i) => i + 1);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = (seed * (i + 1) * 2654435761) % (i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, 6);
}

export default function HomeScreen() {
  const db = useDatabase();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = makeStyles(colors, isDark);

  const userDb = useUserDatabase();
  const [dailyVerse, setDailyVerse] = useState<DailyVerseResult | null>(null);
  const [suggestedBooks, setSuggestedBooks] = useState<Book[]>([]);
  const [lastRead, setLastRead] = useState<{ bookId: number; bookName: string; chapter: number } | null>(null);
  const [streak, setStreak] = useState<ReadingStreak | null>(null);
  const [activePlan, setActivePlan] = useState<{
    id: string;
    name: string;
    color: string;
    icon: string;
    percent: number;
    completed: number;
    total: number;
    currentDay?: number;
    todaySummary?: string;
    firstUnread?: { bookId: number; chapter: number };
  } | null>(null);

  const [shareStudioVisible, setShareStudioVisible] = useState(false);
  const [toast, setToast] = useState("");
  const [heroBgIndex, setHeroBgIndex] = useState(() => {
    const defaultBg = getDailyHeroBackground();
    return HERO_BACKGROUNDS.findIndex((b) => b.id === defaultBg.id);
  });
  const currentHeroBg = HERO_BACKGROUNDS[heroBgIndex >= 0 ? heroBgIndex : 0];
  const cycleHeroBg = () => {
    setHeroBgIndex((prev) => (prev + 1) % HERO_BACKGROUNDS.length);
  };
  const greeting = getGreeting();

  useEffect(() => {
    getDailyVerse(db).then((res) => setDailyVerse(res as any));
    const suggestedIds = getDailySuggestedBookIds();
    getBooks(db).then((all) =>
      setSuggestedBooks(
        suggestedIds.map((id) => all.find((b) => b.id === id)!).filter(Boolean)
      )
    );
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      AsyncStorage.getItem("last_read").then((v) => v && setLastRead(JSON.parse(v)));
      loadActivePlan();
    }, [userDb])
  );

  useFocusEffect(
    useCallback(() => {
      let active = true;
      let timer: ReturnType<typeof setTimeout>;
      const refresh = () => {
        clearTimeout(timer);
        const now = new Date();
        getStreak(now).then((value) => {
          if (active) setStreak(value);
        }).catch(() => {
          if (active) setStreak(null);
        });
        const midnight = new Date(now);
        midnight.setHours(24, 0, 0, 0);
        timer = setTimeout(refresh, midnight.getTime() - now.getTime());
      };
      refresh();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") refresh();
      });
      return () => {
        active = false;
        clearTimeout(timer);
        subscription.remove();
      };
    }, [])
  );

  const loadActivePlan = async () => {
    const plans = await getActivePlans(userDb);
    if (plans.length === 0) {
      setActivePlan(null);
      return;
    }
    const first = plans[0];
    let planData: any = READING_PLANS.find((p) => p.id === first.plan_id);
    if (!planData) {
      const customRow = await getCustomPlan(userDb, first.plan_id);
      if (customRow) {
        try {
          planData = {
            id: customRow.plan_id,
            name: customRow.name,
            icon: customRow.icon,
            color: customRow.color,
            days: JSON.parse(customRow.days),
          };
        } catch {}
      }
    }
    if (!planData) return;

    const progress = await getProgress(userDb, first.plan_id);
    const progressMap = new Set(
      progress.filter((r) => r.completed === 1).map((r) => `${r.day}-${r.book_id}-${r.chapter}`)
    );

    const total = planData.days.reduce((s: number, d: any) => s + d.readings.length, 0);
    const completed = progress.filter((r) => r.completed === 1).length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

    const activeDay =
      planData.days.find((d: any) =>
        d.readings.some((r: any) => !progressMap.has(`${d.day}-${r.bookId}-${r.chapter}`))
      ) || planData.days[0];

    const unreadReading = activeDay
      ? activeDay.readings.find((r: any) => !progressMap.has(`${activeDay.day}-${r.bookId}-${r.chapter}`))
      : null;

    const todaySummary = activeDay
      ? `Day ${activeDay.day}: ` + activeDay.readings.map((r: any) => `${r.bookName} ${r.chapter}`).join(", ")
      : "";

    setActivePlan({
      id: first.plan_id,
      name: first.plan_name,
      color: planData.color || "#FF6B35",
      icon: planData.icon || "📖",
      percent,
      completed,
      total,
      currentDay: activeDay?.day,
      todaySummary,
      firstUnread: unreadReading ? { bookId: unreadReading.bookId, chapter: unreadReading.chapter } : undefined,
    });
  };

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  };

  const shareVOTD = async () => {
    if (!dailyVerse) return;
    await Share.share({
      message: `"${dailyVerse.text}" — ${dailyVerse.book_name} ${dailyVerse.chapter}:${dailyVerse.verse} (BSB)\n\nDaily Reflection: ${dailyVerse.devotional?.reflection || ""}\nShared via Zoe Bible`,
    });
  };

  const bookmarkVOTD = async () => {
    if (!dailyVerse) return;
    await addBookmark(userDb, {
      book_id: dailyVerse.book_id,
      book_name: dailyVerse.book_name,
      chapter: dailyVerse.chapter,
      verse: dailyVerse.verse,
      text: dailyVerse.text,
    });
    showToast("Saved to Library ✓");
  };

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle={isDark ? "light-content" : "dark-content"}
        backgroundColor={colors.background}
      />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <View style={styles.greetingRow}>
              <Text style={styles.greeting}>{greeting}</Text>
            </View>
            <Text style={styles.tagline}>What will you read today?</Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => router.push("/settings" as any)}
            >
              <Ionicons name="settings-outline" size={20} color={colors.muted} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => router.push("/search")}
            >
              <Ionicons name="search" size={20} color="#FF6B35" />
            </TouchableOpacity>
          </View>
        </View>

        {streak && (
          <View style={styles.streakBadge}>
            <Ionicons name={streak.completedToday ? "checkmark-circle" : "flame-outline"} size={18} color={colors.text} />
            <View style={{ flex: 1 }}>
              <Text style={styles.streakText}>
                Reading streak · {streak.count} {streak.count === 1 ? "day" : "days"}
              </Text>
              <Text style={styles.tagline}>
                {streak.completedToday ? "Today’s reading complete" : "Mark a reading complete to count today."}
              </Text>
            </View>
          </View>
        )}

        {/* Resume Reading */}
        {lastRead && (
          <TouchableOpacity
            style={styles.resumeCard}
            onPress={() => router.push(`/reader/${lastRead.bookId}/${lastRead.chapter}` as any)}
          >
            <Ionicons name="book" size={16} color="#FF6B35" />
            <Text style={styles.resumeText}>
              Continue — {lastRead.bookName} {lastRead.chapter}
            </Text>
            <Ionicons name="chevron-forward" size={14} color="#FF6B35" />
          </TouchableOpacity>
        )}

        {/* Curated Verse of the Day Hero Banner with Scenery */}
        {dailyVerse && (
          <View style={styles.dailyCard}>
            {/* Scenery Photo Background */}
            <Image
              source={currentHeroBg.source}
              style={StyleSheet.absoluteFillObject}
              resizeMode="cover"
            />
            {/* Atmospheric Gradient Scrim Overlay */}
            <LinearGradient
              colors={currentHeroBg.overlayGradient}
              style={StyleSheet.absoluteFillObject}
            />

            <View style={styles.dailyCardContent}>
              {/* Top Badge, Date & Compact Scenery Switcher */}
              <View style={styles.dailyHeader}>
                <View style={styles.dailyBadge}>
                  <Ionicons name="sunny" size={12} color="#FFB088" />
                  <Text style={styles.dailyBadgeText}>Verse of the Day</Text>
                </View>

                <View style={styles.dailyHeaderRight}>
                  <Text style={styles.dailyDate}>
                    {new Date().toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  </Text>
                  <TouchableOpacity
                    style={styles.sceneryBtn}
                    onPress={cycleHeroBg}
                    activeOpacity={0.7}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    <Ionicons name="images-outline" size={14} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Scripture Verse */}
              <Text style={styles.dailyVerse}>"{dailyVerse.text}"</Text>
              <Text style={[styles.dailyRef, { color: currentHeroBg.accentColor }]}>
                {dailyVerse.book_name} {dailyVerse.chapter}:{dailyVerse.verse}
              </Text>

              {/* Concise Daily Reflection (Frosted Glass Container) */}
              {dailyVerse.devotional?.reflection ? (
                <View style={styles.reflectionBox}>
                  <View style={styles.reflectionHeader}>
                    <Ionicons name="bulb-outline" size={13} color="#FFB088" />
                    <Text style={styles.reflectionLabel}>DAILY THOUGHT</Text>
                  </View>
                  <Text style={styles.reflectionText}>
                    {dailyVerse.devotional.reflection}
                  </Text>
                </View>
              ) : null}

              {/* Clean 4-Button Action Bar */}
              <View style={styles.actionRow}>
                {/* Studio Card */}
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() => setShareStudioVisible(true)}
                >
                  <View style={styles.actionIcon}>
                    <Ionicons name="sparkles-outline" size={16} color="#FFA07A" />
                  </View>
                  <Text style={styles.actionLabel}>Card</Text>
                </TouchableOpacity>

                {/* Bookmark */}
                <TouchableOpacity style={styles.actionBtn} onPress={bookmarkVOTD}>
                  <View style={styles.actionIcon}>
                    <Ionicons name="bookmark-outline" size={16} color="#6EE7B7" />
                  </View>
                  <Text style={styles.actionLabel}>Save</Text>
                </TouchableOpacity>

                {/* Share */}
                <TouchableOpacity style={styles.actionBtn} onPress={shareVOTD}>
                  <View style={styles.actionIcon}>
                    <Ionicons name="share-outline" size={16} color="#7DD3FC" />
                  </View>
                  <Text style={styles.actionLabel}>Share</Text>
                </TouchableOpacity>

                {/* Read Chapter */}
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={() =>
                    router.push({
                      pathname: "/reader/[bookId]/[chapter]",
                      params: {
                        bookId: dailyVerse.book_id.toString(),
                        chapter: dailyVerse.chapter.toString(),
                        verse: dailyVerse.verse.toString(),
                      },
                    })
                  }
                >
                  <View style={styles.actionIcon}>
                    <Ionicons name="arrow-forward" size={16} color="#C4B5FD" />
                  </View>
                  <Text style={styles.actionLabel}>Read</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* Active Plan Progress */}
        {activePlan ? (
          <TouchableOpacity
            style={[styles.planProgress, { borderColor: activePlan.color + "44" }]}
            onPress={() =>
              router.push({
                pathname: "/plan/[planId]",
                params: { planId: activePlan.id },
              })
            }
          >
            <View style={styles.planProgressTop}>
              <Text style={styles.planProgressIcon}>{activePlan.icon}</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.planProgressName}>{activePlan.name}</Text>
                <Text style={styles.planProgressSub}>
                  {activePlan.todaySummary
                    ? activePlan.todaySummary
                    : `${activePlan.completed} of ${activePlan.total} chapters done`}
                </Text>
              </View>
              <Text style={[styles.planProgressPct, { color: activePlan.color }]}>
                {activePlan.percent}%
              </Text>
            </View>
            <View style={styles.planProgressBar}>
              <View
                style={[
                  styles.planProgressFill,
                  { width: `${activePlan.percent}%` as any, backgroundColor: activePlan.color },
                ]}
              />
            </View>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.planNudge}
            activeOpacity={0.88}
            onPress={() =>
              router.push({
                pathname: "/library",
                params: { tab: "plans" },
              })
            }
          >
            <Image
              source={BANNER_IMAGES.readingPlan}
              style={StyleSheet.absoluteFillObject}
              resizeMode="cover"
            />
            <LinearGradient
              colors={["rgba(25, 15, 40, 0.45)", "rgba(15, 8, 30, 0.88)"]}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={styles.planNudgeContent}>
              <View style={styles.planNudgeIconBox}>
                <Ionicons name="calendar-outline" size={20} color="#E9D5FF" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.planNudgeTitle}>Start a reading plan</Text>
                <Text style={styles.planNudgeSub}>Stay consistent with guided daily readings</Text>
              </View>
              <View style={styles.bannerChevronBox}>
                <Ionicons name="chevron-forward" size={16} color="#E9D5FF" />
              </View>
            </View>
          </TouchableOpacity>
        )}

        {/* Suggested Books */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Start Reading</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {suggestedBooks.map((book) => (
              <TouchableOpacity
                key={book.id}
                style={styles.bookChip}
                onPress={() => router.push(`/reader/${book.id}`)}
              >
                <Text style={styles.bookChipText}>{book.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Session CTA */}
        <TouchableOpacity
          style={styles.sermonBanner}
          activeOpacity={0.88}
          onPress={() => router.push("/session")}
        >
          <Image
            source={BANNER_IMAGES.sermon}
            style={StyleSheet.absoluteFillObject}
            resizeMode="cover"
          />
          <LinearGradient
            colors={["rgba(20, 10, 40, 0.45)", "rgba(10, 5, 24, 0.9)"]}
            style={StyleSheet.absoluteFillObject}
          />
          <View style={styles.sermonContent}>
            <View style={styles.sermonIconBox}>
              <Ionicons name="create-outline" size={22} color="#DDD6FE" />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.sermonHeaderRow}>
                <Text style={styles.sermonBadge}>LIVE DEVOTION</Text>
              </View>
              <Text style={styles.sermonTitle}>In a sermon right now?</Text>
              <Text style={styles.sermonSub}>Open session mode — record notes & scriptures fast</Text>
            </View>
            <View style={styles.bannerChevronBox}>
              <Ionicons name="chevron-forward" size={18} color="#DDD6FE" />
            </View>
          </View>
        </TouchableOpacity>
      </ScrollView>

      {/* Verse Card Studio Modal */}
      <VerseShareStudio
        visible={shareStudioVisible}
        verse={dailyVerse}
        onClose={() => setShareStudioVisible(false)}
      />

      {/* Floating Toast */}
      {toast !== "" && (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast}</Text>
        </View>
      )}
    </View>
  );
}

function makeStyles(c: AppColors, isDark: boolean) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    scroll: { paddingBottom: 60 },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 24,
      paddingTop: 60,
      paddingBottom: 20,
    },
    greetingRow: { flexDirection: "row", alignItems: "center", gap: 8 },
    greeting: { fontFamily: "Syne-Bold", fontSize: 24, color: c.text },
    streakBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      backgroundColor: c.surface,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: c.border,
      marginBottom: 12,
    },
    streakText: { fontFamily: "DMSans-Medium", fontSize: 14, color: c.text },
    tagline: { fontFamily: "DMSans-Regular", fontSize: 13, color: c.muted, marginTop: 2 },
    headerActions: { flexDirection: "row", gap: 8 },
    headerBtn: {
      width: 40,
      height: 40,
      borderRadius: 12,
      backgroundColor: c.surface,
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1,
      borderColor: c.border,
    },

    resumeCard: {
      marginHorizontal: 24,
      marginBottom: 20,
      backgroundColor: c.surface,
      borderRadius: 14,
      paddingHorizontal: 16,
      paddingVertical: 12,
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      borderWidth: 1,
      borderColor: c.border,
      borderLeftWidth: 3,
      borderLeftColor: "#FF6B35",
    },
    resumeText: { flex: 1, fontFamily: "DMSans-Medium", fontSize: 14, color: c.text },

    // Curated Daily verse Hero Banner
    dailyCard: {
      marginHorizontal: 24,
      backgroundColor: "#18181B",
      borderRadius: 24,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: isDark ? "rgba(255, 255, 255, 0.14)" : "rgba(0, 0, 0, 0.08)",
      marginBottom: 28,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: isDark ? 0.45 : 0.16,
      shadowRadius: 18,
      elevation: 8,
    },
    dailyCardContent: {
      padding: 22,
    },
    dailyHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 16,
    },
    dailyBadge: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: "rgba(255, 107, 53, 0.28)",
      paddingHorizontal: 10,
      paddingVertical: 4.5,
      borderRadius: 20,
      gap: 5,
      borderWidth: 1,
      borderColor: "rgba(255, 107, 53, 0.45)",
    },
    dailyBadgeText: {
      fontFamily: "Syne-Bold",
      fontSize: 10.5,
      color: "#FFB088",
      letterSpacing: 0.6,
    },
    dailyHeaderRight: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    sceneryBtn: {
      width: 30,
      height: 30,
      borderRadius: 9,
      backgroundColor: "rgba(255, 255, 255, 0.18)",
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.25)",
    },
    dailyDate: {
      fontFamily: "DMSans-Medium",
      fontSize: 12,
      color: "rgba(255, 255, 255, 0.85)",
    },
    dailyVerse: {
      fontFamily: "Lora-Regular",
      fontSize: 16.5,
      color: "#FFFFFF",
      lineHeight: 27,
      marginBottom: 10,
      textShadowColor: "rgba(0, 0, 0, 0.5)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    dailyRef: {
      fontFamily: "Syne-Bold",
      fontSize: 13.5,
      marginBottom: 16,
      textShadowColor: "rgba(0, 0, 0, 0.4)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 2,
    },

    reflectionBox: {
      backgroundColor: "rgba(255, 255, 255, 0.13)",
      borderRadius: 14,
      padding: 13,
      marginBottom: 18,
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.18)",
    },
    reflectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      marginBottom: 4,
    },
    reflectionLabel: {
      fontFamily: "Syne-Bold",
      fontSize: 9.5,
      color: "#FFB088",
      letterSpacing: 0.6,
    },
    reflectionText: {
      fontFamily: "DMSans-Regular",
      fontSize: 12.5,
      color: "rgba(255, 255, 255, 0.92)",
      lineHeight: 18.5,
    },

    actionRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      paddingTop: 12,
      borderTopWidth: 1,
      borderTopColor: "rgba(255, 255, 255, 0.15)",
    },
    actionBtn: {
      alignItems: "center",
      gap: 4,
      flex: 1,
    },
    actionIcon: {
      width: 38,
      height: 38,
      borderRadius: 12,
      backgroundColor: "rgba(255, 255, 255, 0.14)",
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.18)",
      justifyContent: "center",
      alignItems: "center",
    },
    actionLabel: {
      fontFamily: "DMSans-Medium",
      fontSize: 11,
      color: "rgba(255, 255, 255, 0.9)",
    },

    // Plan progress / nudge
    section: { paddingHorizontal: 24, marginBottom: 28 },
    sectionTitle: { fontFamily: "Syne-Bold", fontSize: 17, color: c.text, marginBottom: 14 },
    planProgress: {
      marginHorizontal: 24,
      marginBottom: 28,
      backgroundColor: c.surface,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
    },
    planProgressTop: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
    planProgressIcon: { fontSize: 26 },
    planProgressName: { fontFamily: "Syne-Bold", fontSize: 14, color: c.text },
    planProgressSub: { fontFamily: "DMSans-Regular", fontSize: 12, color: c.muted, marginTop: 2 },
    planProgressPct: { fontFamily: "Syne-Bold", fontSize: 17 },
    planProgressBar: { height: 6, backgroundColor: c.border, borderRadius: 3 },
    planProgressFill: { height: 6, borderRadius: 3 },
    planNudge: {
      marginHorizontal: 24,
      marginBottom: 28,
      borderRadius: 18,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: "rgba(168, 85, 247, 0.35)",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.18,
      shadowRadius: 10,
      elevation: 4,
    },
    planNudgeContent: {
      flexDirection: "row",
      alignItems: "center",
      padding: 16,
      gap: 13,
    },
    planNudgeIconBox: {
      width: 42,
      height: 42,
      borderRadius: 12,
      backgroundColor: "rgba(255, 255, 255, 0.16)",
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.22)",
      justifyContent: "center",
      alignItems: "center",
    },
    planNudgeTitle: {
      fontFamily: "Syne-Bold",
      fontSize: 14.5,
      color: "#FFFFFF",
      textShadowColor: "rgba(0, 0, 0, 0.5)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    planNudgeSub: {
      fontFamily: "DMSans-Regular",
      fontSize: 12,
      color: "rgba(255, 255, 255, 0.85)",
      marginTop: 2,
    },

    bookChip: {
      backgroundColor: c.surface,
      borderRadius: 16,
      paddingHorizontal: 16,
      paddingVertical: 10,
      marginRight: 8,
      borderWidth: 1,
      borderColor: c.border,
    },
    bookChipText: { fontFamily: "DMSans-Medium", fontSize: 13, color: c.text },

    sermonBanner: {
      marginHorizontal: 24,
      marginBottom: 28,
      borderRadius: 18,
      overflow: "hidden",
      borderWidth: 1,
      borderColor: "rgba(168, 85, 247, 0.4)",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.22,
      shadowRadius: 12,
      elevation: 5,
    },
    sermonContent: {
      padding: 18,
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
    },
    sermonIconBox: {
      width: 44,
      height: 44,
      borderRadius: 13,
      backgroundColor: "rgba(255, 255, 255, 0.16)",
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.25)",
      justifyContent: "center",
      alignItems: "center",
    },
    sermonHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      marginBottom: 3,
    },
    sermonBadge: {
      fontFamily: "Syne-Bold",
      fontSize: 9.5,
      color: "#DDD6FE",
      letterSpacing: 0.7,
    },
    sermonTitle: {
      fontFamily: "Syne-Bold",
      fontSize: 15,
      color: "#FFFFFF",
      marginBottom: 2,
      textShadowColor: "rgba(0, 0, 0, 0.5)",
      textShadowOffset: { width: 0, height: 1 },
      textShadowRadius: 3,
    },
    sermonSub: {
      fontFamily: "DMSans-Regular",
      fontSize: 12,
      color: "rgba(255, 255, 255, 0.85)",
      lineHeight: 16.5,
    },
    bannerChevronBox: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: "rgba(255, 255, 255, 0.14)",
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1,
      borderColor: "rgba(255, 255, 255, 0.2)",
    },

    toast: {
      position: "absolute",
      bottom: 80,
      alignSelf: "center",
      backgroundColor: c.surface,
      paddingHorizontal: 18,
      paddingVertical: 10,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: c.border,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.2,
      shadowRadius: 6,
      elevation: 4,
    },
    toastText: { fontFamily: "DMSans-Medium", fontSize: 13, color: c.text },
  });
}
